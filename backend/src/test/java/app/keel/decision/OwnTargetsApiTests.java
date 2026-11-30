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
 * The user's own daily targets (ADR-110, K-1310; contract /v1/targets/daily, PUT /v1/targets, DELETE /v1/targets/own/{field}):
 * the user's number is in force at once, the engine goes on from it (an own calorie target restarts the wait as a calorie call
 * does), the days before a change keep the target they had, and an undo never puts an older number back over the user's.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestConfiguration.class)
@SuppressWarnings("unchecked")
class OwnTargetsApiTests {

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

    @Autowired
    WeekLogs logs;

    @Autowired
    OwnTargetLimits limits;

    @Test
    void theDailyTargetsShowEachNumberInForceBesideTheEnginesSuggestion() throws Exception {
        AccountId account = onAPlanOf(2600);

        Map<String, Object> daily = map(send(account, "GET", "/v1/targets/daily"));

        assertThat((Map<String, Object>) daily.get("calories")).containsEntry("value", 2600).containsEntry("suggested", 2600).containsEntry("own", false);
        Map<String, Object> protein = (Map<String, Object>) daily.get("protein");
        assertThat(protein).containsEntry("own", false);
        assertThat(protein.get("value")).isEqualTo(protein.get("suggested")).isEqualTo(map(send(account, "GET", "/v1/targets")).get("proteinG"));
        assertThat((Map<String, Object>) daily.get("steps")).containsEntry("value", steps(ParameterKey.STEPS_TARGET_START)).containsEntry("own", false);
        assertThat((Integer) daily.get("bmrKcal")).as("the engine's resting estimate at 80 kg").isBetween(1200, 2600);
    }

    @Test
    void anOwnCalorieTargetIsThePlansNumberFromTodayAndTheWaitStartsAgain() throws Exception {
        AccountId account = onAPlanOf(2600);

        Map<String, Object> daily = map(send(account, "PUT", "/v1/targets", Map.of("targetKcal", 2300)));

        assertThat((Map<String, Object>) daily.get("calories")).containsEntry("value", 2300).containsEntry("suggested", 2600).containsEntry("own", true);
        assertThat(store.plan(account)).as("the phase and its start stay; the plan starts again today, not watched (U3)")
                .contains(new CallStore.Plan(Phase.CUT, PLAN_START, TODAY, 2300, false, null));
        assertThat(map(send(account, "GET", "/v1/targets"))).containsEntry("targetKcal", 2300);
        assertThat(map(send(account, "GET", "/v1/days/" + TODAY + "/budget"))).as("the food budget reads the user's number").containsEntry("targetKcal", 2300);
    }

    // K1 (ADR-110 Ek 2, orchestrator with the owner's full authority, 1 Dec): this test said calories before the first check-in were a
    // CONFLICT ("Set from your first check-in"). The owner saw 2,700 in his first days and could not make it 2,200; now he can.
    @Test
    void beforeTheFirstCheckInTheUsersCaloriesAreTheBudgetAndTheStartingTargetWithoutAPlanMadeEarly() throws Exception {
        AccountId account = ready();
        int suggested = (Integer) map(send(account, "GET", "/v1/targets/starting")).get("targetKcal");
        assertThat((Map<String, Object>) map(send(account, "GET", "/v1/targets/daily")).get("calories"))
                .containsEntry("value", suggested).containsEntry("suggested", suggested).containsEntry("own", false);

        Map<String, Object> daily = map(send(account, "PUT", "/v1/targets", Map.of("targetKcal", 2200, "proteinG", 170, "stepsPerDay", 9000)));

        assertThat((Map<String, Object>) daily.get("calories")).containsEntry("value", 2200).containsEntry("suggested", suggested).containsEntry("own", true);
        assertThat((Map<String, Object>) daily.get("protein")).containsEntry("value", 170).containsEntry("own", true);
        assertThat((Map<String, Object>) daily.get("steps")).containsEntry("value", 9000).containsEntry("own", true);
        assertThat(store.plan(account)).as("no plan is made early (the first week's logic stays)").isEmpty();
        assertThat(map(send(account, "GET", "/v1/targets/starting"))).as("the first plan starts from it").containsEntry("targetKcal", 2200);
        assertThat(map(send(account, "GET", "/v1/days/" + TODAY + "/budget"))).as("the food budget reads it").containsEntry("targetKcal", 2200);

        Map<String, Object> back = map(send(account, "DELETE", "/v1/targets/own/CALORIES"));
        assertThat((Map<String, Object>) back.get("calories")).containsEntry("value", suggested).containsEntry("own", false);
        assertThat(map(send(account, "GET", "/v1/targets/starting"))).containsEntry("targetKcal", suggested);
        assertThat((Map<String, Object>) back.get("protein")).as("protein and steps stay the user's").containsEntry("own", true);
    }

