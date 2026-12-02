package app.keel.decision;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.engine.SafetyHold;
import app.keel.engine.SafetyNet;
import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.yaml.snakeyaml.Yaml;

/**
 * Which calls the free account may keep and which the subscription holds back (ADR-091 Ek 1, K-1201): a full call is one
 * made on a decision window that was read; the safety net and the cycle question are never held, nor do they spend the
 * free allowance (U6).
 */
class FreeCallsTests {

    private static final Map<String, Object> ORDINARY = call("ADJUST_CALORIES", "calorie_ladder_step");

    @Test
    void theAllowanceIsAParameterFromTheQuotaFile() throws IOException {
        try (InputStream in = new ClassPathResource("data/parameters/quota.yaml").getInputStream()) {
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> parameters = (List<Map<String, Object>>) new Yaml().<Map<String, Object>>load(in).get("parameters");
            Map<String, Object> free = parameters.stream().filter(parameter -> "free_full_calls".equals(parameter.get("key"))).findFirst().orElseThrow();

            assertThat(FreeCalls.fromClasspath().allowance()).isEqualTo(free.get("value")).isEqualTo(1);
            assertThat(free).containsKeys("unit", "tag", "source", "note").containsEntry("tag", "urun");
        }
    }

    @Test
    void aCallIsFullWhenTheDecisionWindowWasRead() {
        assertThat(FreeCalls.full(true, ORDINARY)).isTrue();
        // The first week's training call, "observing", "window not full", "data insufficient": the spine never ran.
        assertThat(FreeCalls.full(false, ORDINARY)).isFalse();
    }

    @Test
    void theSafetyNetAndTheCycleQuestionAreNeverFull() {
        for (var rule : SafetyNet.RULES) {
            assertThat(FreeCalls.full(true, call("INCREASE_CALORIES", rule.value()))).as(rule.value()).isFalse();
        }
        assertThat(FreeCalls.full(true, Map.of("action", Map.of("type", "CHANGE_PHASE", "to", "BULK"), "safety", true, "reasons", List.of()))).isFalse();
        assertThat(FreeCalls.full(true, call("NO_DECISION_YET", SafetyHold.CYCLE_CHECK_NEEDED.value()))).isFalse();
    }

    @Test
    void theCallsThatTakeLoadOffAreNeverFullSoNeverHeldNorSpendTheFreeCall() {
        // ADR-091 Ek 1 (needs Levent's nod): a fatigued user is not denied a deload or a week off.
        for (String type : List.of("DELOAD", "FULL_REST_WEEK", "STOP_LOAD_INCREASE", "FIX_RECOVERY")) {
            assertThat(FreeCalls.full(true, call(type, "deload_ladder"))).as(type).isFalse();
        }
        assertThat(FreeCalls.full(true, call("INCREASE_CALORIES", "calorie_ladder_step"))).isTrue();
    }

    @Test
    void aSafetyCallPastTheAllowanceOfAnAccountWithoutTheSubscriptionIsNotHeldBack() {
        // The path checkIn takes: full(...) feeds heldBack(...). U6: the safety net is always applied, whatever the account has used.
        FreeCalls free = new FreeCalls(1);
        for (var rule : SafetyNet.RULES) {
            boolean full = FreeCalls.full(true, call("INCREASE_CALORIES", rule.value()));
            assertThat(free.heldBack(true, full, 7, false)).as(rule.value()).isFalse();
        }
        boolean cycle = FreeCalls.full(true, call("NO_DECISION_YET", SafetyHold.CYCLE_CHECK_NEEDED.value()));
        assertThat(free.heldBack(true, cycle, 7, false)).isFalse();
    }

    @Test
    void theFirstFullCallIsFreeTheNextOnesWaitForTheSubscription() {
        FreeCalls free = new FreeCalls(1);

        assertThat(free.heldBack(true, true, 0, false)).as("the first full call").isFalse();
        assertThat(free.heldBack(true, true, 1, false)).as("the second").isTrue();
        assertThat(free.heldBack(true, true, 5, false)).as("the sixth").isTrue();
    }

    @Test
    void anAccountWithTheSubscriptionIsNeverHeldBack() {
        assertThat(new FreeCalls(1).heldBack(true, true, 3, true)).isFalse();
    }

