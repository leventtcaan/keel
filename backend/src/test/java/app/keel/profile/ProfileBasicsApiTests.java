package app.keel.profile;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.keel.consent.ConsentTextVersions;
import app.keel.identity.TestSessions;
import app.keel.persistence.PostgresTestConfiguration;
import app.keel.shared.AccountId;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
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
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.json.JsonMapper;

/**
 * An account that gave no health data consent (K-1588, ADR-287 Ek 1, contract /v1/profile/basics): it trains and logs on its own
 * calendar, the engine has no profile to go by, and an app that does not know this reads the same NOT_FOUND as before onboarding.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestConfiguration.class)
class ProfileBasicsApiTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    /** Fourteen hours ahead of UTC or eleven behind: whichever is on another day than UTC now, so a day read in UTC fails at any hour. */
    private static final String ZONE = LocalTime.now(ZoneOffset.UTC).isAfter(LocalTime.of(10, 30)) ? "Pacific/Kiritimati" : "Pacific/Pago_Pago";

    @Autowired
    MockMvcTester mvc;

    @Autowired
    ApplicationContext context;

    @Autowired
    Profiles profiles;

    @Autowired
    JdbcClient jdbc;

    private static Map<String, Object> basics() {
        return new HashMap<>(Map.of("goal", "BUILD_MUSCLE", "experience", "NEW", "programChoice", "BUILD_ONE_FOR_ME", "units", "IMPERIAL",
                "schedule", Map.of("trainingDays", List.of("MONDAY", "THURSDAY"), "checkInDay", "MONDAY", "timeZone", ZONE)));
    }

    private static Map<String, Object> whole() {
        Map<String, Object> profile = basics();
        profile.putAll(Map.of("sex", "FEMALE", "heightCm", 168, "birthYear", 1994, "activityLevel", "ACTIVE", "food", Map.of("budgetNote", "student")));
        return profile;
    }

    @Test
    void theBasicsAreKeptAndReadBack() throws Exception {
        AccountId account = TestSessions.newAccount();
        assertThat(send(account, "GET", "/v1/profile/basics", null)).hasStatus(404);

        assertThat(read(send(account, "PUT", "/v1/profile/basics", basics()))).isEqualTo(basics());

        assertThat(read(send(account, "GET", "/v1/profile/basics", null))).isEqualTo(basics());
        assertThat(export(account)).containsEntry("goal", "BUILD_MUSCLE").containsKey("onboardedAt").doesNotContainKeys("sex", "heightCm", "birthYear");
    }

    @Test
    void anAppOutTodayNeverReadsAProfileWithAFieldMissing() throws Exception {
        // 1.0.3 and 1.0.4 read these fields without a check. They get what they know, "no profile yet", and their own onboarding fills it.
        AccountId account = TestSessions.newAccount();
        send(account, "PUT", "/v1/profile/basics", basics());

        assertThat(send(account, "GET", "/v1/profile", null)).hasStatus(404).bodyJson().extractingPath("$.code").isEqualTo("NOT_FOUND");
        assertThat(send(account, "PUT", "/v1/profile", basics())).as("still whole or nothing").hasStatus(400);
        assertThat(read(send(account, "PUT", "/v1/profile", whole()))).isEqualTo(whole());
        assertThat(read(send(account, "GET", "/v1/profile", null))).isEqualTo(whole());
    }

    @Test
    void healthAnswersSentWithTheBasicsAreNotKept() throws Exception {
        AccountId account = TestSessions.newAccount();

        assertThat(read(send(account, "PUT", "/v1/profile/basics", whole()))).isEqualTo(basics());

        assertThat(jdbc.sql("select num_nonnulls(sex, height_cm, birth_year, activity_level, budget_note) from profile.profile where account_id = :a")
                .param("a", account.value()).query(Integer.class).single()).isZero();
        assertThat(send(account, "GET", "/v1/profile", null)).hasStatus(404);
    }

    @Test
    void theEngineHasNoProfileToGoBy() {
        AccountId withBasics = TestSessions.newAccount();
        send(withBasics, "PUT", "/v1/profile/basics", basics());
        AccountId withNothing = TestSessions.newAccount();
        // With the consent, so that it is the missing profile that answers and not the consent gate before it.
        for (AccountId account : List.of(withBasics, withNothing)) {
            assertThat(send(account, "PUT", "/v1/consents/HEALTH_DATA", Map.of("textVersion", ConsentTextVersions.HEALTH_DATA))).hasStatusOk();
            assertThat(send(account, "POST", "/v1/weigh-ins", Map.of("clientId", UUID.randomUUID(), "measuredAt", Instant.now().toString(), "kg", 70,
                    "source", "MANUAL"))).hasStatus(201);
        }

        assertThat(profiles.of(withBasics)).isEmpty();
        for (String path : List.of("/v1/check-ins/current", "/v1/decisions/current", "/v1/projection", "/v1/targets", "/v1/targets/starting",
                "/v1/state", "/v1/prompts", "/v1/first-weeks", "/v1/consistency")) {
            MvcTestResult answer = send(withBasics, "GET", path, null);
            assertThat(answer.getResponse().getStatus()).as(path).isLessThan(500)
                    .isEqualTo(send(withNothing, "GET", path, null).getResponse().getStatus());
        }
        assertThat(send(withBasics, "GET", "/v1/targets/starting", null).getResponse().getStatus()).as("no starting calories").isNotEqualTo(200);
        assertThat(send(withBasics, "PUT", "/v1/profile/plan-seen", null)).as("no plan was made").hasStatus(404);
    }

    @Test
    void theProgramAndTheLogWorkOnTheUsersOwnDay() throws Exception {
        AccountId account = TestSessions.newAccount();
        send(account, "PUT", "/v1/profile/basics", basics());

        Map<String, Object> program = read(send(account, "POST", "/v1/program/generate", Map.of("trainingDays", List.of("TUESDAY", "FRIDAY"))));

        LocalDate there = LocalDate.now(ZoneId.of(ZONE));
        assertThat(program.get("today")).isEqualTo(there.toString()).isNotEqualTo(LocalDate.now(ZoneOffset.UTC).toString());
        assertThat(program.get("weekOf")).isEqualTo(there.with(java.time.temporal.TemporalAdjusters.previousOrSame(java.time.DayOfWeek.MONDAY)).toString());
        assertThat(profiles.timeZone(account)).contains(ZoneId.of(ZONE));
        assertThat(profiles.timeZone(TestSessions.newAccount())).isEmpty();
        // The program is where the days are made: the basics follow it, as a whole profile does.
        assertThat(((Map<?, ?>) read(send(account, "GET", "/v1/profile/basics", null)).get("schedule")).get("trainingDays"))
                .isEqualTo(List.of("TUESDAY", "FRIDAY"));
        assertThat(send(account, "POST", "/v1/workouts", Map.of("clientId", UUID.randomUUID(), "startedAt", Instant.now().toString()))).hasStatus(201);
    }

    @Test
    void theHealthAnswersGivenLaterMakeItAWholeProfileFromThatDay() {
        AccountId account = TestSessions.newAccount();
        send(account, "PUT", "/v1/profile/basics", basics());
        jdbc.sql("update profile.profile set onboarded_at = onboarded_at - interval '720 hours' where account_id = :a").param("a", account.value()).update();
        Instant before = Instant.now().truncatedTo(ChronoUnit.MILLIS);

        assertThat(send(account, "PUT", "/v1/profile", whole())).hasStatusOk();

        assertThat(profiles.of(account).orElseThrow().heightCm()).isEqualTo(168);
        assertThat(profiles.onboardedAt(account).orElseThrow()).as("the first week starts with the plan").isAfterOrEqualTo(before);
    }

    @Test
    void theBasicsSavedOverAWholeProfileLeaveTheRestAsItIs() throws Exception {
        AccountId account = TestSessions.newAccount();
        send(account, "PUT", "/v1/profile", whole());
        Map<String, Object> metric = basics();
        metric.put("units", "METRIC");

        assertThat(send(account, "PUT", "/v1/profile/basics", metric)).hasStatusOk();

        Map<String, Object> expected = whole();
        expected.put("units", "METRIC");
        assertThat(read(send(account, "GET", "/v1/profile", null))).isEqualTo(expected);
    }

    @Test
    void theBasicsHaveTheProfilesLimits() {
        AccountId account = TestSessions.newAccount();
        for (String field : List.of("goal", "programChoice", "units", "schedule")) {
            Map<String, Object> missing = basics();
            missing.remove(field);
            assertThat(send(account, "PUT", "/v1/profile/basics", missing)).as(field).hasStatus(400);
        }
        Map<String, Object> nowhere = basics();
        nowhere.put("schedule", Map.of("trainingDays", List.of("MONDAY"), "checkInDay", "MONDAY", "timeZone", "Mars/Olympus"));
        assertThat(send(account, "PUT", "/v1/profile/basics", nowhere)).hasStatus(400);
        assertThat(send(account, "GET", "/v1/profile/basics", null)).hasStatus(404);
    }

    @Test
    void theDatabaseHoldsAllThreeOrNone() {
        AccountId account = TestSessions.newAccount();
        send(account, "PUT", "/v1/profile", whole());

        assertThatThrownBy(() -> jdbc.sql("update profile.profile set birth_year = null where account_id = :a").param("a", account.value()).update())
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    private Map<?, ?> exportSections(AccountId account) throws Exception {
        return (Map<?, ?>) read(send(account, "GET", "/v1/account/export", null)).get("sections");
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> export(AccountId account) throws Exception {
        return (Map<String, Object>) exportSections(account).get("profile");
    }

    private MvcTestResult send(AccountId account, String method, String path, Object body) {
        var request = mvc.method(org.springframework.http.HttpMethod.valueOf(method)).uri(path).header("Authorization", TestSessions.bearer(context, account));
        return body == null ? request.exchange() : request.contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(body)).exchange();
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> read(MvcTestResult result) throws Exception {
        assertThat(result).hasStatusOk();
        return JSON.readValue(result.getResponse().getContentAsString(), Map.class);
    }
}
