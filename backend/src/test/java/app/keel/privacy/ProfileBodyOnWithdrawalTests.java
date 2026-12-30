package app.keel.privacy;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.consent.ConsentGate;
import app.keel.consent.ConsentKind;
import app.keel.consent.ConsentTextVersions;
import app.keel.persistence.PostgresTestConfiguration;
import app.keel.shared.AccountId;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Sex, height, birth year and activity go with the health data consent (ADR-130 Ek 1): in the withdrawal's own transaction from a
 * phone that can live without them, and when the account is first opened on one if it was withdrawn on 1.0.4 or before. 1.0.4 would
 * send the person back to the first question without them, so to that phone nothing changes, neither an answer nor a stored field.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestConfiguration.class)
class ProfileBodyOnWithdrawalTests {

    /** What the two apps send, word for word: apps/mobile/src/api/features.ts at the tag app/1.0.4-40, and since 1.1.0. */
    private static final String APP_1_0_4 = "locked-calls,moves-1-0-2,free-coach";
    private static final String APP_1_1_0 = "locked-calls,moves-1-0-2,moves-bodyweight";

    @Autowired
    MockMvcTester mvc;

    @Autowired
    ApplicationContext context;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    ConsentGate gate;

    @Autowired
    TransactionTemplate transactions;

    @Test
    void fromTheNewAppTheFourGoWithTheWithdrawalAndTheRestStays() throws Exception {
        AccountId account = accountWithActivity();
        AccountId bystander = accountWithActivity();
        Map<String, Object> before = row(account);

        assertThat(send(APP_1_1_0, account, "DELETE", "/v1/consents/HEALTH_DATA?confirmDataDeletion=true", null)).hasStatusOk();

        assertThat(bodyFields(account)).as("before any other request").isZero();
        Map<String, Object> after = row(account);
        for (Map<String, Object> each : List.of(before, after)) {
            List.of("sex", "height_cm", "birth_year", "activity_level").forEach(each::remove);
        }
        assertThat(after).as("goal, days, program choice, units, time zone, budget note, dates").isEqualTo(before);
        assertThat(bodyFields(bystander)).as("another account").isEqualTo(4);

        assertThat(send(APP_1_1_0, account, "GET", "/v1/profile", null)).hasStatus(404);
        assertThat(read(send(APP_1_1_0, account, "GET", "/v1/profile/basics", null))).containsEntry("goal", "LOSE_FAT");
        assertThat(export(account)).containsEntry("goal", "LOSE_FAT").doesNotContainKeys("sex", "heightCm", "birthYear", "activityLevel");
    }

    @Test
    void theProgramAndTheNextWeightsGoOnWithoutThem() throws Exception {
        AccountId account = accountWithActivity();
        Object days = read(send(APP_1_1_0, account, "GET", "/v1/program", null)).get("days");

        send(APP_1_1_0, account, "DELETE", "/v1/consents/HEALTH_DATA?confirmDataDeletion=true", null);

        assertThat(((List<?>) read(send(APP_1_1_0, account, "GET", "/v1/program", null)).get("days"))).hasSameSizeAs((List<?>) days);
        assertThat(send(APP_1_1_0, account, "POST", "/v1/workouts", Map.of("clientId", UUID.randomUUID(), "startedAt", Instant.now().toString())))
                .hasStatus2xxSuccessful();
        assertThat(send(APP_1_1_0, account, "POST", "/v1/program/generate", Map.of("trainingDays", List.of("TUESDAY", "FRIDAY")))).hasStatus2xxSuccessful();
        assertThat(bodyFields(account)).as("nothing puts a value back").isZero();
    }