    @Test
    void withoutAWeighInThereIsNoStartingNumberAndNothingIsSet() throws Exception {
        AccountId account = TestSessions.newAccount();
        send(account, "PUT", "/v1/consents/HEALTH_DATA", Map.of("textVersion", ConsentTextVersions.HEALTH_DATA));
        send(account, "PUT", "/v1/profile", Map.of("goal", "LOSE_FAT", "sex", "MALE", "heightCm", 180, "birthYear", 1996,
                "programChoice", "BUILD_ONE_FOR_ME", "units", "METRIC",
                "schedule", Map.of("trainingDays", List.of("MONDAY"), "checkInDay", "MONDAY", "timeZone", "UTC")));
        TestOnboarding.finishedTwoWeeksAgo(context, account);

        // As the contract says of the page: no weigh-in ever, no protein can be worked out, NOT_FOUND; no plan is made, nothing is kept.
        assertThat(send(account, "PUT", "/v1/targets", Map.of("targetKcal", 2300)).getResponse().getStatus()).isEqualTo(404);
        assertThat(send(account, "GET", "/v1/targets/daily").getResponse().getStatus()).isEqualTo(404);
        assertThat(store.plan(account)).isEmpty();
    }

    @Test
    void theFirstCheckInStartsThePlanFromTheUsersNumberAndItStaysTheirs() throws Exception {
        AccountId account = readyForAFirstCall();
        int suggested = (Integer) map(send(account, "GET", "/v1/targets/starting")).get("targetKcal");
        send(account, "PUT", "/v1/targets", Map.of("targetKcal", 2200));

        MvcTestResult call = send(account, "POST", "/v1/check-ins/current/answers", Map.of("clientId", UUID.randomUUID(),
                "weekOf", CheckInWeek.weekOf(TODAY, TODAY.getDayOfWeek()).toString(), "answers", List.of(Map.of("kind", "TRAINING", "choice", "STABLE"))));

        assertThat(call.getResponse().getStatus()).as(call.getResponse().getContentAsString()).isLessThan(300);
        CallStore.Plan plan = store.plan(account).orElseThrow();
        assertThat(plan.targetKcal()).as("the engine goes on from the user's number (U2)").isEqualTo(2200);
        assertThat(plan.observingMaintenance()).as("the user's number is not the formula's estimate (ADR-110 Ek 1 #2)").isFalse();
        assertThat(jdbc.sql("select kcal from decision.own_target where account_id = :a").param("a", account.value()).query(Integer.class).optional()
                .orElse(null)).as("the plan holds it now").isNull();
        assertThat((Map<String, Object>) map(send(account, "GET", "/v1/targets/daily")).get("calories"))
                .containsEntry("value", 2200).containsEntry("suggested", suggested).containsEntry("own", true);
    }

