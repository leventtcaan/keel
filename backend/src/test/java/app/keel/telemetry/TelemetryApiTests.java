package app.keel.telemetry;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.identity.TestSessions;
import app.keel.persistence.PostgresTestConfiguration;
import app.keel.shared.AccountId;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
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
 * First-party events, caught errors and feedback (K-1430, ADR-230): kept with the account, only the contract's closed fields,
 * an error's text cleaned again, the phone's clock bounded, and each row gone after its keep.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestConfiguration.class)
class TelemetryApiTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Autowired
    MockMvcTester mvc;

    @Autowired
    ApplicationContext context;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    TelemetryCleanup cleanup;

    @Test
    void aBatchOfEventsIsKeptWithTheAccountAndOnlyItsClosedFields() throws Exception {
        AccountId account = TestSessions.newAccount();
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);

        MvcTestResult result = post(account, "/v1/telemetry/events", batch(List.of(
                Map.of("name", "ONBOARDING_STEP", "at", now.toString(), "step", "GOAL"),
                Map.of("name", "FOOD_SEARCHED", "at", now.toString(), "outcome", "EMPTY", "durationMs", 640),
                Map.of("name", "CALL_FEEDBACK", "at", now.toString(), "answer", "HELPED", "changed", true),
                // A field the contract does not have is not kept.
                Map.of("name", "MEAL_LOGGED", "at", now.toString(), "source", "BARCODE", "kcal", 640, "food", "Bal"))));

        assertThat(result).hasStatus(204);
        List<Map<String, Object>> rows = jdbc.sql("""
                select name, step, source, outcome, duration_ms, answer, changed, app_version, os_version from telemetry.product_event
                where account_id = :account order by id""").param("account", account.value()).query().listOfRows();
        assertThat(rows).extracting(row -> row.get("name")).containsExactly("ONBOARDING_STEP", "FOOD_SEARCHED", "CALL_FEEDBACK", "MEAL_LOGGED");
        assertThat(rows.get(0)).containsEntry("step", "GOAL").containsEntry("app_version", "1.0.2").containsEntry("os_version", "26.1");
        assertThat(rows.get(1)).containsEntry("outcome", "EMPTY").containsEntry("duration_ms", 640);
        assertThat(rows.get(2)).containsEntry("answer", "HELPED").containsEntry("changed", true);
        assertThat(rows.get(3)).containsEntry("source", "BARCODE");
    }

    @Test
    void anUnknownNameOrValueIsRefusedAndNothingOfTheBatchIsKept() throws Exception {
        AccountId account = TestSessions.newAccount();
        String now = Instant.now().toString();

        assertThat(post(account, "/v1/telemetry/events", batch(List.of(Map.of("name", "APP_OPENED", "at", now), Map.of("name", "WEIGHT_82", "at", now)))))
                .hasStatus(400);
        assertThat(post(account, "/v1/telemetry/events", batch(List.of(Map.of("name", "FOOD_SEARCHED", "at", now, "outcome", "bal")))))
                .hasStatus(400);
        assertThat(post(account, "/v1/telemetry/events", batch(List.of(Map.of("name", "FOOD_SEARCHED", "at", now, "durationMs", 600_001)))))
                .hasStatus(400);
        assertThat(count("telemetry.product_event", account)).isZero();
    }

    @Test
    void aBatchIsAtMostAHundredAndNeverEmpty() throws Exception {
        AccountId account = TestSessions.newAccount();
        List<Map<String, Object>> many = new ArrayList<>();
        for (int i = 0; i < 101; i++) {
            many.add(Map.of("name", "APP_OPENED", "at", Instant.now().toString()));
        }

        assertThat(post(account, "/v1/telemetry/events", batch(many))).hasStatus(400);
        assertThat(post(account, "/v1/telemetry/events", batch(List.of()))).hasStatus(400);
        assertThat(post(account, "/v1/telemetry/events", batch(many.subList(0, 100)))).hasStatus(204);
        assertThat(count("telemetry.product_event", account)).isEqualTo(100);
    }

    @Test
    void anEventFromAPhonesWrongClockIsDroppedAndTheBatchStillAnswered() throws Exception {
        AccountId account = TestSessions.newAccount();
        Instant now = Instant.now();

        MvcTestResult result = post(account, "/v1/telemetry/events", batch(List.of(
                Map.of("name", "APP_OPENED", "at", now.minus(31, ChronoUnit.DAYS).toString()),
                Map.of("name", "APP_OPENED", "at", now.plus(2, ChronoUnit.DAYS).toString()),
                Map.of("name", "APP_OPENED", "at", now.minus(29, ChronoUnit.DAYS).toString()))));

        assertThat(result).hasStatus(204);
        assertThat(count("telemetry.product_event", account)).isEqualTo(1);
    }

    @Test
    void aVersionIsAVersionNeverAnIdentifier() throws Exception {
        AccountId account = TestSessions.newAccount();
        Map<String, Object> body = new HashMap<>(batch(List.of(Map.of("name", "APP_OPENED", "at", Instant.now().toString()))));
        body.put("appVersion", "5F1C2A9B-AB12");

        assertThat(post(account, "/v1/telemetry/events", body)).hasStatus(400);
    }

    @Test
    void anErrorsTextIsCleanedAgainOnTheServer() throws Exception {
        AccountId account = TestSessions.newAccount();

        MvcTestResult result = post(account, "/v1/telemetry/errors", Map.of("appVersion", "1.0.2", "osVersion", "26.1", "errors", List.of(
                Map.of("at", Instant.now().toString(), "fatal", true, "name", "TypeError",
                        "message", "Cannot read 'kcal' of undefined for \"bal\" at 82.4 kg, mail ada@example.com",
                        "frames", List.of("at render (/private/var/containers/Bundle/Application/5F1C/Keel.app/main.jsbundle:1:48211)"),
                        "screen", "/(tabs)/food"))));

        assertThat(result).hasStatus(204);
        Map<String, Object> row = jdbc.sql("select fatal, error_name, message, array_to_string(frames, '|') as frames, screen from telemetry.client_error where account_id = :account")
                .param("account", account.value()).query().singleRow();
        assertThat(row).containsEntry("fatal", true).containsEntry("error_name", "TypeError").containsEntry("screen", "/(tabs)/food")
                .containsEntry("message", "Cannot read … of undefined for … at #.# …")
                .containsEntry("frames", "at render (main.jsbundle:1:48211)");
    }

    @Test
    void aScreenIsARouteTemplateNotItsParameters() throws Exception {
        AccountId account = TestSessions.newAccount();

        MvcTestResult result = post(account, "/v1/telemetry/errors", Map.of("appVersion", "1.0.2", "osVersion", "26.1", "errors", List.of(
                Map.of("at", Instant.now().toString(), "fatal", false, "name", "Error", "message", "x", "frames", List.of(),
                        "screen", "/exercise?id=Bench Press"))));

        assertThat(result).hasStatus(400);
    }

    @Test
    void feedbackIsThePersonsWordsWithWhatTheyWereShown() throws Exception {
        AccountId account = TestSessions.newAccount();

        MvcTestResult result = post(account, "/v1/feedback", Map.of("appVersion", "1.0.2", "osVersion", "26.1", "deviceModel", "iPhone 16 Pro",
                "text", "  The barcode scanner misses Turkish products.  "));

        assertThat(result).hasStatus(204);
        assertThat(jdbc.sql("select body from telemetry.feedback where account_id = :account").param("account", account.value()).query(String.class).single())
                .isEqualTo("The barcode scanner misses Turkish products.");
        assertThat(post(account, "/v1/feedback", Map.of("appVersion", "1.0.2", "osVersion", "26.1", "deviceModel", "iPhone 16 Pro", "text", "   ")))
                .hasStatus(400);
        assertThat(post(account, "/v1/feedback", Map.of("appVersion", "1.0.2", "osVersion", "26.1", "deviceModel", "iPhone 16 Pro", "text", "a".repeat(2001))))
                .hasStatus(400);
    }

    @Test
    void theSourceAnswerTheShareCardAndTheRecapAreKeptByTheirClosedFields() throws Exception {
        // ADR-280 #1, #2: a channel and a card's kind from fixed lists; the recap's answers have no field at all.
        AccountId account = TestSessions.newAccount();
        String now = Instant.now().truncatedTo(ChronoUnit.SECONDS).toString();

        MvcTestResult result = post(account, "/v1/telemetry/events", batch(List.of(
                Map.of("name", "SOURCE_ANSWERED", "at", now, "channel", "TIKTOK"),
                Map.of("name", "STICKER_SHARED", "at", now, "kind", "PR"),
                Map.of("name", "RECAP_ANSWERED", "at", now, "eating", "LESS", "steps", 4000))));

        assertThat(result).hasStatus(204);
        List<Map<String, Object>> rows = jdbc.sql("select name, channel, kind from telemetry.product_event where account_id = :account order by id")
                .param("account", account.value()).query().listOfRows();
        assertThat(rows).extracting(row -> row.get("name")).containsExactly("SOURCE_ANSWERED", "STICKER_SHARED", "RECAP_ANSWERED");
        assertThat(rows.get(0)).containsEntry("channel", "TIKTOK").containsEntry("kind", null);
        assertThat(rows.get(1)).containsEntry("kind", "PR").containsEntry("channel", null);
        assertThat(rows.get(2)).containsEntry("kind", null).containsEntry("channel", null);
        assertThat(post(account, "/v1/telemetry/events", batch(List.of(Map.of("name", "SOURCE_ANSWERED", "at", now, "channel", "my cousin")))))
                .hasStatus(400);
    }

    @Test
    void beforeSignInAStepIsADailyCountWithNoAccountAndNoTime() {
        // ADR-280 #3: open, and the server adds to a counter of (its own day, app version, name, outcome); nothing else is kept.
        String day = jdbc.sql("select (now() at time zone 'UTC')::date::text").query(String.class).single();
        int before = anonymous("SIGN_IN_FINISHED", "RATE_LIMITED", "9.9.1");

        assertThat(anonymousPost(Map.of("appVersion", "9.9.1", "events", List.of(
                Map.of("name", "WELCOME_VIEWED"),
                Map.of("name", "SIGN_IN_FINISHED", "outcome", "RATE_LIMITED", "account", "x", "at", "2020-01-01T00:00:00Z"))))).hasStatus(204);
        assertThat(anonymousPost(Map.of("appVersion", "9.9.1", "events", List.of(Map.of("name", "SIGN_IN_FINISHED", "outcome", "RATE_LIMITED")))))
                .hasStatus(204);

        assertThat(anonymous("SIGN_IN_FINISHED", "RATE_LIMITED", "9.9.1")).isEqualTo(before + 2);
        assertThat(jdbc.sql("select day::text from telemetry.anonymous_count where name = 'WELCOME_VIEWED' and app_version = '9.9.1'")
                .query(String.class).single()).isEqualTo(day);
        // A count is never a row of a person: its table has no column that could hold one.
        assertThat(jdbc.sql("""
                select column_name from information_schema.columns where table_schema = 'telemetry' and table_name = 'anonymous_count'
                order by ordinal_position""").query(String.class).list()).containsExactly("day", "app_version", "name", "outcome", "count");
    }

    @Test
    void beforeSignInAnUnknownNameAWrongVersionOrMoreThanThreeIsRefused() {
        assertThat(anonymousPost(Map.of("appVersion", "1.0.3", "events", List.of(Map.of("name", "APP_OPENED"))))).hasStatus(400);
        assertThat(anonymousPost(Map.of("appVersion", "iPhone15,2", "events", List.of(Map.of("name", "WELCOME_VIEWED"))))).hasStatus(400);
        assertThat(anonymousPost(Map.of("appVersion", "1.0.3", "events", List.of()))).hasStatus(400);
        assertThat(anonymousPost(Map.of("appVersion", "1.0.3", "events", List.of(Map.of("name", "WELCOME_VIEWED"), Map.of("name", "WELCOME_VIEWED"),
                Map.of("name", "WELCOME_VIEWED"), Map.of("name", "WELCOME_VIEWED"))))).hasStatus(400);
    }

    @Autowired
    TelemetryStore store;

    @Test
    void beforeSignInADayKeepsOnlySoManyVersionsApartAndCountsAnyFurtherOneAsOther() {
        // The route is open (ADR-280 #3): versions made up by a script cannot grow the table without bound. A day of its own.
        java.time.LocalDate day = java.time.LocalDate.parse("2031-01-01");
        for (int v = 0; v < 3; v++) {
            store.count(day, "1.0." + v, EventFields.AnonymousEventName.WELCOME_VIEWED, null, 3);
        }
        store.count(day, "1.0.9", EventFields.AnonymousEventName.WELCOME_VIEWED, null, 3);
        store.count(day, "1.0.8", EventFields.AnonymousEventName.WELCOME_VIEWED, null, 3);
        store.count(day, "1.0.1", EventFields.AnonymousEventName.WELCOME_VIEWED, null, 3);

        List<Map<String, Object>> rows = jdbc.sql("select app_version, count from telemetry.anonymous_count where day = :day order by app_version")
                .param("day", day).query().listOfRows();
        assertThat(rows).extracting(row -> row.get("app_version")).containsExactly("1.0.0", "1.0.1", "1.0.2", "other");
        assertThat(rows.get(1)).containsEntry("count", 2);
        assertThat(rows.get(3)).containsEntry("count", 2);
    }

    @Test
    void beforeSignInAnOutcomeBelongsOnlyToTheSignInsEnd() {
        int before = anonymous("SIGN_IN_STARTED", null, "9.9.2");

        assertThat(anonymousPost(Map.of("appVersion", "9.9.2", "events", List.of(Map.of("name", "SIGN_IN_STARTED", "outcome", "FAILED")))))
                .hasStatus(204);

        assertThat(anonymous("SIGN_IN_STARTED", null, "9.9.2")).isEqualTo(before + 1);
        assertThat(anonymous("SIGN_IN_STARTED", "FAILED", "9.9.2")).isZero();
    }

    @Test
    void withoutASessionNothingIsTaken() {
        MvcTestResult result = mvc.post().uri("/v1/telemetry/events").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(batch(List.of(Map.of("name", "APP_OPENED", "at", Instant.now().toString()))))).exchange();

        assertThat(result).hasStatus(401);
    }

    @Test
    void eachRowGoesAfterItsKeep() throws Exception {
        AccountId account = TestSessions.newAccount();
        Instant now = Instant.now();
        post(account, "/v1/telemetry/events", batch(List.of(Map.of("name", "APP_OPENED", "at", now.toString()))));
        post(account, "/v1/telemetry/errors", Map.of("appVersion", "1.0.2", "osVersion", "26.1", "errors", List.of(
                Map.of("at", now.toString(), "fatal", false, "name", "Error", "message", "x", "frames", List.of()))));
        post(account, "/v1/feedback", Map.of("appVersion", "1.0.2", "osVersion", "26.1", "deviceModel", "iPhone 16 Pro", "text", "Hello"));

        anonymousPost(Map.of("appVersion", "9.9.3", "events", List.of(Map.of("name", "WELCOME_VIEWED"))));

        cleanup.cleanUp(now.plus(89, ChronoUnit.DAYS));
        assertThat(anonymous("WELCOME_VIEWED", null, "9.9.3")).isEqualTo(1);
        assertThat(count("telemetry.product_event", account)).isEqualTo(1);
        assertThat(count("telemetry.client_error", account)).isEqualTo(1);

        cleanup.cleanUp(now.plus(91, ChronoUnit.DAYS));
        assertThat(count("telemetry.product_event", account)).isZero();
        assertThat(count("telemetry.client_error", account)).isZero();
        assertThat(anonymous("WELCOME_VIEWED", null, "9.9.3")).isZero();
        assertThat(count("telemetry.feedback", account)).isEqualTo(1);

        cleanup.cleanUp(now.plus(366, ChronoUnit.DAYS));
        assertThat(count("telemetry.feedback", account)).isZero();
    }

    private static Map<String, Object> batch(List<Map<String, Object>> events) {
        return Map.of("appVersion", "1.0.2", "osVersion", "26.1", "events", events);
    }

    private int count(String table, AccountId account) {
        return jdbc.sql("select count(*) from " + table + " where account_id = :account").param("account", account.value()).query(Integer.class).single();
    }

    /** The counters of this name, outcome and version (zero when there is none). */
    private int anonymous(String name, String outcome, String appVersion) {
        return jdbc.sql("""
                select coalesce(sum(count), 0)::int from telemetry.anonymous_count
                where name = :name and outcome is not distinct from cast(:outcome as text) and app_version = :appVersion""")
                .param("name", name).param("outcome", outcome).param("appVersion", appVersion).query(Integer.class).single();
    }

    private MvcTestResult anonymousPost(Map<String, ?> body) {
        return mvc.post().uri("/v1/auth/steps").contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(body)).exchange();
    }

    private MvcTestResult post(AccountId account, String uri, Map<String, ?> body) {
        return mvc.post().uri(uri).header("Authorization", TestSessions.bearer(context, account)).contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(body)).exchange();
    }
}
