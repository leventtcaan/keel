package app.keel.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.sql.DataSource;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * The product report (K-1433, ADR-230 #12): deploy/product-report.sql, the very file tools/olcum_raporu.py runs on the server,
 * section by section on synthetic rows in a real PostgreSQL, "as of" 2025-03-10 12:00 UTC. Five accounts made 2025-02-03, so a
 * group of five shows its figures and a smaller one does not (keel.min_cell 5, the default).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@Import(PostgresTestConfiguration.class)
class ProductReportTests {

    private static final Path REPORT = Path.of("../deploy/product-report.sql");
    private static final Pattern SECTION = Pattern.compile("\\\\echo '#section ([a-z_]+)'");
    private static final String AS_OF = "2025-03-10 12:00+00";
    private static final String ACCOUNTS = "00000000-0000-0000-0000-000000000c0%";
    private static final List<String> PEOPLE = List.of("1", "2", "3", "4", "5").stream().map(n -> ACCOUNTS.replace("%", n)).toList();
    private static final List<String> SMALL_WEEK = List.of("6", "7").stream().map(n -> ACCOUNTS.replace("%", n)).toList();
    private static final List<String> YOUNG_WEEK = List.of("8", "9", "a", "b", "c").stream().map(n -> ACCOUNTS.replace("%", n)).toList();

    @Autowired
    DataSource dataSource;

    @Autowired
    JdbcClient jdbc;

    @BeforeEach
    void theSyntheticAccounts() {
        removeTheSyntheticRows();
        for (String id : PEOPLE) {
            jdbc.sql("insert into identity.account (id, apple_subject, created_at) values (:id::uuid, :subject, '2025-02-03 10:00+00')")
                    .param("id", id).param("subject", "synthetic-" + id).update();
            event(id, "ONBOARDING_STEP", "2025-03-01 10:00+00", "step", "GOAL");
        }
        for (String id : PEOPLE.subList(0, 3)) {
            event(id, "ONBOARDING_STEP", "2025-03-01 10:05+00", "step", "DAYS");
        }
        int duration = 100;
        for (String id : PEOPLE) {
            jdbc.sql("""
                    insert into telemetry.product_event (account_id, name, occurred_at, received_at, app_version, os_version, outcome, duration_ms)
                    values (:id::uuid, 'FOOD_SEARCHED', '2025-03-02 10:00+00', '2025-03-02 10:00+00', '1.0.2', '26.1', 'SUCCESS', :ms)""")
                    .param("id", id).param("ms", duration).update();
            duration += 100;
        }
        event(PEOPLE.getFirst(), "FOOD_SEARCHED", "2025-03-02 11:00+00", "outcome", "FAILED");
        // Older than the recent days: in no section.
        event(PEOPLE.getFirst(), "APP_OPENED", "2025-01-01 10:00+00", "outcome", null);
        // Two workouts on day 1 (first workout), one on day 22 (week 4); a typed weigh-in on day 9 (week 2).
        for (String[] workout : List.of(new String[] {PEOPLE.get(0), "2025-02-04 10:00+00"}, new String[] {PEOPLE.get(1), "2025-02-04 10:00+00"},
                new String[] {PEOPLE.get(1), "2025-02-25 10:00+00"})) {
            jdbc.sql("""
                    insert into training.workout (id, account_id, client_id, started_at, unclean_exercise_ids, paused_seconds)
                    values (gen_random_uuid(), :id::uuid, gen_random_uuid(), :at::timestamptz, '{}', 0)""")
                    .param("id", workout[0]).param("at", workout[1]).update();
        }
        jdbc.sql("""
                insert into measurement.weigh_in (id, account_id, client_id, measured_at, kg, source)
                values (gen_random_uuid(), :id::uuid, gen_random_uuid(), '2025-02-12 07:00+00', 80.0, 'MANUAL')""").param("id", PEOPLE.getFirst()).update();
        jdbc.sql("""
                insert into telemetry.feedback (id, account_id, sent_at, body, app_version, os_version, device_model)
                values (gen_random_uuid(), :id::uuid, '2025-03-05 09:00+00', E'The rest timer\\n  is   too loud', '1.0.2', '26.1', 'iPhone 16 Pro')""")
                .param("id", PEOPLE.getFirst()).update();
        jdbc.sql("""
                insert into telemetry.client_error (account_id, occurred_at, received_at, app_version, os_version, fatal, error_name, message, frames, screen)
                values (:id::uuid, '2025-03-05 09:00+00', '2025-03-05 09:00+00', '1.0.2', '26.1', true, 'TypeError', 'Cannot read property … of undefined',
                        array['at render (main.jsbundle:1:2)'], '/(tabs)/food')""").param("id", PEOPLE.getFirst()).update();
    }

    @AfterEach
    void removeTheSyntheticRows() {
        for (String table : List.of("telemetry.product_event", "telemetry.client_error", "telemetry.feedback", "training.workout", "measurement.weigh_in",
                "decision.weekly_call")) {
            jdbc.sql("delete from " + table + " where account_id::text like :accounts").param("accounts", ACCOUNTS).update();
        }
        jdbc.sql("delete from identity.account where id::text like :accounts").param("accounts", ACCOUNTS).update();
        jdbc.sql("delete from telemetry.anonymous_count where app_version = '0.0.1'").update();
    }

    @Test
    void eachChannelIsItsPeoplesLatestAnswerAndHowFarTheyGotAndASmallOneShowsNoFigure() throws Exception {
        // ADR-280 #5: five said TikTok (one had said Instagram first: the latest answer counts), two said Reddit.
        event(PEOPLE.getFirst(), "SOURCE_ANSWERED", "2025-03-01 09:00+00", "channel", "INSTAGRAM");
        for (String id : PEOPLE) {
            event(id, "SOURCE_ANSWERED", "2025-03-01 10:00+00", "channel", "TIKTOK");
        }
        for (String id : SMALL_WEEK) {
            event(id, "SOURCE_ANSWERED", "2025-03-01 10:00+00", "channel", "REDDIT");
            event(id, "PAYWALL_VIEWED", "2025-03-01 11:00+00", "source", "SETTINGS");
        }
        event(PEOPLE.getFirst(), "PAYWALL_VIEWED", "2025-03-01 11:00+00", "source", "SETTINGS");

        Map<Object, Map<String, Object>> channels = new LinkedHashMap<>();
        section("sources").forEach(row -> channels.put(row.get("channel"), row));

        assertThat(channels.keySet()).containsExactly("TIKTOK", "REDDIT");
        assertThat(channels.get("TIKTOK")).containsEntry("people", "5").containsEntry("saw_the_plans", 1L).containsEntry("onboarded", 0L)
                .containsEntry("first_real_call", 0L).containsEntry("in_a_trial_now", 0L).containsEntry("paying_now", 0L);
        assertThat(channels.get("REDDIT")).containsEntry("people", "under 5").containsEntry("saw_the_plans", null).containsEntry("paying_now", null);
    }

    @Test
    void beforeSignInIsTheRecentDaysTotalsAndASmallTotalShowsNoFigure() throws Exception {
        // ADR-280 #3: counters, not people; a day before the recent days is left out.
        for (Object[] row : new Object[][] {{"2025-03-09", "WELCOME_VIEWED", null, 9}, {"2025-03-08", "WELCOME_VIEWED", null, 3},
                {"2025-03-09", "SIGN_IN_FINISHED", "SUCCESS", 7}, {"2025-03-09", "SIGN_IN_FINISHED", "RATE_LIMITED", 2},
                {"2025-01-01", "WELCOME_VIEWED", null, 50}}) {
            jdbc.sql("insert into telemetry.anonymous_count (day, app_version, name, outcome, count) values (:day::date, '0.0.1', :name, :outcome, :count)")
                    .param("day", row[0]).param("name", row[1]).param("outcome", row[2]).param("count", row[3]).update();
        }

        List<Map<String, Object>> rows = section("before_sign_in");

        assertThat(rows).extracting(row -> row.get("step") + " " + row.get("outcome"))
                .containsExactly("WELCOME_VIEWED null", "SIGN_IN_FINISHED RATE_LIMITED", "SIGN_IN_FINISHED SUCCESS");
        assertThat((BigDecimal) rows.get(0).get("total")).isEqualByComparingTo("12");
        assertThat(rows.get(1).get("total")).isNull();
        assertThat((BigDecimal) rows.get(2).get("total")).isEqualByComparingTo("7");
    }

    @Test
    void theNorthStarCountsOpenChangingCallsApartFromContinueAndHeldCallsAndWhatStayedApplied() throws Exception {
        // K-1457, ADR-256: the week of Feb 24, five people kept going (CONTINUE); the week of Mar 3, five changing calls, four stayed applied and
        // one was put back; one more person's call that week was held back by the lock.
        for (String id : PEOPLE) {
            call(id, "2025-02-25 08:00+00", "CONTINUE", "NOT_NEEDED", false);
        }
        for (int i = 0; i < PEOPLE.size(); i++) {
            call(PEOPLE.get(i), "2025-03-04 08:00+00", "ADJUST_CALORIES", i == 0 ? "UNDONE" : "APPLIED", false);
        }
        call(SMALL_WEEK.getFirst(), "2025-03-04 09:00+00", "ADJUST_CALORIES", "PENDING", true);

        Map<String, Map<String, Object>> byWeek = new java.util.HashMap<>();
        section("north_star").forEach(row -> byWeek.put((String) row.get("week"), row));

        assertThat(byWeek.get("2025-02-24")).containsEntry("people_with_a_continue", 5L).containsEntry("people_with_a_changing_call", null);
        assertThat(byWeek.get("2025-03-03")).containsEntry("people_with_a_changing_call", 5L).containsEntry("people_with_a_continue", null)
                .as("four kept and one put back: both under the smallest cell").containsEntry("changing_calls_kept", null)
                .containsEntry("changing_calls_put_back", null).containsEntry("people_with_a_held_call", null);
    }

    private void call(String account, String at, String action, String application, boolean heldBack) {
        jdbc.sql("""
                insert into decision.weekly_call (id, account_id, client_id, week_of, made_on, decided_at, parameters_hash, snapshot, decision,
                                                  application, held_back, undone_at, applied_at, plan_before, plan_after)
                values (gen_random_uuid(), :id::uuid, gen_random_uuid(), (:at::timestamptz)::date, (:at::timestamptz)::date, :at::timestamptz, 'synthetic',
                        '{}'::jsonb, jsonb_build_object('action', jsonb_build_object('type', :action::text)), :application, :held,
                        case when :application = 'UNDONE' then :at::timestamptz end,
                        case when :application in ('APPLIED', 'UNDONE') then :at::timestamptz end,
                        case when :application in ('APPLIED', 'UNDONE') then '{}'::jsonb end,
                        case when :application in ('APPLIED', 'UNDONE') then '{}'::jsonb end)""")
                .param("id", account).param("at", at).param("action", action).param("application", application).param("held", heldBack).update();
    }

    @Test
    void theFunnelFollowsTheSignUpWeekAndItsWeeksTwoAndFour() throws Exception {
        Map<String, Object> week = section("funnel").stream().filter(row -> "2025-02-03".equals(row.get("cohort"))).findFirst().orElseThrow();

        assertThat(week).containsEntry("started", "5").containsEntry("onboarded", 0L).containsEntry("first_workout", 2L)
                .containsEntry("first_weigh_in", 1L).containsEntry("first_meal", 0L).containsEntry("first_real_call", 0L);
        assertThat((BigDecimal) week.get("week_2_pct")).isEqualByComparingTo("20.0");
        assertThat((BigDecimal) week.get("week_4_pct")).isEqualByComparingTo("20.0");
    }

    @Test
    void aSmallWeekShowsOnlyThatItIsSmallAndNoTotalGivesItAway() throws Exception {
        // Two more accounts a week later: their week is under five. With a total row, total minus the five-account week
        // would give the two away (the review of K-1433); there is no total, and the small week shows no figure at all.
        for (String id : SMALL_WEEK) {
            jdbc.sql("insert into identity.account (id, apple_subject, created_at) values (:id::uuid, :subject, '2025-02-10 10:00+00')")
                    .param("id", id).param("subject", "synthetic-" + id).update();
        }
        jdbc.sql("""
                insert into training.workout (id, account_id, client_id, started_at, unclean_exercise_ids, paused_seconds)
                values (gen_random_uuid(), :id::uuid, gen_random_uuid(), '2025-02-11 10:00+00', '{}', 0)""").param("id", SMALL_WEEK.getFirst()).update();

        List<Map<String, Object>> funnel = section("funnel");

        assertThat(funnel).extracting(row -> row.get("cohort")).doesNotContain("total (window)").contains("2025-02-03", "2025-02-10");
        Map<String, Object> small = funnel.stream().filter(row -> "2025-02-10".equals(row.get("cohort"))).findFirst().orElseThrow();
        assertThat(small).containsEntry("started", "under 5");
        assertThat(small).allSatisfy((column, value) -> {
            if (!column.equals("cohort") && !column.equals("started")) {
                assertThat(value).as(column).isNull();
            }
        });
        List<Map<String, Object>> retention = section("retention");
        assertThat(retention).extracting(row -> row.get("cohort")).doesNotContain("total (window)").contains("2025-02-03", "2025-02-10");
        Map<String, Object> smallRetention = retention.stream().filter(row -> "2025-02-10".equals(row.get("cohort"))).findFirst().orElseThrow();
        assertThat(smallRetention).containsEntry("started", "under 5").containsEntry("day_1_pct", null).containsEntry("day_7_pct", null)
                .containsEntry("day_30_pct", null);
    }

    @Test
    void retentionIsTheShareBackOnDaysOneSevenAndThirtyByAnythingTheyDidOrByOpeningTheApp() throws Exception {
        // K-1489, ADR-230 Ek 1: day 1 (Feb 4) two workouts; day 7 (Feb 10) one person only opened the app; day 30 (Mar 5) two opened it.
        // A food search on day 27 is not an open and not on a measured day.
        event(PEOPLE.get(2), "APP_OPENED", "2025-02-10 08:00+00", "outcome", null);
        event(PEOPLE.get(3), "APP_OPENED", "2025-03-05 08:00+00", "outcome", null);
        event(PEOPLE.get(4), "APP_OPENED", "2025-03-05 20:00+00", "outcome", null);
        event(PEOPLE.get(4), "APP_OPENED", "2025-03-05 21:00+00", "outcome", null);

        Map<String, Object> week = section("retention").stream().filter(row -> "2025-02-03".equals(row.get("cohort"))).findFirst().orElseThrow();

        assertThat(week.keySet()).containsExactly("cohort", "started", "day_1_pct", "day_7_pct", "day_30_pct");
        assertThat(week).containsEntry("started", "5");
        assertThat((BigDecimal) week.get("day_1_pct")).isEqualByComparingTo("40.0");
        assertThat((BigDecimal) week.get("day_7_pct")).isEqualByComparingTo("20.0");
        assertThat((BigDecimal) week.get("day_30_pct")).isEqualByComparingTo("40.0");
    }

    @Test
    void aDayNotYetOverForTheWeekShowsNoShare() throws Exception {
        // Five accounts made Feb 24: their day 1 and day 7 are over by Mar 10, their day 30 (Mar 26) is not.
        for (String id : YOUNG_WEEK) {
            jdbc.sql("insert into identity.account (id, apple_subject, created_at) values (:id::uuid, :subject, '2025-02-24 10:00+00')")
                    .param("id", id).param("subject", "synthetic-" + id).update();
        }

        Map<String, Object> week = section("retention").stream().filter(row -> "2025-02-24".equals(row.get("cohort"))).findFirst().orElseThrow();

        assertThat(week).containsEntry("started", "5");
        assertThat((BigDecimal) week.get("day_1_pct")).isEqualByComparingTo("0.0");
        assertThat((BigDecimal) week.get("day_7_pct")).isEqualByComparingTo("0.0");
        assertThat(week).containsEntry("day_30_pct", null);
    }

    @Test
    void eachOnboardingStepSaysHowManyWentOnToALaterStep() throws Exception {
        // Five reached GOAL, three of them went on to DAYS (a later step in the flow's order); DAYS itself is under five.
        Map<Object, Map<String, Object>> steps = new LinkedHashMap<>();
        section("onboarding_steps").forEach(row -> steps.put(row.get("step"), row));

        assertThat(steps.get("GOAL")).containsEntry("people", 5L).containsEntry("went_on", 3L);
        assertThat((BigDecimal) steps.get("GOAL").get("went_on_pct")).isEqualByComparingTo("60.0");
        assertThat(steps.get("DAYS")).containsEntry("people", null).containsEntry("went_on", null).containsEntry("went_on_pct", null);
    }

    @Test
    void aStepFewerThanFiveReachedShowsNoFigure() throws Exception {
        Map<Object, Object> steps = new LinkedHashMap<>();
        section("onboarding_steps").forEach(row -> steps.put(row.get("step"), row.get("people")));

        assertThat(steps).containsEntry("GOAL", 5L).containsEntry("DAYS", null);
        assertThat(List.copyOf(steps.keySet())).containsSubsequence("GOAL", "DAYS");
    }

    @Test
    void theFoodSearchIsItsSpeedAndItsFailures() throws Exception {
        Map<String, Object> search = section("food_search").getFirst();

        assertThat(search).containsEntry("searches", 6L).containsEntry("people", 5L);
        assertThat((BigDecimal) search.get("p50_ms")).isEqualByComparingTo("300");
        assertThat((BigDecimal) search.get("failed_pct")).isEqualByComparingTo("16.7");
    }

    @Test
    void anOldEventIsInNoSectionAndAnErrorShowsNoOne() throws Exception {
        assertThat(section("features")).extracting(row -> row.get("event")).doesNotContain("APP_OPENED");
        Map<String, Object> error = section("errors").stream().filter(row -> "TypeError".equals(row.get("error_name"))).findFirst().orElseThrow();
        assertThat(error).containsEntry("people", "under 5").containsEntry("fatal", true);
    }

    @Test
    void feedbackIsItsTextOnOneLineWithoutWho() throws Exception {
        List<Map<String, Object>> feedback = section("feedback");

        assertThat(feedback).extracting(row -> row.get("text")).contains("The rest timer is too loud");
        assertThat(feedback.getFirst().keySet()).containsExactly("day", "app_version", "device_model", "text");
    }

    @Test
    void noSectionHasAColumnThatIsAPerson() throws Exception {
        for (String name : List.of("north_star", "funnel", "retention", "money", "onboarding_steps", "features", "food_search", "errors", "call_feedback", "feedback")) {
            for (Map<String, Object> row : section(name)) {
                assertThat(row.keySet()).as(name).doesNotContain("account_id", "id", "apple_subject");
            }
        }
    }

    /** One section of the file, run as is on one connection with the report's moment set (psql reads the same file on the server). */
    private List<Map<String, Object>> section(String name) throws SQLException, IOException {
        String sql = Files.readString(REPORT);
        Matcher matcher = SECTION.matcher(sql);
        Map<String, String> sections = new LinkedHashMap<>();
        String current = null;
        int start = 0;
        while (matcher.find()) {
            if (current != null) {
                sections.put(current, sql.substring(start, matcher.start()));
            }
            current = matcher.group(1);
            start = matcher.end();
        }
        sections.put(current, sql.substring(start));
        try (Connection connection = dataSource.getConnection(); Statement statement = connection.createStatement()) {
            statement.execute("set default_transaction_read_only = on");
            statement.execute("set keel.report_as_of = '" + AS_OF + "'");
            try (ResultSet result = statement.executeQuery(sections.get(name).strip().replaceAll(";\\s*$", ""))) {
                ResultSetMetaData meta = result.getMetaData();
                List<Map<String, Object>> rows = new ArrayList<>();
                while (result.next()) {
                    Map<String, Object> row = new LinkedHashMap<>();
                    for (int column = 1; column <= meta.getColumnCount(); column++) {
                        row.put(meta.getColumnLabel(column), result.getObject(column));
                    }
                    rows.add(row);
                }
                return rows;
            } finally {
                statement.execute("reset all");
            }
        }
    }

    private void event(String account, String name, String at, String field, String value) {
        jdbc.sql("insert into telemetry.product_event (account_id, name, occurred_at, received_at, app_version, os_version, " + field + ") "
                + "values (:id::uuid, :name, :at::timestamptz, :at::timestamptz, '1.0.2', '26.1', :value)")
                .param("id", account).param("name", name).param("at", at).param("value", value).update();
    }
}