    @Test
    void anOwnProteinIsWhatTheTargetsAndTheFoodBudgetRead() throws Exception {
        AccountId account = onAPlanOf(2600);

        send(account, "PUT", "/v1/targets", Map.of("proteinG", 190));

        assertThat(map(send(account, "GET", "/v1/targets"))).containsEntry("proteinG", 190).containsEntry("targetKcal", 2600);
        assertThat(map(send(account, "GET", "/v1/days/" + TODAY + "/budget"))).containsEntry("targetProteinG", 190);
    }

    @Test
    void backToSuggestedPutsTheEnginesNumberBackFromToday() throws Exception {
        AccountId account = onAPlanOf(2600);
        send(account, "PUT", "/v1/targets", Map.of("targetKcal", 2300, "proteinG", 190));

        Map<String, Object> calories = map(send(account, "DELETE", "/v1/targets/own/CALORIES"));
        Map<String, Object> protein = map(send(account, "DELETE", "/v1/targets/own/PROTEIN"));

        assertThat((Map<String, Object>) calories.get("calories")).containsEntry("value", 2600).containsEntry("own", false);
        assertThat(store.plan(account).orElseThrow().targetKcal()).isEqualTo(2600);
        assertThat(store.plan(account).orElseThrow().planStart()).isEqualTo(TODAY);
        assertThat((Map<String, Object>) protein.get("protein")).containsEntry("own", false);
        assertThat(send(account, "DELETE", "/v1/targets/own/STEPS")).as("nothing own: nothing changes").hasStatusOk();
    }

    @Test
    void aNumberOutsideTheBoundsIsRefusedAndOneUnderTheRestingEstimateIsTheUsersToKeep() throws Exception {
        AccountId account = onAPlanOf(2600);
        int min = limits.kcal().min();

        MvcTestResult tooLow = send(account, "PUT", "/v1/targets", Map.of("targetKcal", min - 1));
        assertThat(tooLow.getResponse().getStatus()).isEqualTo(400);
        assertThat(map(tooLow)).containsEntry("code", "VALIDATION_FAILED");
        assertThat(send(account, "PUT", "/v1/targets", Map.of())).as("at least one field").matches(r -> r.getResponse().getStatus() == 400);

        Map<String, Object> daily = map(send(account, "PUT", "/v1/targets", Map.of("targetKcal", min)));
        assertThat((Integer) daily.get("bmrKcal")).isGreaterThan(min);
        assertThat((Map<String, Object>) daily.get("calories")).containsEntry("value", min).containsEntry("own", true);
    }

    @Test
    void afterAnOwnCalorieTargetTheLatestCallIsNeitherUndoneNorKeptOver() throws Exception {
        AccountId account = onAPlanOf(2600);
        UUID call = pending(account, new Action.AdjustCalories(-500), 2600);
        send(account, "POST", "/v1/decisions/" + call + "/apply");
        send(account, "PUT", "/v1/targets", Map.of("targetKcal", 2300));

        assertThat(send(account, "POST", "/v1/decisions/" + call + "/undo").getResponse().getStatus()).isEqualTo(409);
        assertThat(send(account, "POST", "/v1/decisions/" + call + "/decline").getResponse().getStatus()).isEqualTo(409);
        assertThat(store.plan(account).orElseThrow().targetKcal()).as("the user's number stays").isEqualTo(2300);
    }

    @Test
    void anOwnStepOrProteinTargetLeavesTheLatestCallUndoable() throws Exception {
        AccountId account = onAPlanOf(2600);
        UUID call = pending(account, new Action.AdjustCalories(-500), 2600);
        send(account, "POST", "/v1/decisions/" + call + "/apply");
        send(account, "PUT", "/v1/targets", Map.of("stepsPerDay", 11000, "proteinG", 190));

        assertThat(send(account, "POST", "/v1/decisions/" + call + "/undo")).hasStatusOk();
        assertThat(store.plan(account).orElseThrow().targetKcal()).isEqualTo(2600);
        assertThat((Map<String, Object>) map(send(account, "GET", "/v1/targets/daily")).get("steps")).as("an undo of calories leaves the user's steps")
                .containsEntry("value", 11000).containsEntry("own", true);
    }

