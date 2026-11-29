package app.keel.decision;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.consent.ConsentTextVersions;
import app.keel.engine.Action;
import app.keel.engine.Confidence;
import app.keel.engine.CopyKey;
import app.keel.engine.Decision;
import app.keel.engine.ParameterKey;
import app.keel.engine.ParameterSet;
import app.keel.engine.Phase;
import app.keel.engine.Reason;
import app.keel.engine.RuleId;
import app.keel.engine.Sex;
import app.keel.engine.Snapshot;
import app.keel.engine.Source;
import app.keel.engine.SourceTag;
import app.keel.engine.WeightSeries;
import app.keel.identity.TestSessions;
import app.keel.persistence.PostgresTestConfiguration;
import app.keel.profile.TestOnboarding;
import app.keel.shared.AccountId;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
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
 * The goal changed in Settings turns the plan now (K-1293, ADR-101): POST /v1/plan/direction/preview says what would change and
 * writes nothing; PUT /v1/plan/direction writes the goal and the plan in one go, by the engine's own change of direction
 * (PlanChange: from today, at the maintenance estimate, watched). Calls made for the old direction are past.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestConfiguration.class)
class GoalDirectionApiTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final LocalDate TODAY = LocalDate.now(ZoneOffset.UTC);
    private static final LocalDate PLAN_START = TODAY.minusDays(42);

    @Autowired
    MockMvcTester mvc;

    @Autowired
    ApplicationContext context;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    CallStore store;

    @Autowired
    ParameterSet parameters;

    @Test
    @SuppressWarnings("unchecked")
    void thePreviewSaysWhatTheNewDirectionChangesAndWritesNothing() throws Exception {
        AccountId account = onAPlan(Phase.BULK, 3000);

        MvcTestResult preview = send(account, "POST", "/v1/plan/direction/preview", Map.of("goal", "LOSE_FAT"));

        assertThat(preview).hasStatusOk();
        Map<String, Object> body = map(preview);
        assertThat(body).containsEntry("goal", "LOSE_FAT").containsEntry("planned", true).containsEntry("inForce", "BULK").containsEntry("callPassed", false)
                .containsEntry("watchDays", parameters.forSex(Sex.MALE).wholeNumber(ParameterKey.MAINTENANCE_OBSERVATION_DAYS));
        assertThat(body.get("phase")).isEqualTo(Map.of("before", "BULK", "after", "CUT"));
        Map<String, Object> kcal = (Map<String, Object>) body.get("targetKcal");
        assertThat(kcal).containsEntry("before", 3000);
        assertThat((Integer) kcal.get("after")).as("the maintenance estimate, not the bulk's target").isNotEqualTo(3000);
        // Protein and fat follow the bodyweight (MacroTargets): only the carbohydrates take the calories' change; unchanged is left out.
        assertThat(body).containsKey("carbsG").doesNotContainKeys("proteinG", "fatG");
        assertThat(body).as("the program's default cardio for a cut").containsKey("cardio");
        assertThat(store.plan(account).orElseThrow().phase()).as("nothing written").isEqualTo(Phase.BULK);
        assertThat(goal(account)).isEqualTo("BUILD_MUSCLE");
    }

    @Test
    @SuppressWarnings("unchecked")
    void confirmedTheGoalAndThePlanTurnTogetherAsThePreviewSaid() throws Exception {
        AccountId account = onAPlan(Phase.BULK, 3000);
        Map<String, Object> preview = map(send(account, "POST", "/v1/plan/direction/preview", Map.of("goal", "LOSE_FAT")));

        MvcTestResult applied = send(account, "PUT", "/v1/plan/direction", Map.of("goal", "LOSE_FAT"));

        assertThat(applied).hasStatusOk();
        Integer after = (Integer) ((Map<String, Object>) preview.get("targetKcal")).get("after");
        assertThat(store.plan(account)).contains(new CallStore.Plan(Phase.CUT, TODAY, TODAY, after, true, null));
        assertThat(goal(account)).isEqualTo("LOSE_FAT");
        assertThat(map(send(account, "GET", "/v1/targets"))).as("the food budget and Today read the plan as it is now").containsEntry("targetKcal", after);
        assertThat(map(applied)).as("after it, the same goal changes nothing more").doesNotContainKeys("phase", "targetKcal")
                .containsEntry("inForce", "CUT");
    }

    @Test
    void aGoalWhosePhaseIsThePlansLeavesThePlanAsItIs() throws Exception {
        // Without a fat estimate "Decide for me" starts a cut (G4 K-4): on a cut, nothing turns, the ladder is not reset.
        AccountId account = onAPlan(Phase.CUT, 2100);
        CallStore.Plan before = store.plan(account).orElseThrow();

        assertThat(map(send(account, "POST", "/v1/plan/direction/preview", Map.of("goal", "DECIDE_FOR_ME")))).doesNotContainKeys("phase", "targetKcal", "watchDays");
        assertThat(send(account, "PUT", "/v1/plan/direction", Map.of("goal", "DECIDE_FOR_ME"))).hasStatusOk();

        assertThat(store.plan(account)).contains(before);
        assertThat(goal(account)).isEqualTo("DECIDE_FOR_ME");
    }

    @Test
    void withoutAPlanOnlyTheGoalIsWritten() throws Exception {
        AccountId account = ready("BUILD_MUSCLE");

        assertThat(map(send(account, "POST", "/v1/plan/direction/preview", Map.of("goal", "LOSE_FAT")))).containsEntry("planned", false).doesNotContainKey("phase");
        assertThat(send(account, "PUT", "/v1/plan/direction", Map.of("goal", "LOSE_FAT"))).hasStatusOk();

        assertThat(store.plan(account)).isEmpty();
        assertThat(goal(account)).isEqualTo("LOSE_FAT");
    }

    @Test
    void aCallMadeForTheOldDirectionIsPastOnceItTurns() throws Exception {
        AccountId account = onAPlan(Phase.BULK, 3000);
        UUID call = pending(account, Phase.BULK, 3000, new Action.AdjustCalories(200));

        assertThat(map(send(account, "POST", "/v1/plan/direction/preview", Map.of("goal", "LOSE_FAT")))).containsEntry("callPassed", true);
        send(account, "PUT", "/v1/plan/direction", Map.of("goal", "LOSE_FAT"));
        // The plan's target is set back to the judged one, so only the phase tells the call is past.
        jdbc.sql("update decision.plan set target_kcal = 3000 where account_id = :a").param("a", account.value()).update();

        assertThat(send(account, "POST", "/v1/decisions/" + call + "/apply").getResponse().getStatus()).isEqualTo(409);
        assertThat(store.plan(account).orElseThrow().phase()).isEqualTo(Phase.CUT);
    }

    @Test
    void anAppliedCallIsNotTakenBackOverTheNewDirection() throws Exception {
        AccountId account = onAPlan(Phase.BULK, 3000);
        UUID call = pending(account, Phase.BULK, 3000, new Action.AdjustCalories(200));
        assertThat(send(account, "POST", "/v1/decisions/" + call + "/apply")).hasStatusOk();
        send(account, "PUT", "/v1/plan/direction", Map.of("goal", "LOSE_FAT"));

        assertThat(send(account, "POST", "/v1/decisions/" + call + "/undo").getResponse().getStatus()).isEqualTo(409);
        assertThat(send(account, "POST", "/v1/decisions/" + call + "/decline").getResponse().getStatus()).isEqualTo(409);
        assertThat(store.plan(account).orElseThrow().phase()).as("undone, the bulk would be back").isEqualTo(Phase.CUT);
    }

    @Test
    @SuppressWarnings("unchecked")
    void thePreviewSaysWhenTodaysDataWouldTurnTheNewDirectionBack() throws Exception {
        AccountId account = onAPlan(Phase.CUT, 2100);
        // A waist this wide on 180 cm puts the estimate over where building starts (PhaseGate: fat first).
        assertThat(send(account, "POST", "/v1/waist-measurements", Map.of("clientId", UUID.randomUUID(), "measuredOn", TODAY.toString(), "cm", 115))
                .getResponse().getStatus()).isLessThan(300);

        Map<String, Object> preview = map(send(account, "POST", "/v1/plan/direction/preview", Map.of("goal", "BUILD_MUSCLE")));

        assertThat(preview.get("phase")).isEqualTo(Map.of("before", "CUT", "after", "BULK"));
        assertThat((Map<String, Object>) preview.get("turnsBack")).containsEntry("to", "CUT").containsKey("rule");
    }

    @Test
    void anUnknownGoalIsAValidationFailure() {
        AccountId account = onAPlan(Phase.CUT, 2100);

        assertThat(send(account, "POST", "/v1/plan/direction/preview", Map.of("goal", "SHRED")).getResponse().getStatus()).isEqualTo(400);
        assertThat(send(account, "PUT", "/v1/plan/direction", Map.of()).getResponse().getStatus()).isEqualTo(400);
    }

    private AccountId onAPlan(Phase phase, int targetKcal) {
        AccountId account = ready(phase == Phase.BULK ? "BUILD_MUSCLE" : "LOSE_FAT");
        jdbc.sql("""
                insert into decision.plan (account_id, phase, phase_start, plan_start, target_kcal, observing_maintenance)
                values (:a, :phase, :start, :start, :target, false)""").param("a", account.value()).param("phase", phase.name())
                .param("start", PLAN_START).param("target", targetKcal).update();
        return account;
    }

    private AccountId ready(String goal) {
        AccountId account = TestSessions.newAccount();
        send(account, "PUT", "/v1/consents/HEALTH_DATA", Map.of("textVersion", ConsentTextVersions.HEALTH_DATA));
        send(account, "PUT", "/v1/profile", Map.of("goal", goal, "sex", "MALE", "heightCm", 180, "birthYear", 1996,
                "programChoice", "BUILD_ONE_FOR_ME", "units", "METRIC",
                "schedule", Map.of("trainingDays", List.of("MONDAY"), "checkInDay", "MONDAY", "timeZone", "UTC")));
        TestOnboarding.finishedTwoWeeksAgo(context, account);
        assertThat(send(account, "POST", "/v1/weigh-ins", Map.of("clientId", UUID.randomUUID(), "measuredAt", Instant.now().minusSeconds(60).toString(),
                "kg", 80.0, "source", "MANUAL")).getResponse().getStatus()).isLessThan(300);
        return account;
    }

    /** A call as the engine would have kept it, made on a plan of {@code phase} and {@code judgedKcal}. */
    private UUID pending(AccountId account, Phase phase, int judgedKcal, Action action) {
        Decision decision = new Decision(action, List.of(new Reason(new RuleId("r"), new Source("arastirma/x.md#1", SourceTag.LITERATURE))),
                Confidence.MEDIUM, TODAY.plusDays(7), new CopyKey("decision.continue"));
        CallStore.Call call = new CallStore.Call(UUID.randomUUID(), UUID.randomUUID(), CheckInWeek.weekOf(TODAY, DayOfWeek.MONDAY), TODAY, Instant.now(),
                parameters.versionHash(), StoredSnapshot.of(new Snapshot(TODAY, Sex.MALE, phase, PLAN_START, new WeightSeries(List.of()))
                        .withEnergy(app.keel.engine.EnergyBudget.exerciseUnknown(judgedKcal))), DecisionJson.of(decision),
                DecisionService.application(decision));
        assertThat(store.keep(account, call)).isTrue();
        return call.id();
    }

    private String goal(AccountId account) {
        return jdbc.sql("select goal from profile.profile where account_id = :a").param("a", account.value()).query(String.class).single();
    }

    private MvcTestResult send(AccountId account, String method, String uri) {
        return send(account, method, uri, null);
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