    @Test
    void to104NothingChanges() throws Exception {
        AccountId account = accountWithActivity();
        String before = text(send(APP_1_0_4, account, "GET", "/v1/profile", null));

        MvcTestResult withdrawn = send(APP_1_0_4, account, "DELETE", "/v1/consents/HEALTH_DATA?confirmDataDeletion=true", null);

        assertThat(read(withdrawn)).containsEntry("status", "WITHDRAWN");
        // Its start-up read: 200 with the whole profile, byte for byte. A 404 here would throw the person out to onboarding.
        assertThat(text(send(APP_1_0_4, account, "GET", "/v1/profile", null))).isEqualTo(before);
        // Nor does the deletion's second pass take them: it runs outside a request, for whatever phone the account has.
        context.getBean(ConsentWithdrawalSweep.class).sweep(Instant.now().plus(Duration.ofDays(1)));
        assertThat(text(send(APP_1_0_4, account, "GET", "/v1/profile", null))).isEqualTo(before);
        // And an edit in its settings, the whole profile sent again, is stored as before.
        assertThat(send(APP_1_0_4, account, "PUT", "/v1/profile", JSON.readValue(before, Map.class))).hasStatusOk();
        assertThat(bodyFields(account)).isEqualTo(4);
    }

    @Test
    void aPhoneThatSaysNothingIsServedAs104Is() throws Exception {
        AccountId account = accountWithActivity();

        assertThat(send(null, account, "DELETE", "/v1/consents/HEALTH_DATA?confirmDataDeletion=true", null)).hasStatusOk();

        assertThat(send(null, account, "GET", "/v1/profile", null)).hasStatusOk();
        assertThat(bodyFields(account)).isEqualTo(4);
    }

    @Test
    void withdrawnOn104TheyGoWhenTheNewAppIsFirstOpened() throws Exception {
        AccountId account = accountWithActivity();
        send(APP_1_0_4, account, "DELETE", "/v1/consents/HEALTH_DATA?confirmDataDeletion=true", null);

        // The first thing the new app asks at every start, and it knows the answer.
        assertThat(send(APP_1_1_0, account, "GET", "/v1/profile", null)).hasStatus(404).bodyJson().extractingPath("$.code").isEqualTo("NOT_FOUND");

        assertThat(bodyFields(account)).isZero();
        assertThat(send(APP_1_1_0, account, "GET", "/v1/profile/basics", null)).hasStatusOk();
    }

    @Test
    void givenAgainOn104BeforeTheNewAppIsOpenedTheyStay() throws Exception {
        AccountId account = accountWithActivity();
        send(APP_1_0_4, account, "DELETE", "/v1/consents/HEALTH_DATA?confirmDataDeletion=true", null);
        grant(APP_1_0_4, account);

        assertThat(send(APP_1_1_0, account, "GET", "/v1/profile", null)).hasStatusOk();

        assertThat(bodyFields(account)).isEqualTo(4);
    }

    @Test
    void givenAgainAndAnsweredAgainTheyStay() throws Exception {
        AccountId account = accountWithActivity();
        Map<String, Object> answers = read(send(APP_1_1_0, account, "GET", "/v1/profile", null));
        send(APP_1_1_0, account, "DELETE", "/v1/consents/HEALTH_DATA?confirmDataDeletion=true", null);
        grant(APP_1_1_0, account);
        assertThat(send(APP_1_1_0, account, "PUT", "/v1/profile", answers)).hasStatusOk();

        context.getBean(ConsentWithdrawalSweep.class).sweep(Instant.now().plus(Duration.ofDays(1)));

        assertThat(read(send(APP_1_1_0, account, "GET", "/v1/profile", null))).isEqualTo(answers);
    }

    @Test
    void aConsentToAnOlderTextIsNotAWithdrawal() throws Exception {
        // A revised text closes the gate until the person agrees again; nobody took anything back.
        AccountId account = accountWithActivity();
        jdbc.sql("update consent.consent_event set text_version = '1-draft' where account_id = :a and kind = 'HEALTH_DATA'")
                .param("a", account.value()).update();
        assertThat(gate.granted(account, ConsentKind.HEALTH_DATA)).isFalse();

        assertThat(send(APP_1_1_0, account, "GET", "/v1/profile", null)).hasStatusOk();

        assertThat(bodyFields(account)).isEqualTo(4);
    }