    @Test
    void theNextCalorieCallStepsFromTheUsersNumber() throws Exception {
        AccountId account = onAPlanOf(2600);
        send(account, "PUT", "/v1/targets", Map.of("targetKcal", 2300));
        UUID call = pending(account, new Action.AdjustCalories(-250), 2300);

        Map<String, Object> targets = map(send(account, "POST", "/v1/decisions/" + call + "/apply"));

        assertThat(targets).containsEntry("targetKcal", 2050);
        assertThat((Map<String, Object>) map(send(account, "GET", "/v1/targets/daily")).get("calories")).as("a call's number is the engine's again")
                .containsEntry("value", 2050).containsEntry("suggested", 2050).containsEntry("own", false);
    }

    @Test
    void aCallMadeOnTheEnginesNumberIsNotAppliedOverTheUsers() throws Exception {
        AccountId account = onAPlanOf(2600);
        UUID call = pending(account, new Action.AdjustCalories(-500), 2600);
        send(account, "PUT", "/v1/targets", Map.of("targetKcal", 2300));

        assertThat(send(account, "POST", "/v1/decisions/" + call + "/apply").getResponse().getStatus()).isEqualTo(409);
        assertThat(store.plan(account).orElseThrow().targetKcal()).isEqualTo(2300);
    }

    @Test
    void moreMovementNeverLowersAHigherOwnStepTargetAndRaisesALowerOne() throws Exception {
        int raised = steps(ParameterKey.STEPS_TARGET_RAISED);
        AccountId higher = onAPlanOf(2600);
        send(higher, "PUT", "/v1/targets", Map.of("stepsPerDay", raised + 3000));
        send(higher, "POST", "/v1/decisions/" + pending(higher, new Action.ChangeMovement(), 2600) + "/apply");
        assertThat((Map<String, Object>) map(send(higher, "GET", "/v1/targets/daily")).get("steps")).containsEntry("value", raised + 3000);

        AccountId lower = onAPlanOf(2600);
        send(lower, "PUT", "/v1/targets", Map.of("stepsPerDay", 2000));
        send(lower, "POST", "/v1/decisions/" + pending(lower, new Action.ChangeMovement(), 2600) + "/apply");
        assertThat((Map<String, Object>) map(send(lower, "GET", "/v1/targets/daily")).get("steps")).containsEntry("value", raised);
    }

    @Test
    void aChangeOfDirectionPutsTheEnginesCaloriesBackInForce() throws Exception {
        AccountId account = onAPlanOf(2600);
        send(account, "PUT", "/v1/targets", Map.of("targetKcal", 2300));

        assertThat(send(account, "PUT", "/v1/plan/direction", Map.of("goal", "BUILD_MUSCLE"))).hasStatusOk();

        CallStore.Plan plan = store.plan(account).orElseThrow();
        assertThat(plan.phase()).isEqualTo(Phase.BULK);
        assertThat((Map<String, Object>) map(send(account, "GET", "/v1/targets/daily")).get("calories")).as("the new direction's number is the engine's")
                .containsEntry("value", plan.targetKcal()).containsEntry("suggested", plan.targetKcal()).containsEntry("own", false);
    }

    @Test
    void undoingMoreMovementPutsTheUsersLowerStepNumberBack() throws Exception {
        AccountId account = onAPlanOf(2600);
        send(account, "PUT", "/v1/targets", Map.of("stepsPerDay", 2000));
        UUID call = pending(account, new Action.ChangeMovement(), 2600);
        send(account, "POST", "/v1/decisions/" + call + "/apply");

        assertThat(send(account, "POST", "/v1/decisions/" + call + "/undo")).hasStatusOk();

        assertThat((Map<String, Object>) map(send(account, "GET", "/v1/targets/daily")).get("steps")).as("as before the call")
                .containsEntry("value", 2000).containsEntry("own", true);
    }

