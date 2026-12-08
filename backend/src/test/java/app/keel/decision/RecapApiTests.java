package app.keel.decision;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.consent.ConsentTextVersions;
import app.keel.identity.TestSessions;
import app.keel.persistence.PostgresTestConfiguration;
import app.keel.shared.AccountId;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.json.JsonMapper;

/**
 * The recap after unlogged days (K-1501, ADR-278; contract RecapPlan): offered from two unlogged days, as a card short of the
 * return question and before it after; blocks by the gap's length; behind the health data consent; kept once per gap; a PARTLY
 * or NO pauses the block's days for the check-in week and the consistency, never for the adherence window; gone with the consent
 * and in the export. Days are counted on the server's clock in UTC, the profile's zone.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestConfiguration.class)
class RecapApiTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String RECAP = "/v1/return/recap";

    @Autowired
    MockMvcTester mvc;

    @Autowired
    ApplicationContext context;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    Clock clock;

    @Autowired
    StateStore states;

    @Test
    void itIsHealthDataSoItWaitsForTheConsent() {
        AccountId account = account(false);
        cardio(account, 5);

        assertThat(send(account, "GET", RECAP, null)).hasStatus(403);
        assertThat(send(account, "POST", RECAP, Map.of("blocks", List.of()))).hasStatus(403);
    }

    @Test
    void oneUnloggedDayIsNothingToRecapAndTwoAreACard() throws Exception {
        AccountId none = account(true);
        assertThat(send(none, "GET", RECAP, null)).as("no log: new, not returning").hasStatus(404);

        AccountId one = account(true);
        cardio(one, 2);
        assertThat(send(one, "GET", RECAP, null)).hasStatus(404);
        assertThat(send(one, "POST", RECAP, Map.of("blocks", List.of()))).hasStatus(404);

        AccountId two = account(true);
        cardio(two, 3);
        Map<String, Object> plan = read(send(two, "GET", RECAP, null));
        assertThat(plan).containsEntry("lastLogOn", today().minusDays(3).toString()).containsEntry("unloggedDays", 2).containsEntry("offer", "CARD")
                .containsEntry("answered", false).containsEntry("weighInToday", true).containsEntry("sessionsPerWeek", 1).doesNotContainKey("anchor");
        assertThat(blocks(plan)).containsExactly(
                Map.of("kind", "DAY", "from", today().minusDays(2).toString(), "to", today().minusDays(2).toString(), "days", 1, "asksSteps", true),
                Map.of("kind", "DAY", "from", today().minusDays(1).toString(), "to", today().minusDays(1).toString(), "days", 1, "asksSteps", true));
    }

    @Test
    void afterTheReturnQuestionsDaysItComesFirstInTwoBlocks() throws Exception {
        AccountId account = account(true);
        cardio(account, 9);

        Map<String, Object> plan = read(send(account, "GET", RECAP, null));

        assertThat(plan).containsEntry("offer", "RETURN").containsEntry("unloggedDays", 8);
        assertThat(blocks(plan)).extracting(block -> block.get("kind")).containsAnyOf("WEEKDAYS", "WEEKEND").doesNotContain("DAY");
        assertThat(blocks(plan).stream().mapToInt(block -> (Integer) block.get("days")).sum()).as("every day in one block").isEqualTo(8);
        // The return question answered: the recap is still there for the gap, as the card.
        assertThat(send(account, "POST", "/v1/return", Map.of("choice", "PICK_UP"))).hasStatusOk();
        assertThat(read(send(account, "GET", RECAP, null))).containsEntry("offer", "CARD");
    }

    @Test
    void aDayWithAStepCountIsNotAskedAboutAgain() throws Exception {
        AccountId account = account(true);
        cardio(account, 3);
        steps(account, 2, 8000);
        steps(account, 1, 6000);

        assertThat(blocks(read(send(account, "GET", RECAP, null)))).extracting(block -> block.get("asksSteps")).containsOnly(false);
    }

    @Test
    void theFoodAnchorIsAFullyLoggedDayOfTheUsersOwnWithoutCalories() throws Exception {
        AccountId account = account(true);
        for (int back = 6; back <= 9; back++) {
            for (String slot : List.of("BREAKFAST", "LUNCH", "DINNER")) {
                meal(account, back, slot);
            }
        }

        Map<String, Object> plan = read(send(account, "GET", RECAP, null));

        @SuppressWarnings("unchecked")
        Map<String, Object> anchor = (Map<String, Object>) plan.get("anchor");
        assertThat(LocalDate.parse((String) anchor.get("day"))).isBetween(today().minusDays(9), today().minusDays(6));
        assertThat(JSON.writeValueAsString(anchor)).contains("Chicken breast, roasted").doesNotContain("kcal").doesNotContain("protein");
    }

    @Test
    void anAnswerIsKeptOncePerGapAndAPartlyOrNoPausesItsDaysOnly() throws Exception {
        AccountId account = account(true);
        cardio(account, 4);
        LocalDate first = today().minusDays(3);
        LocalDate second = today().minusDays(2);

        Map<String, Object> kept = read(send(account, "POST", RECAP, Map.of("blocks", List.of(
                block(first, Map.of("food", "LESS", "sessions", 0, "usualPlan", "NO")),
                block(second, Map.of("usualPlan", "YES"))))));

        assertThat(kept).containsEntry("answered", true);
        assertThat(offRoutine(account)).containsExactly(List.of(first.toString(), first.toString()));
        // The check-in week and the consistency see the paused day; the adherence window and the training's weeks do not (U2).
        assertThat(states.days(account, first, today())).containsExactly(first);
        assertThat(states.declaredDays(account, first, today())).isEmpty();
        assertThat(states.declaredDaysUpTo(account, today())).isEmpty();
        assertThat(states.latest(account, today().minusDays(6), today())).hasValue(app.keel.engine.DeclaredContext.OFF_ROUTINE);
        // It is no state of today: nothing to be back from, no "still so?".
        assertThat(send(account, "GET", "/v1/state", null)).hasStatus(404);

        // Said again for the same gap: the newer replaces the older, and the days it paused with it.
        assertThat(send(account, "POST", RECAP, Map.of("blocks", List.of(block(second, Map.of("usualPlan", "PARTLY")))))).hasStatusOk();
        assertThat(offRoutine(account)).containsExactly(List.of(second.toString(), second.toString()));
        assertThat(jdbc.sql("select count(*) from decision.gap_recap where account_id = :a").param("a", account.value()).query(Integer.class).single())
                .isEqualTo(1);
    }

    @Test
    void aTwoDayGapsNoIsKeptAsContextAndPausesNothing() throws Exception {
        // ADR-278 Ek 1 (the owner's decision): only a gap of recap_pause_min_gap_days (3) or more pauses; this week's call is not held.
        AccountId account = account(true);
        cardio(account, 3);
        LocalDate first = today().minusDays(2);

        assertThat(read(send(account, "POST", RECAP, Map.of("blocks", List.of(block(first, Map.of("usualPlan", "NO")))))))
                .containsEntry("answered", true);

        assertThat(offRoutine(account)).isEmpty();
        assertThat(states.latest(account, today().minusDays(6), today())).isEmpty();
        assertThat(jdbc.sql("select count(*) from decision.gap_recap where account_id = :a").param("a", account.value()).query(Integer.class).single())
                .isEqualTo(1);
    }

    @Test
    void anAnswerMustNameABlockOfThePlanOnceWithNoMoreSessionsThanDays() {
        AccountId account = account(true);
        cardio(account, 4);
        LocalDate first = today().minusDays(3);

        assertThat(send(account, "POST", RECAP, Map.of("blocks", List.of(block(today().minusDays(9), Map.of()))))).hasStatus(400);
        assertThat(send(account, "POST", RECAP, Map.of("blocks", List.of(block(first, Map.of()), block(first, Map.of()))))).hasStatus(400);
        assertThat(send(account, "POST", RECAP, Map.of("blocks", List.of(block(first, Map.of("sessions", 2)))))).hasStatus(400);
        assertThat(send(account, "POST", RECAP, Map.of())).hasStatus(400);
        assertThat(offRoutine(account)).isEmpty();
    }

    @Test
    void aRecapsDaysAreNeverDeclared() {
        AccountId account = account(true);

        assertThat(send(account, "PUT", "/v1/state", Map.of("kind", "OFF_ROUTINE"))).hasStatus(400);
    }

    @Test
    @SuppressWarnings("unchecked")
    void theRecapIsInTheExportAndGoesWithTheConsentAndTheDaysItPaused() throws Exception {
        AccountId account = account(true);
        cardio(account, 4);
        LocalDate first = today().minusDays(3);
        assertThat(send(account, "POST", RECAP, Map.of("blocks", List.of(block(first, Map.of("steps", "LESS", "usualPlan", "NO")))))).hasStatusOk();

        Map<String, Object> export = read(send(account, "GET", "/v1/account/export", null));
        List<Map<String, Object>> recaps = (List<Map<String, Object>>) ((Map<String, Object>) ((Map<String, Object>) export.get("sections"))
                .get("decision")).get("gapRecaps");
        assertThat(recaps).singleElement().satisfies(recap -> assertThat(recap).containsEntry("lastLogOn", today().minusDays(4).toString()));
        assertThat(JSON.writeValueAsString(recaps)).contains("LESS").contains("NO");

        assertThat(mvc.delete().uri("/v1/consents/HEALTH_DATA?confirmDataDeletion=true").header("Authorization", TestSessions.bearer(context, account))
                .exchange()).hasStatusOk();
        assertThat(jdbc.sql("select count(*) from decision.gap_recap where account_id = :a").param("a", account.value()).query(Integer.class).single())
                .isZero();
        assertThat(offRoutine(account)).isEmpty();
    }

    @Test
    void withoutAProfileThereIsNoCalendar() {
        AccountId account = TestSessions.newAccount();
        assertThat(send(account, "PUT", "/v1/consents/HEALTH_DATA", Map.of("textVersion", ConsentTextVersions.HEALTH_DATA))).hasStatusOk();

        assertThat(send(account, "GET", RECAP, null)).hasStatus(409);
    }

    @Test
    void itNeedsASignedInUser() {
        assertThat(mvc.get().uri(RECAP).exchange()).hasStatus(401);
    }

    private static Map<String, Object> block(LocalDate day, Map<String, Object> answers) {
        Map<String, Object> block = new HashMap<>(answers);
        block.put("kind", "DAY");
        block.put("from", day.toString());
        return block;
    }

    /** The recap's paused days, first and last of each. */
    private List<List<String>> offRoutine(AccountId account) {
        return jdbc.sql("select starts_on, ends_on from decision.declared_state where account_id = :a and kind = 'OFF_ROUTINE' and recap_id is not null"
                        + " order by starts_on").param("a", account.value())
                .query((row, n) -> List.of(row.getObject("starts_on", LocalDate.class).toString(), row.getObject("ends_on", LocalDate.class).toString()))
                .list();
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> blocks(Map<String, Object> plan) {
        return (List<Map<String, Object>>) plan.get("blocks");
    }

    private static LocalDate today() {
        return LocalDate.now(ZoneOffset.UTC);
    }

    /** A man in UTC who trains on Mondays, with the health data consent or without it. */
    private AccountId account(boolean healthData) {
        AccountId account = TestSessions.newAccount();
        if (healthData) {
            assertThat(send(account, "PUT", "/v1/consents/HEALTH_DATA", Map.of("textVersion", ConsentTextVersions.HEALTH_DATA))).hasStatusOk();
        }
        assertThat(send(account, "PUT", "/v1/profile", Map.of("goal", "LOSE_FAT", "sex", "MALE", "heightCm", 180, "birthYear", 1996,
                "programChoice", "BUILD_ONE_FOR_ME", "units", "METRIC",
                "schedule", Map.of("trainingDays", List.of("MONDAY"), "checkInDay", today().getDayOfWeek().name(), "timeZone", "UTC"))))
                .hasStatusOk();
        return account;
    }

    private void cardio(AccountId account, int daysAgo) {
        assertThat(send(account, "POST", "/v1/cardio-sessions", Map.of("clientId", UUID.randomUUID(),
                "day", today().minusDays(daysAgo).toString(), "minutes", 30, "source", "MANUAL"))).hasStatus(201);
    }

    private void steps(AccountId account, int daysAgo, int count) {
        jdbc.sql("insert into measurement.activity_day (account_id, day, steps) values (:a, :day, :steps)")
                .param("a", account.value()).param("day", today().minusDays(daysAgo)).param("steps", count).update();
    }

    private void meal(AccountId account, int daysAgo, String slot) {
        jdbc.sql("""
                insert into nutrition.food (id, name, source, kcal, protein_g, carbs_g, fat_g)
                values ('fdc:171477', 'Chicken breast, roasted', 'FOUNDATION', 165, 31, 0, 3.6) on conflict (id) do nothing""").update();
        assertThat(send(account, "POST", "/v1/meals", Map.of("clientId", UUID.randomUUID(),
                "eatenAt", clock.instant().minus(Duration.ofDays(daysAgo)).toString(), "slot", slot,
                "items", List.of(Map.of("foodId", "fdc:171477", "amount", Map.of("quantity", 200, "unit", "g")))))).hasStatus(201);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> read(MvcTestResult result) throws Exception {
        assertThat(result).hasStatusOk();
        return JSON.readValue(result.getResponse().getContentAsString(), Map.class);
    }

    private MvcTestResult send(AccountId account, String method, String uri, Object body) {
        var request = switch (method) {
            case "GET" -> mvc.get();
            case "PUT" -> mvc.put();
            default -> mvc.post();
        };
        request = request.uri(uri).header("Authorization", TestSessions.bearer(context, account));
        if (body != null) {
            request = request.contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(body));
        }
        return request.exchange();
    }
}