    @Test
    void anotherConsentWithdrawnTakesNothing() throws Exception {
        AccountId account = accountWithActivity();
        send(APP_1_1_0, account, "PUT", "/v1/consents/APPLE_HEALTH", Map.of("textVersion", ConsentTextVersions.APPLE_HEALTH));

        assertThat(send(APP_1_1_0, account, "DELETE", "/v1/consents/APPLE_HEALTH", null)).hasStatusOk();

        assertThat(send(APP_1_1_0, account, "GET", "/v1/profile", null)).hasStatusOk();
        assertThat(bodyFields(account)).isEqualTo(4);
    }

    @Test
    void answersBeingSavedUnderANewConsentAreNotTakenByAReadUnderWay() throws Exception {
        // The consent given again and the answers saved, not yet committed, while another request of the new app reads the profile:
        // the read waits for the save and then asks about the consent, so it finds it given.
        AccountId account = accountWithActivity();
        send(APP_1_0_4, account, "DELETE", "/v1/consents/HEALTH_DATA?confirmDataDeletion=true", null);
        CompletableFuture<MvcTestResult> reading = transactions.execute(status -> {
            jdbc.sql("update profile.profile set height_cm = 181 where account_id = :a").param("a", account.value()).update();
            CompletableFuture<MvcTestResult> read = CompletableFuture.supplyAsync(() -> send(APP_1_1_0, account, "GET", "/v1/profile", null));
            assertThat(read).as("waits for the save").failsWithin(Duration.ofMillis(500));
            jdbc.sql("""
                    insert into consent.consent_event (id, account_id, kind, action, text_version, occurred_at)
                    values (gen_random_uuid(), :a, 'HEALTH_DATA', 'GRANTED', :version, now())""")
                    .param("a", account.value()).param("version", ConsentTextVersions.HEALTH_DATA).update();
            return read;
        });

        assertThat(reading.get(10, TimeUnit.SECONDS)).hasStatusOk();
        assertThat(bodyFields(account)).isEqualTo(4);
    }

    /** The fixture's account, with the activity it leaves out. */
    private AccountId accountWithActivity() throws Exception {
        AccountId account = fixture().withDataEverywhere();
        jdbc.sql("update profile.profile set activity_level = 'ACTIVE' where account_id = :a").param("a", account.value()).update();
        assertThat(bodyFields(account)).isEqualTo(4);
        return account;
    }

    private void grant(String app, AccountId account) {
        assertThat(send(app, account, "PUT", "/v1/consents/HEALTH_DATA", Map.of("textVersion", ConsentTextVersions.HEALTH_DATA))).hasStatusOk();
    }

    private MvcTestResult send(String app, AccountId account, String method, String uri, Object body) {
        var request = switch (method) {
            case "GET" -> mvc.get();
            case "PUT" -> mvc.put();
            case "DELETE" -> mvc.delete();
            default -> mvc.post();
        };
        request = request.uri(uri).header("Authorization", fixture().bearer(account));
        if (app != null) {
            request = request.header("X-Keel-Features", app);
        }
        return body == null ? request.exchange() : request.contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(body)).exchange();
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> read(MvcTestResult result) throws Exception {
        assertThat(result).hasStatus2xxSuccessful();
        return JSON.readValue(text(result), Map.class);
    }

    private static String text(MvcTestResult result) throws Exception {
        return result.getResponse().getContentAsString();
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> export(AccountId account) throws Exception {
        Map<String, Object> sections = (Map<String, Object>) read(send(APP_1_1_0, account, "GET", "/v1/account/export", null)).get("sections");
        return (Map<String, Object>) sections.get("profile");
    }

    private int bodyFields(AccountId account) {
        return jdbc.sql("select num_nonnulls(sex, height_cm, birth_year, activity_level) from profile.profile where account_id = :a")
                .param("a", account.value()).query(Integer.class).single();
    }

    /** Everything the row holds, as text: an array column has no equals of its own. */
    @SuppressWarnings("unchecked")
    private Map<String, Object> row(AccountId account) {
        return new HashMap<>(JSON.readValue(jdbc.sql("select to_jsonb(p)::text from profile.profile p where account_id = :a")
                .param("a", account.value()).query(String.class).single(), Map.class));
    }

    private static final tools.jackson.databind.json.JsonMapper JSON = AccountFixture.JSON;

    private AccountFixture fixture() {
        return new AccountFixture(mvc, context, jdbc);
    }
}