    @Test
    void aPendingCallThatLeavesCaloriesCanStillBeKeptOverAfterAnOwnCalorieTarget() throws Exception {
        AccountId account = onAPlanOf(2600);
        UUID call = pending(account, new Action.ChangeMovement(), 2600);
        send(account, "PUT", "/v1/targets", Map.of("targetKcal", 2300));

        assertThat(send(account, "POST", "/v1/decisions/" + call + "/decline")).as("nothing of the plan is written back").hasStatusOk();
        assertThat(store.plan(account).orElseThrow().targetKcal()).isEqualTo(2300);
    }

    @Test
    void theSameNumberAgainChangesNothing() throws Exception {
        AccountId account = onAPlanOf(2600);
        send(account, "PUT", "/v1/targets", Map.of("targetKcal", 2300));
        jdbc.sql("update decision.plan set plan_start = :d where account_id = :a").param("d", TODAY.minusDays(3)).param("a", account.value()).update();

        send(account, "PUT", "/v1/targets", Map.of("targetKcal", 2300));

        assertThat(store.plan(account).orElseThrow().planStart()).as("the wait is not started again").isEqualTo(TODAY.minusDays(3));
        assertThat(jdbc.sql("select count(*) from decision.target_change where account_id = :a").param("a", account.value()).query(Integer.class).single())
                .isEqualTo(1);
    }

    @Test
    void theDaysBeforeAStepChangeKeepTheTargetTheyHad() {
        AccountId account = onAPlanOf(2600);
        int start = steps(ParameterKey.STEPS_TARGET_START);
        send(account, "PUT", "/v1/targets", Map.of("stepsPerDay", 12000));

        var target = logs.stepTargets(account, store.plan(account).orElseThrow(), ZoneOffset.UTC, parameters.forSex(Sex.MALE));

        assertThat(target.apply(TODAY.minusDays(3))).isEqualTo(start);
        assertThat(target.apply(TODAY)).isEqualTo(12000);
    }

    @Test
    void theChangesAreTheUsersDataAndGoWithTheHealthConsent() throws Exception {
        AccountId account = onAPlanOf(2600);
        send(account, "PUT", "/v1/targets", Map.of("targetKcal", 2300, "proteinG", 190));

        Map<String, Object> exported = (Map<String, Object>) ((Map<String, Object>) map(send(account, "GET", "/v1/account/export")).get("sections")).get("decision");
        assertThat(exported).containsKeys("targetChanges", "ownTargets");

        send(account, "DELETE", "/v1/consents/HEALTH_DATA?confirmDataDeletion=true");
        assertThat(jdbc.sql("select count(*) from decision.target_change where account_id = :a").param("a", account.value()).query(Integer.class).single())
                .isZero();
        assertThat(jdbc.sql("select count(*) from decision.own_target where account_id = :a").param("a", account.value()).query(Integer.class).single())
                .isZero();
    }

    @Test
    void healthDataNeedsItsConsent() {
        AccountId account = TestSessions.newAccount();

        assertThat(send(account, "GET", "/v1/targets/daily").getResponse().getStatus()).isEqualTo(403);
        assertThat(send(account, "PUT", "/v1/targets", Map.of("proteinG", 170)).getResponse().getStatus()).isEqualTo(403);
    }

    private AccountId onAPlanOf(int targetKcal) {
        AccountId account = ready();
        jdbc.sql("""
                insert into decision.plan (account_id, phase, phase_start, plan_start, target_kcal, observing_maintenance)
                values (:a, 'CUT', :start, :start, :target, false)""").param("a", account.value()).param("start", PLAN_START)
                .param("target", targetKcal).update();
        return account;
    }

