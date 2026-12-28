package app.keel.decision;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.consent.ConsentTextVersions;
import app.keel.identity.TestSessions;
import app.keel.persistence.PostgresTestConfiguration;
import app.keel.shared.AccountId;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.function.Consumer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.json.JsonMapper;

/**
 * The plan before the account (K-1582, ADR-287, contract POST /v1/auth/plan-preview): open, the same first workout and numbers the same
 * answers give once there is an account, nothing stored, nothing of what was sent in the log or an error, and no health data read
 * without the consent it names.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestConfiguration.class)
@ExtendWith(OutputCaptureExtension.class)
class PlanPreviewApiTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String ROUTE = "/v1/auth/plan-preview";
    /** Values no log line has by chance. */
    private static final String KG = "83.47";
    private static final int HEIGHT_CM = 187;
    private static final int BIRTH_YEAR = 1973;

    @Autowired
    MockMvcTester mvc;

    @Autowired
    ApplicationContext context;

    @Autowired
    JdbcClient jdbc;

    @Test
    void theSameAnswersGiveTheSamePlanOnceThereIsAnAccount() throws Exception {
        record Person(String sex, String activity, List<String> days, String equipment) {
        }
        for (Person person : List.of(new Person("MALE", null, List.of("MONDAY", "WEDNESDAY", "FRIDAY"), null),
                new Person("FEMALE", "ACTIVE", List.of("TUESDAY", "THURSDAY"), null),
                new Person("MALE", "INACTIVE", List.of("MONDAY", "TUESDAY", "THURSDAY", "FRIDAY", "SATURDAY"), null),
                new Person("FEMALE", "ACTIVE", List.of("MONDAY", "TUESDAY", "THURSDAY", "FRIDAY"), "DUMBBELLS"))) {
            Map<String, Object> request = request(health -> {
                health.put("sex", person.sex());
                if (person.activity() != null) {
                    health.put("activityLevel", person.activity());
                }
            });
            Map<String, Object> asked = new HashMap<>(Map.of("trainingDays", person.days()));
            if (person.equipment() != null) {
                asked.put("equipment", person.equipment());
            }
            request.putAll(asked);

            Map<String, Object> preview = map(post(request));

            AccountId account = TestSessions.newAccount();
            send(account, "PUT", "/v1/consents/HEALTH_DATA", Map.of("textVersion", ConsentTextVersions.HEALTH_DATA));
            Map<String, Object> profile = new HashMap<>(Map.of("goal", "LOSE_FAT", "sex", person.sex(), "heightCm", HEIGHT_CM, "birthYear", BIRTH_YEAR,
                    "programChoice", "BUILD_ONE_FOR_ME", "units", "METRIC",
                    "schedule", Map.of("trainingDays", person.days(), "checkInDay", "MONDAY", "timeZone", "UTC")));
            if (person.activity() != null) {
                profile.put("activityLevel", person.activity());
            }
            assertThat(send(account, "PUT", "/v1/profile", profile)).hasStatusOk();
            assertThat(send(account, "POST", "/v1/weigh-ins", Map.of("clientId", UUID.randomUUID(), "measuredAt", Instant.now().toString(), "kg",
                    Double.valueOf(KG), "source", "MANUAL"))).hasStatus(201);
            Map<String, Object> program = map(send(account, "POST", "/v1/program/generate", asked));

            assertThat(preview.get("startingTarget")).as("%s", person).isEqualTo(map(send(account, "GET", "/v1/targets/starting", null)));
            Map<?, ?> first = (Map<?, ?>) preview.get("firstWorkout");
            DayOfWeek weekday = LocalDate.parse((String) first.get("date")).getDayOfWeek();
            Map<?, ?> day = ((List<?>) program.get("days")).stream().map(d -> (Map<?, ?>) d).filter(d -> weekday.name().equals(d.get("weekday")))
                    .findFirst().orElseThrow();
            assertThat(first.get("nameKey")).isEqualTo(day.get("nameKey"));
            assertThat(first.get("exercises")).isEqualTo(((List<?>) day.get("exercises")).stream().map(m -> (Map<?, ?>) m).map(m -> Map.of(
                    "exerciseId", m.get("exerciseId"), "sets", m.get("sets"), "reps", m.get("reps"), "targetRir", m.get("targetRir"))).toList());
        }
    }

    @Test
    void nothingIsStored() {
        Map<String, Long> before = rows();

        assertThat(post(request(health -> { }))).hasStatusOk();
        assertThat(post(request(health -> health.put("weightKg", -1)))).hasStatus(400);

        assertThat(rows()).isEqualTo(before);
    }

    @Test
    void whatWasSentIsInNoLogLineAndNoError(CapturedOutput log) throws Exception {
        List<MvcTestResult> refused = List.of(
                post(request(health -> health.put("consentTextVersion", "1"))),
                post(request(health -> health.put("weightKg", 583.47))),
                post(request(health -> health.put("sex", KG))),
                raw("{\"health\":{\"weightKg\":" + KG + ",\"heightCm\":" + HEIGHT_CM + ",\"birthYear\":" + BIRTH_YEAR + ","));
        assertThat(post(request(health -> {
            health.put("sex", "FEMALE");
            health.put("activityLevel", "INACTIVE");
        }))).hasStatusOk();

        assertThat(refused).extracting(result -> result.getResponse().getStatus()).containsExactly(403, 400, 400, 400);
        for (MvcTestResult result : refused) {
            assertThat(result.getResponse().getContentAsString()).doesNotContain("83.47", "187", "1973");
        }
        assertThat(log.getAll()).contains(ROUTE).doesNotContain("83.47", "heightCm", "=187", " 187", "1973", "weightKg", "FEMALE", "INACTIVE");
    }

    @Test
    void healthDataWithoutAConsentThatStandsIsRefusedAndNothingIsWorkedOut() throws Exception {
        for (String version : new String[] {null, "", "1", "9999"}) {
            MvcTestResult result = post(request(health -> health.put("consentTextVersion", version)));

            assertThat(result).as("version %s", version).hasStatus(403);
            assertThat(map(result)).containsEntry("code", "CONSENT_REQUIRED").containsOnlyKeys("code", "message");
        }
    }

    @Test
    void withoutTheHealthAnswersThereIsOnlyTheWorkoutAndWithoutDaysOnlyTheNumbers() throws Exception {
        assertThat(map(post(Map.of("timeZone", "Europe/Istanbul", "trainingDays", List.of("MONDAY"))))).containsOnlyKeys("firstWorkout");
        Map<String, Object> noProgram = request(health -> { });
        noProgram.remove("trainingDays");
        assertThat(map(post(noProgram))).containsOnlyKeys("startingTarget");
        assertThat(post(Map.of("timeZone", "UTC"))).hasStatus(400);
    }

    @Test
    void answersOutsideTheBoundsAreRefused() {
        List<Consumer<Map<String, Object>>> wrong = List.of(health -> health.put("heightCm", 99), health -> health.put("heightCm", 251),
                health -> health.remove("heightCm"), health -> health.put("weightKg", 0), health -> health.put("weightKg", 500.01),
                health -> health.put("weightKg", 80.123), health -> health.remove("weightKg"), health -> health.remove("sex"),
                health -> health.put("birthYear", LocalDate.now().getYear() - 17), health -> health.put("birthYear", 1899),
                health -> health.remove("birthYear"));
        for (int i = 0; i < wrong.size(); i++) {
            assertThat(post(request(wrong.get(i)))).as("case %d", i).hasStatus(400);
        }
        for (Object days : new Object[] {List.of(), List.of("MONDAY", "MONDAY"), List.of("SOMEDAY")}) {
            assertThat(post(Map.of("timeZone", "UTC", "trainingDays", days))).as("days %s", days).hasStatus(400);
        }
        assertThat(post(Map.of("timeZone", "Mars/Olympus", "trainingDays", List.of("MONDAY")))).hasStatus(400);
        assertThat(post(Map.of("trainingDays", List.of("MONDAY")))).hasStatus(400);
    }

    @Test
    void itIsOpenEvenWithAStaleSessionAndOnlyForPost() {
        assertThat(mvc.post().uri(ROUTE).header("Authorization", "Bearer not-a-token").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(request(health -> { }))).exchange()).hasStatusOk();
        assertThat(mvc.get().uri(ROUTE).exchange()).hasStatus(405);
    }

    private static Map<String, Object> request(Consumer<Map<String, Object>> change) {
        Map<String, Object> health = new HashMap<>(Map.of("consentTextVersion", ConsentTextVersions.HEALTH_DATA, "sex", "MALE", "birthYear", BIRTH_YEAR,
                "heightCm", HEIGHT_CM, "weightKg", Double.valueOf(KG)));
        change.accept(health);
        return new HashMap<>(Map.of("timeZone", "UTC", "trainingDays", List.of("MONDAY", "THURSDAY"), "health", health));
    }

    /** Every table's row count, whatever its schema. */
    private Map<String, Long> rows() {
        Map<String, Long> rows = new TreeMap<>();
        List<String> tables = new ArrayList<>(jdbc.sql("""
                select quote_ident(table_schema) || '.' || quote_ident(table_name) from information_schema.tables
                where table_type = 'BASE TABLE' and table_schema not in ('pg_catalog', 'information_schema')""").query(String.class).list());
        assertThat(tables).hasSizeGreaterThan(20);
        tables.forEach(table -> rows.put(table, jdbc.sql("select count(*) from " + table).query(Long.class).single()));
        return rows;
    }

    private MvcTestResult post(Map<String, Object> body) {
        return raw(JSON.writeValueAsString(body));
    }

    private MvcTestResult raw(String body) {
        return mvc.post().uri(ROUTE).contentType(MediaType.APPLICATION_JSON).content(body).exchange();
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

    @SuppressWarnings("unchecked")
    private static Map<String, Object> map(MvcTestResult result) throws Exception {
        return JSON.readValue(result.getResponse().getContentAsString(), Map.class);
    }
}
