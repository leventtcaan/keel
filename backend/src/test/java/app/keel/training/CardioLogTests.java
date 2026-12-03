package app.keel.training;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.consent.ConsentTextVersions;
import app.keel.identity.TestSessions;
import app.keel.persistence.PostgresTestConfiguration;
import app.keel.shared.AccountId;
import java.time.Instant;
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
 * Cardio in the program and the cardio log (K-959, ADR-074; contract Program.cardio, /v1/program/cardio,
 * /v1/cardio-sessions). The default follows the phase in force — the plan's, or before the first call the goal's — on the
 * program's training days (cardio.yaml: a cut 3-5 × 30 min, a gaining phase 2 × 20, none for very active work); the
 * user's own is kept through a new program and a new phase; the week counts the days with cardio logged, Monday to Sunday
 * (UTC here). Cardio reaches neither the food budget nor the weekly consistency (#5, #6).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestConfiguration.class)
class CardioLogTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final LocalDate TODAY = LocalDate.now(ZoneOffset.UTC);
    private static final List<String> MON_WED_FRI = List.of("MONDAY", "WEDNESDAY", "FRIDAY");

    @Autowired
    MockMvcTester mvc;

    @Autowired
    ApplicationContext context;

    @Autowired
    JdbcClient jdbc;

    @Test
    void aFatLossWeekOnThreeTrainingDaysHasThreeThirtyMinuteSessionsAfterTheWeights() throws Exception {
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);

        assertThat(cardio(account)).isEqualTo(Map.of("source", "GENERATED", "minutes", 30, "sessionsPerWeek", 3, "doneThisWeek", 0,
                "loggedDays", List.of(), "sessions", List.of(after("MONDAY"), after("WEDNESDAY"), after("FRIDAY")), "afterLiftOverLine", false));
    }

    @Test
    void aGainingPhaseHasTwoTwentyMinuteSessions() throws Exception {
        AccountId account = withAProgram("BUILD_MUSCLE", "ACTIVE", MON_WED_FRI);

        assertThat(cardio(account)).containsEntry("minutes", 20).containsEntry("sessions", List.of(after("MONDAY"), after("WEDNESDAY")));
    }

    @Test
    void aGainingPhaseWhoseStepsCoverItHasNoDefaultCardioAndSaysTheAverage() throws Exception {
        // ADR-200 #1, G2 K-42: the days before today, at the line and over it; today's own count is not read (it is not over).
        AccountId account = withAProgram("BUILD_MUSCLE", "ACTIVE", MON_WED_FRI);
        consent(account);
        int minDays = engine("cardio_steps_min_days");
        int enough = engine("cardio_build_steps_enough");
        for (int back = 1; back <= minDays; back++) {
            steps(account, TODAY.minusDays(back), enough + 1000);
        }
        steps(account, TODAY, 0);
        MvcTestResult typed = log(account, UUID.randomUUID(), TODAY, "MANUAL", null);

        Map<String, Object> program = program(account);

        assertThat(program).containsEntry("cardioStepsCover", enough + 1000);
        // No session planned, but what was logged today stays (it can be undone) and the week counts it.
        assertThat(map(program.get("cardio"))).containsEntry("source", "GENERATED").containsEntry("sessionsPerWeek", 0)
                .containsEntry("sessions", List.of()).containsEntry("doneThisWeek", 1).containsEntry("loggedToday", map(typed));
    }

    @Test
    void stepsUnderTheLineTooFewDaysAFatLossPhaseOrNoConsentKeepTheDefault() throws Exception {
        int minDays = engine("cardio_steps_min_days");
        int enough = engine("cardio_build_steps_enough");
        AccountId under = withAProgram("BUILD_MUSCLE", "ACTIVE", MON_WED_FRI);
        consent(under);
        AccountId few = withAProgram("BUILD_MUSCLE", "ACTIVE", MON_WED_FRI);
        consent(few);
        AccountId cut = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        consent(cut);
        for (int back = 1; back <= minDays; back++) {
            steps(under, TODAY.minusDays(back), enough - 1);
            steps(cut, TODAY.minusDays(back), enough * 2);
            if (back < minDays) {
                steps(few, TODAY.minusDays(back), enough * 2);
            }
        }
        AccountId unconsented = withAProgram("BUILD_MUSCLE", "ACTIVE", MON_WED_FRI);

        for (AccountId account : List.of(under, few, cut, unconsented)) {
            Map<String, Object> program = program(account);
            assertThat(program).containsKey("cardio").doesNotContainKey("cardioStepsCover");
        }
    }

    @Test
    void thePhaseOfThePlanInForceWinsOverTheGoal() throws Exception {
        // A fat-loss goal whose plan moved to a gaining phase (a hard stop, ADR-020): cardio follows the plan.
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        jdbc.sql("""
                insert into decision.plan (account_id, phase, phase_start, plan_start, target_kcal, observing_maintenance)
                values (:a, 'BULK', :today, :today, 2600, false)""").param("a", account.value()).param("today", TODAY).update();

        assertThat(cardio(account)).containsEntry("minutes", 20).containsEntry("sessionsPerWeek", 2);
    }

    @Test
    void decideForMeWithoutAFatEstimateStartsWithACutsCardio() throws Exception {
        // The phase the first plan would start with (ADR-027 #17): without a look or a waist, a cut.
        AccountId account = withAProgram("DECIDE_FOR_ME", "INACTIVE", MON_WED_FRI);

        assertThat(cardio(account)).containsEntry("minutes", 30).containsEntry("sessionsPerWeek", 3);
    }

    @Test
    void veryActiveWorkHasNoDefaultCardio() throws Exception {
        AccountId account = withAProgram("LOSE_FAT", "VERY_ACTIVE", MON_WED_FRI);

        assertThat(program(account)).doesNotContainKey("cardio");
    }

    @Test
    void theUsersOwnCardioReplacesTheDefaultAndOutlivesANewProgramAndANewPhase() throws Exception {
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        profile(account, "BUILD_MUSCLE", "INACTIVE");
        assertThat(cardio(account)).as("the default follows the phase").containsEntry("minutes", 20);
        Map<String, Object> own = Map.of("minutes", 40, "sessions", List.of(place("TUESDAY", "OFF_DAY_LOW_INTENSITY"), after("FRIDAY")));

        MvcTestResult answer = send("PUT", account, "/v1/program/cardio", own);

        Map<String, Object> expected = Map.of("source", "USER", "minutes", 40, "sessionsPerWeek", 2, "doneThisWeek", 0,
                "loggedDays", List.of(), "sessions", List.of(place("TUESDAY", "OFF_DAY_LOW_INTENSITY"), after("FRIDAY")), "afterLiftOverLine", true);
        assertThat(answer).hasStatusOk();
        assertThat(map(answer).get("cardio")).isEqualTo(expected);
        assertThat(send("POST", account, "/v1/program/generate", Map.of("trainingDays", List.of("TUESDAY", "THURSDAY")))).hasStatusOk();
        profile(account, "LOSE_FAT", "INACTIVE");
        assertThat(cardio(account)).as("a new program and a new phase keep it").isEqualTo(expected);
    }

    @Test
    void theCoachsDefaultComesBackAndFollowsThePhaseInForceAgain() throws Exception {
        // ADR-074 Ek 1: the user's own removed, the default is worked out again, from today's phase.
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        assertThat(send("PUT", account, "/v1/program/cardio", Map.of("minutes", 45, "sessions", List.of(after("MONDAY"))))).hasStatusOk();
        profile(account, "BUILD_MUSCLE", "INACTIVE");

        MvcTestResult back = send("DELETE", account, "/v1/program/cardio", null);
        MvcTestResult again = send("DELETE", account, "/v1/program/cardio", null);

        assertThat(back).hasStatusOk();
        assertThat(map(back).get("cardio")).isEqualTo(Map.of("source", "GENERATED", "minutes", 20, "sessionsPerWeek", 2, "doneThisWeek", 0,
                "loggedDays", List.of(), "sessions", List.of(after("MONDAY"), after("WEDNESDAY")), "afterLiftOverLine", false));
        assertThat(again).as("harmless twice").hasStatusOk();
        assertThat(map(again)).isEqualTo(map(back));
        profile(account, "LOSE_FAT", "INACTIVE");
        assertThat(cardio(account)).as("the default follows the phase again").containsEntry("minutes", 30).containsEntry("source", "GENERATED");
        assertThat(send("DELETE", TestSessions.newAccount(), "/v1/program/cardio", null)).as("no program").hasStatus(404);
    }

    @Test
    void aSessionAfterTheWeightsPastTheLineCarriesTheInfoLineNeverABlock() throws Exception {
        // G2 K-35: cardio_after_lift_max_minutes (30) after the weights; an off day's session is not after the weights.
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);

        assertThat(send("PUT", account, "/v1/program/cardio", Map.of("minutes", 45, "sessions", List.of(after("MONDAY"))))).hasStatusOk();
        assertThat(cardio(account)).containsEntry("afterLiftOverLine", true).containsEntry("minutes", 45);
        assertThat(send("PUT", account, "/v1/program/cardio", Map.of("minutes", 30, "sessions", List.of(after("MONDAY"))))).hasStatusOk();
        assertThat(cardio(account)).containsEntry("afterLiftOverLine", false);
        assertThat(send("PUT", account, "/v1/program/cardio", Map.of("minutes", 45, "sessions",
                List.of(place("SATURDAY", "OFF_DAY_LOW_INTENSITY"))))).hasStatusOk();
        assertThat(cardio(account)).containsEntry("afterLiftOverLine", false);
    }

    @Test
    void cardioTurnedOffIsTheUsersOwnWithNoSessions() throws Exception {
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);

        assertThat(send("PUT", account, "/v1/program/cardio", Map.of("minutes", 30, "sessions", List.of()))).hasStatusOk();

        assertThat(cardio(account)).containsEntry("source", "USER").containsEntry("sessionsPerWeek", 0).containsEntry("sessions", List.of());
    }

    @Test
    void aCardioPlanThatCannotBeIsRefused() throws Exception {
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        Map<String, Object> noPlace = new HashMap<>(Map.of("weekday", "MONDAY"));
        noPlace.put("place", null);
        List<Map<String, Object>> bodies = List.of(Map.of("minutes", 0, "sessions", List.of()), Map.of("minutes", 601, "sessions", List.of()),
                Map.of("sessions", List.of()), Map.of("minutes", 30), Map.of("minutes", 30, "sessions", List.of(after("MONDAY"), after("MONDAY"))),
                Map.of("minutes", 30, "sessions", List.of(noPlace)));

        for (Map<String, Object> body : bodies) {
            assertThat(send("PUT", account, "/v1/program/cardio", body)).as(body.toString()).hasStatus(400).bodyJson().extractingPath("$.code")
                    .isEqualTo("VALIDATION_FAILED");
        }
        assertThat(cardio(account)).containsEntry("source", "GENERATED");
    }

    @Test
    void withoutAProgramThereIsNoCardioToSet() {
        assertThat(send("PUT", TestSessions.newAccount(), "/v1/program/cardio", Map.of("minutes", 30, "sessions", List.of()))).hasStatus(404);
    }

    @Test
    void theWeekCountsTheDaysWithCardioFromMondayToSunday() throws Exception {
        // Two sessions on one day are that day's session (a typed one and the watch's); last Sunday is last week's.
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        LocalDate lastSunday = CardioWeek.weekOf(TODAY).minusDays(1);

        assertThat(log(account, UUID.randomUUID(), TODAY, "MANUAL", null)).hasStatus(201);
        assertThat(log(account, UUID.randomUUID(), TODAY, "APPLE_HEALTH", null)).hasStatus(201);
        assertThat(log(account, UUID.randomUUID(), lastSunday, "MANUAL", null)).hasStatus(201);

        assertThat(cardio(account)).containsEntry("doneThisWeek", 1);
    }

    @Test
    void theLoggedDaysAreTheDaysOfThisWeekAndDoneThisWeekIsTheirCount() throws Exception {
        // K-1019: both from one walk. Two sessions on one day (a typed one and the watch's) are that day; last Sunday is last week's.
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        LocalDate monday = CardioWeek.weekOf(TODAY);
        LocalDate lastSunday = monday.minusDays(1);

        assertThat(log(account, UUID.randomUUID(), TODAY, "MANUAL", null)).hasStatus(201);
        assertThat(log(account, UUID.randomUUID(), TODAY, "APPLE_HEALTH", null)).hasStatus(201);
        assertThat(log(account, UUID.randomUUID(), monday, "APPLE_HEALTH", null)).hasStatus(201);
        assertThat(log(account, UUID.randomUUID(), lastSunday, "MANUAL", null)).hasStatus(201);

        Map<String, Object> week = cardio(account);
        List<String> days = TODAY.equals(monday) ? List.of(TODAY.toString()) : List.of(monday.toString(), TODAY.toString());
        assertThat(week.get("loggedDays")).isEqualTo(days);
        assertThat(week.get("doneThisWeek")).isEqualTo(days.size());
    }

    @Test
    void todaysRecordIsTheTypedSessionWithTheIdThatTakesItBack() throws Exception {
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        assertThat(cardio(account)).as("nothing logged: no record").doesNotContainKey("loggedToday");
        UUID watchClient = UUID.randomUUID();
        UUID typedClient = UUID.randomUUID();
        assertThat(log(account, watchClient, TODAY, "APPLE_HEALTH", null)).hasStatus(201);
        assertThat(cardio(account)).as("only the watch's").extracting(week -> map(week.get("loggedToday")))
                .satisfies(record -> assertThat(record).containsEntry("source", "APPLE_HEALTH").containsEntry("clientId", watchClient.toString()));

        MvcTestResult typed = log(account, typedClient, TODAY, "MANUAL", null);

        assertThat(typed).hasStatus(201);
        assertThat(cardio(account).get("loggedToday")).as("the typed one, which can be taken back").isEqualTo(map(typed));
    }

    @Test
    void aSessionKeepsItsKindAndTalkTestAndTheLatestKindIsTheNextOnesStart() throws Exception {
        // ADR-200 #3, #4: what it was and how it felt, both optional; the latest kind logged, any week, is offered next.
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        assertThat(cardio(account)).as("nothing logged: no kind to offer").doesNotContainKey("lastKind");
        LocalDate lastWeek = CardioWeek.weekOf(TODAY).minusDays(3);
        assertThat(send("POST", account, "/v1/cardio-sessions", session(Map.of("day", lastWeek.toString(), "source", "MANUAL", "activeEnergyKcal", "",
                "kind", "ROWER")))).hasStatus(201);

        MvcTestResult bike = send("POST", account, "/v1/cardio-sessions", session(Map.of("source", "MANUAL", "activeEnergyKcal", "", "kind", "BIKE",
                "effort", "FEW_WORDS")));
        MvcTestResult plain = send("POST", account, "/v1/cardio-sessions", session(Map.of("day", lastWeek.toString(), "source", "MANUAL",
                "activeEnergyKcal", "")));

        assertThat(map(bike)).containsEntry("kind", "BIKE").containsEntry("effort", "FEW_WORDS");
        assertThat(map(plain)).as("neither said: neither kept").doesNotContainKeys("kind", "effort");
        assertThat(cardio(account)).containsEntry("lastKind", "BIKE");
        assertThat(map(cardio(account).get("loggedToday"))).containsEntry("kind", "BIKE").containsEntry("effort", "FEW_WORDS");
    }

    @Test
    void ofTwoKindsOnOneDayTheOneLoggedLastIsOffered() throws Exception {
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        for (String kind : List.of("BIKE", "ROWER", "STAIRS", "WALK_OUTSIDE")) {
            assertThat(send("POST", account, "/v1/cardio-sessions", session(Map.of("source", "MANUAL", "activeEnergyKcal", "", "kind", kind))))
                    .hasStatus(201);
            assertThat(cardio(account)).as("after " + kind).containsEntry("lastKind", kind);
        }
    }

    @Test
    void aKindOrTalkTestTheContractDoesNotHaveIsRefused() {
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);

        assertThat(send("POST", account, "/v1/cardio-sessions", session(Map.of("source", "MANUAL", "activeEnergyKcal", "", "kind", "TREADMILL_INCLINE_12"))))
                .hasStatus(400);
        assertThat(send("POST", account, "/v1/cardio-sessions", session(Map.of("source", "MANUAL", "activeEnergyKcal", "", "effort", "HARD"))))
                .hasStatus(400);
    }

    @Test
    void aTypedSessionIsTakenBackAndTheDayIsOpenAgain() throws Exception {
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        MvcTestResult typed = log(account, UUID.randomUUID(), TODAY, "MANUAL", null);
        assertThat(cardio(account)).containsEntry("doneThisWeek", 1);

        MvcTestResult taken = send("DELETE", account, "/v1/cardio-sessions/" + map(typed).get("id"), null);

        assertThat(taken).hasStatus(204);
        assertThat(cardio(account)).containsEntry("doneThisWeek", 0).containsEntry("loggedDays", List.of()).doesNotContainKey("loggedToday");
        assertThat(send("DELETE", account, "/v1/cardio-sessions/" + map(typed).get("id"), null)).as("already gone").hasStatus(404)
                .bodyJson().extractingPath("$.code").isEqualTo("NOT_FOUND");
    }

    @Test
    void takingASessionBackDeletesItForGoodAndTheSameClientIdWritesItAgain() throws Exception {
        // The undo is a delete, not a mark: a POST of the same clientId arriving afterwards is a new session (the app drops it from its queue).
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        UUID clientId = UUID.randomUUID();
        MvcTestResult first = log(account, clientId, TODAY, "MANUAL", null);
        assertThat(first).hasStatus(201);
        assertThat(send("DELETE", account, "/v1/cardio-sessions/" + map(first).get("id"), null)).hasStatus(204);
        assertThat(send("DELETE", account, "/v1/cardio-sessions/" + map(first).get("id"), null)).as("a second delete: already gone").hasStatus(404);

        MvcTestResult again = log(account, clientId, TODAY, "MANUAL", null);

        assertThat(again).hasStatus(201);
        assertThat(map(again).get("id")).isNotEqualTo(map(first).get("id"));
        assertThat(map(again)).containsEntry("clientId", clientId.toString());
        assertThat(cardio(account)).containsEntry("doneThisWeek", 1).containsEntry("loggedToday", map(again));
    }

    @Test
    void takingTheTypedSessionBackLeavesTheDayLoggedWhenTheWatchHasOneToo() throws Exception {
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        MvcTestResult typed = log(account, UUID.randomUUID(), TODAY, "MANUAL", null);
        MvcTestResult watch = log(account, UUID.randomUUID(), TODAY, "APPLE_HEALTH", null);

        assertThat(send("DELETE", account, "/v1/cardio-sessions/" + map(typed).get("id"), null)).hasStatus(204);

        assertThat(cardio(account)).containsEntry("loggedDays", List.of(TODAY.toString())).containsEntry("doneThisWeek", 1)
                .containsEntry("loggedToday", map(watch));
    }

    @Test
    void aSessionReadFromAppleHealthIsNotTakenBack() throws Exception {
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        MvcTestResult watch = log(account, UUID.randomUUID(), TODAY, "APPLE_HEALTH", null);

        assertThat(send("DELETE", account, "/v1/cardio-sessions/" + map(watch).get("id"), null)).hasStatus(409).bodyJson().extractingPath("$.code")
                .isEqualTo("CONFLICT");

        assertThat(cardio(account)).containsEntry("doneThisWeek", 1).containsEntry("loggedToday", map(watch));
    }

    @Test
    void anotherAccountsSessionIsNotFoundAndStays() throws Exception {
        AccountId mine = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        AccountId theirs = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        MvcTestResult typed = log(theirs, UUID.randomUUID(), TODAY, "MANUAL", null);
        MvcTestResult watch = log(theirs, UUID.randomUUID(), TODAY.minusDays(1), "APPLE_HEALTH", null);

        assertThat(send("DELETE", mine, "/v1/cardio-sessions/" + map(typed).get("id"), null)).hasStatus(404);
        assertThat(send("DELETE", mine, "/v1/cardio-sessions/" + map(watch).get("id"), null)).as("not even to say it is the watch's").hasStatus(404);
        assertThat(send("DELETE", mine, "/v1/cardio-sessions/" + UUID.randomUUID(), null)).hasStatus(404);

        assertThat(cardio(theirs)).containsEntry("loggedToday", map(typed));
    }

    @Test
    void takingASessionBackNeedsASession() {
        assertThat(mvc.delete().uri("/v1/cardio-sessions/" + UUID.randomUUID()).exchange()).hasStatus(401);
    }

    @Test
    void aSessionSentAgainIsStoredOnce() throws Exception {
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        UUID clientId = UUID.randomUUID();

        MvcTestResult first = log(account, clientId, TODAY, "MANUAL", null);
        MvcTestResult again = log(account, clientId, TODAY, "MANUAL", null);

        assertThat(first).hasStatus(201);
        assertThat(again).hasStatusOk();
        assertThat(map(again)).isEqualTo(map(first)).containsEntry("clientId", clientId.toString()).containsEntry("minutes", 30)
                .doesNotContainKey("activeEnergyKcal");
    }

    @Test
    void activeEnergyIsAWatchsReadingFromAppleHealthBehindTheHealthDataConsentAndIsNotKept() throws Exception {
        // K1 (ADR-276, health data text 8): an earlier app still sends the watch's energy. It is still checked and still needs
        // the health data consent (it reaches the server), but it is not kept: the session is, without it.
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);

        assertThat(log(account, UUID.randomUUID(), TODAY, "APPLE_HEALTH", 280)).hasStatus(403).bodyJson().extractingPath("$.code")
                .isEqualTo("CONSENT_REQUIRED");
        assertThat(log(account, UUID.randomUUID(), TODAY, "MANUAL", 280)).as("typed calories are no measurement").hasStatus(400);
        consent(account);
        MvcTestResult measured = log(account, UUID.randomUUID(), TODAY, "APPLE_HEALTH", 280);

        assertThat(measured).hasStatus(201);
        assertThat(map(measured)).containsEntry("source", "APPLE_HEALTH").containsEntry("minutes", 30).doesNotContainKey("activeEnergyKcal");
        assertThat(jdbc.sql("select active_energy_kcal from training.cardio_session where account_id = :a").param("a", account.value())
                .query((row, n) -> row.getObject("active_energy_kcal", Integer.class)).list()).containsExactly((Integer) null);
    }

    @Test
    void withdrawingTheHealthDataConsentClearsTheEnergyAndKeepsTheSession() throws Exception {
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        consent(account);
        assertThat(log(account, UUID.randomUUID(), TODAY, "APPLE_HEALTH", 280)).hasStatus(201);

        assertThat(mvc.delete().uri("/v1/consents/HEALTH_DATA?confirmDataDeletion=true").header("Authorization", TestSessions.bearer(context, account))
                .exchange()).hasStatusOk();

        assertThat(jdbc.sql("select active_energy_kcal from training.cardio_session where account_id = :a").param("a", account.value())
                .query((row, n) -> row.getObject("active_energy_kcal", Integer.class)).list()).containsExactly((Integer) null);
        assertThat(cardio(account)).as("training data stays (ADR-007)").containsEntry("doneThisWeek", 1);
    }

    @Test
    void cardioReachesNeitherTheFoodBudgetNorTheWeeklyConsistency() throws Exception {
        // ADR-074 #5 (K-30: cardio does not make up for the diet) and #6 (consistency counts weight sessions).
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        consent(account);
        assertThat(send("POST", account, "/v1/weigh-ins", Map.of("clientId", UUID.randomUUID(), "measuredAt", Instant.now().minusSeconds(60).toString(),
                "kg", 80.0, "source", "MANUAL"))).hasStatus(201);
        jdbc.sql("""
                insert into decision.plan (account_id, phase, phase_start, plan_start, target_kcal, observing_maintenance)
                values (:a, 'CUT', :start, :start, 2600, false)""").param("a", account.value()).param("start", TODAY.minusDays(42)).update();
        MvcTestResult budgetBefore = send("GET", account, "/v1/days/" + TODAY + "/budget", null);
        MvcTestResult consistencyBefore = send("GET", account, "/v1/consistency", null);
        assertThat(budgetBefore).hasStatusOk();
        assertThat(map(budgetBefore)).containsEntry("targetKcal", 2600);

        assertThat(log(account, UUID.randomUUID(), TODAY, "APPLE_HEALTH", 450)).hasStatus(201);
        assertThat(log(account, UUID.randomUUID(), TODAY.minusDays(7), "MANUAL", null)).hasStatus(201);

        assertThat(map(send("GET", account, "/v1/days/" + TODAY + "/budget", null))).isEqualTo(map(budgetBefore));
        assertThat(map(send("GET", account, "/v1/consistency", null))).isEqualTo(map(consistencyBefore));
    }

    @Test
    void aSessionThatCannotBeIsRefused() {
        AccountId account = withAProgram("LOSE_FAT", "INACTIVE", MON_WED_FRI);
        consent(account);
        List<Map<String, Object>> bodies = List.of(session(Map.of("minutes", 0)), session(Map.of("minutes", 601)), session(Map.of("clientId", "")),
                session(Map.of("day", "")), session(Map.of("source", "")), session(Map.of("activeEnergyKcal", -1)),
                session(Map.of("activeEnergyKcal", 5001)), session(Map.of("day", "1800-01-01")));

        for (Map<String, Object> body : bodies) {
            assertThat(send("POST", account, "/v1/cardio-sessions", body)).as(body.toString()).hasStatus(400);
        }
    }

    /** A valid APPLE_HEALTH session today, the given fields changed; an empty string is the field left out. */
    private static Map<String, Object> session(Map<String, Object> changed) {
        Map<String, Object> body = new HashMap<>(Map.of("clientId", UUID.randomUUID(), "day", TODAY.toString(), "minutes", 30,
                "source", "APPLE_HEALTH", "activeEnergyKcal", 280));
        body.putAll(changed);
        body.values().removeIf(""::equals);
        return body;
    }

    private MvcTestResult log(AccountId account, UUID clientId, LocalDate day, String source, Integer activeEnergyKcal) {
        Map<String, Object> body = new HashMap<>(Map.of("clientId", clientId, "day", day.toString(), "minutes", 30, "source", source));
        if (activeEnergyKcal != null) {
            body.put("activeEnergyKcal", activeEnergyKcal);
        }
        return send("POST", account, "/v1/cardio-sessions", body);
    }

    private AccountId withAProgram(String goal, String activity, List<String> trainingDays) {
        AccountId account = TestSessions.newAccount();
        profile(account, goal, activity);
        assertThat(send("POST", account, "/v1/program/generate", Map.of("trainingDays", trainingDays))).hasStatusOk();
        return account;
    }

    private void profile(AccountId account, String goal, String activity) {
        assertThat(send("PUT", account, "/v1/profile", Map.of("goal", goal, "sex", "MALE", "heightCm", 180, "birthYear", 1996,
                "activityLevel", activity, "programChoice", "BUILD_ONE_FOR_ME", "units", "METRIC",
                "schedule", Map.of("trainingDays", MON_WED_FRI, "checkInDay", "MONDAY", "timeZone", "UTC")))).hasStatusOk();
    }

    private void consent(AccountId account) {
        assertThat(send("PUT", account, "/v1/consents/HEALTH_DATA", Map.of("textVersion", ConsentTextVersions.HEALTH_DATA))).hasStatusOk();
    }

    private static Map<String, Object> after(String weekday) {
        return place(weekday, "AFTER_LIFT");
    }

    private static Map<String, Object> place(String weekday, String place) {
        return Map.of("weekday", weekday, "place", place);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> cardio(AccountId account) throws Exception {
        return (Map<String, Object>) program(account).get("cardio");
    }

    /** A day's steps as Apple Health sends them (health data: the consent must be there for them to be kept). */
    private void steps(AccountId account, LocalDate day, int count) {
        MvcTestResult sent = send("PUT", account, "/v1/activity-days", Map.of("day", day.toString(), "steps", count));
        assertThat(sent.getResponse().getStatus()).as("steps kept or refused without consent").isIn(200, 201, 204, 403);
    }

    private static int engine(String key) {
        return app.keel.engine.RepositoryParameters.forSex(app.keel.engine.Sex.MALE).wholeNumber(app.keel.engine.ParameterKey.valueOf(key.toUpperCase()));
    }

    private Map<String, Object> program(AccountId account) throws Exception {
        MvcTestResult program = send("GET", account, "/v1/program", null);
        assertThat(program).hasStatusOk();
        return map(program);
    }

    private MvcTestResult send(String method, AccountId account, String uri, Object body) {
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

    @SuppressWarnings("unchecked")
    private static Map<String, Object> map(Object json) {
        return (Map<String, Object>) json;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> map(MvcTestResult result) throws Exception {
        return JSON.readValue(result.getResponse().getContentAsString(), Map.class);
    }
}