    @Test
    void aCallThatIsNotFullIsNeverHeldBack() {
        assertThat(new FreeCalls(1).heldBack(true, false, 9, false)).isFalse();
    }

    @Test
    void aPhoneThatCannotShowALockedCallIsNeverHeldBackButItsFullCallsCount() {
        FreeCalls free = new FreeCalls(1);

        assertThat(free.heldBack(false, true, 9, false)).isFalse();
        assertThat(free.heldBack(true, true, 1, false)).as("the same account on a newer phone").isTrue();
    }

    @Test
    void theAllowanceIsWhateverTheParameterSays() {
        assertThat(new FreeCalls(0).heldBack(true, true, 0, false)).isTrue();
        assertThat(new FreeCalls(3).heldBack(true, true, 2, false)).isFalse();
        assertThat(new FreeCalls(3).heldBack(true, true, 3, false)).isTrue();
    }

    /**
     * Every reason a "not yet" is made with, read window or not (WeeklySpine, DecisionPipeline, CalorieLadder, DataSufficiency,
     * InitialTarget, StateMode, SafetyHold): none is a recommendation, so none is full (ADR-091 Ek 8).
     */
    private static final List<String> NOT_YET_REASONS = List.of("fat_estimate_needed", "profile_needed", "plan_target_needed",
            "data_insufficient", "no_training_this_week", "wait_one_more_week", "check_in_needed_training", "check_in_needed_recovery",
            "check_in_needed_adherence", "calorie_change_too_soon", "window_not_full", "observing", "declared_context",
            SafetyHold.CYCLE_CHECK_NEEDED.value());

    @Test
    void aNotYetIsNeverFullWhateverItsReasonEvenOnAReadWindow() {
        for (String reason : NOT_YET_REASONS) {
            assertThat(FreeCalls.full(true, call("NO_DECISION_YET", reason))).as(reason).isFalse();
            assertThat(FreeCalls.full(false, call("NO_DECISION_YET", reason))).as(reason).isFalse();
        }
    }

    @Test
    void aNotYetSpendsNothingSoTheFirstRealCallAfterItIsFreeAndOpen() {
        FreeCalls free = new FreeCalls(1);
        for (String reason : NOT_YET_REASONS) {
            long used = 0;
            FreeCalls.Use notYet = free.use(true, true, call("NO_DECISION_YET", reason), used, false);
            assertThat(notYet).as(reason).isEqualTo(new FreeCalls.Use(false, false));
            used += notYet.spends() ? 1 : 0;

            FreeCalls.Use real = free.use(true, true, ORDINARY, used, false);
            assertThat(real).as("the real call after " + reason).isEqualTo(new FreeCalls.Use(true, false));
        }
    }

    @Test
    void aNotYetAfterTheFreeCallIsUsedUpIsNeverHeldBack() {
        FreeCalls free = new FreeCalls(1);
        for (String reason : NOT_YET_REASONS) {
            assertThat(free.use(true, true, call("NO_DECISION_YET", reason), 1, false)).as(reason).isEqualTo(new FreeCalls.Use(false, false));
            assertThat(free.use(true, true, call("NO_DECISION_YET", reason), 7, false)).as(reason).isEqualTo(new FreeCalls.Use(false, false));
        }
        assertThat(free.use(true, true, ORDINARY, 1, false)).as("a real call past the allowance").isEqualTo(new FreeCalls.Use(true, true));
    }

    @Test
    void theUseOfACallIsWhatFullAndHeldBackSay() {
        FreeCalls free = new FreeCalls(1);

        assertThat(free.use(true, false, ORDINARY, 3, false)).as("window not read").isEqualTo(new FreeCalls.Use(false, false));
        assertThat(free.use(false, true, ORDINARY, 3, false)).as("a phone that cannot show a lock").isEqualTo(new FreeCalls.Use(true, false));
        assertThat(free.use(true, true, ORDINARY, 3, true)).as("subscribed").isEqualTo(new FreeCalls.Use(true, false));
    }

    private static Map<String, Object> call(String type, String... rules) {
        return Map.of("action", Map.of("type", type), "reasons", java.util.Arrays.stream(rules)
                .map(rule -> Map.of("rule", rule, "source", Map.of("reference", "arastirma/x.md#1", "tag", "LITERATURE"))).toList());
    }
}