    /** Onboarded two weeks ago with today as the check-in day and a fortnight of weigh-ins: the first call is open (K-962). */
    private AccountId readyForAFirstCall() {
        AccountId account = TestSessions.newAccount();
        send(account, "PUT", "/v1/consents/HEALTH_DATA", Map.of("textVersion", ConsentTextVersions.HEALTH_DATA));
        send(account, "PUT", "/v1/profile", Map.of("goal", "LOSE_FAT", "sex", "MALE", "heightCm", 180, "birthYear", 1996,
                "programChoice", "BUILD_ONE_FOR_ME", "units", "METRIC",
                "schedule", Map.of("trainingDays", List.of("MONDAY"), "checkInDay", TODAY.getDayOfWeek().name(), "timeZone", "UTC")));
        TestOnboarding.finishedTwoWeeksAgo(context, account);
        for (int day = 14; day >= 0; day--) {
            assertThat(send(account, "POST", "/v1/weigh-ins", Map.of("clientId", UUID.randomUUID(), "measuredAt",
                    Instant.now().minusSeconds(60 + day * 86_400L).toString(), "kg", 80.0 + day * 0.05, "source", "MANUAL")).getResponse().getStatus())
                    .isLessThan(300);
        }
        return account;
    }

    private AccountId ready() {
        AccountId account = TestSessions.newAccount();
        send(account, "PUT", "/v1/consents/HEALTH_DATA", Map.of("textVersion", ConsentTextVersions.HEALTH_DATA));
        send(account, "PUT", "/v1/profile", Map.of("goal", "LOSE_FAT", "sex", "MALE", "heightCm", 180, "birthYear", 1996,
                "programChoice", "BUILD_ONE_FOR_ME", "units", "METRIC",
                "schedule", Map.of("trainingDays", List.of("MONDAY"), "checkInDay", "MONDAY", "timeZone", "UTC")));
        TestOnboarding.finishedTwoWeeksAgo(context, account);
        assertThat(send(account, "POST", "/v1/weigh-ins", Map.of("clientId", UUID.randomUUID(), "measuredAt", Instant.now().minusSeconds(60).toString(),
                "kg", 80.0, "source", "MANUAL")).getResponse().getStatus()).isLessThan(300);
        return account;
    }

    /** A call as the engine would have kept it, made on a plan of {@code judgedKcal}. */
    private UUID pending(AccountId account, Action action, int judgedKcal) {
        Decision decision = new Decision(action, List.of(new Reason(new RuleId("r"), new Source("arastirma/x.md#1", SourceTag.LITERATURE))),
                Confidence.MEDIUM, TODAY.plusDays(7), new CopyKey("decision.continue"));
        CallStore.Call call = new CallStore.Call(UUID.randomUUID(), UUID.randomUUID(), CheckInWeek.weekOf(TODAY, DayOfWeek.MONDAY), TODAY, Instant.now(),
                parameters.versionHash(), StoredSnapshot.of(new Snapshot(TODAY, Sex.MALE, Phase.CUT, PLAN_START, new WeightSeries(List.of()))
                        .withEnergy(app.keel.engine.EnergyBudget.exerciseUnknown(judgedKcal))), DecisionJson.of(decision),
                DecisionService.application(decision));
        assertThat(store.keep(account, call)).isTrue();
        return call.id();
    }

    private int steps(ParameterKey key) {
        return parameters.forSex(Sex.MALE).wholeNumber(key);
    }

    private MvcTestResult send(AccountId account, String method, String uri) {
        return send(account, method, uri, null);
    }

    private MvcTestResult send(AccountId account, String method, String uri, Object body) {
        var request = switch (method) {
            case "GET" -> mvc.get();
            case "PUT" -> mvc.put();
            case "DELETE" -> mvc.delete();
            default -> mvc.post();
        };
        request = request.uri(uri).header("Authorization", TestSessions.bearer(context, account));
        if (body != null) {
            request = request.contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(body));
        }
        return request.exchange();
    }

    private static Map<String, Object> map(MvcTestResult result) throws Exception {
        return JSON.readValue(result.getResponse().getContentAsString(), Map.class);
    }
}
