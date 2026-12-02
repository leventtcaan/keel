package app.keel.decision;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.engine.Action;
import app.keel.engine.Confidence;
import app.keel.engine.CopyKey;
import app.keel.engine.Decision;
import app.keel.engine.Reason;
import app.keel.engine.RuleId;
import app.keel.engine.Source;
import app.keel.engine.SourceTag;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Where the next call stands mid-week (K-1453, ADR-252): waiting and on what, or ready; never the call. */
class ReadinessTests {

    private static final LocalDate MONDAY = LocalDate.of(2026, 12, 7);
    private static final Source SOURCE = new Source("arastirma/ham/H1-olcum.md#3.4", SourceTag.LITERATURE);

    @Test
    void aCallThatWouldBeMadeIsReadyAndSaysNothingOfIt() {
        Readiness ready = Readiness.of(new Decision(new Action.AdjustCalories(-150), List.of(new Reason(new RuleId("weight_not_moving"), SOURCE)),
                Confidence.HIGH, MONDAY.plusDays(7), new CopyKey("decision.adjust_calories.x")), MONDAY);

        assertThat(ready.view()).containsOnlyKeys("callOn", "ready").containsEntry("ready", true).containsEntry("callOn", MONDAY);
    }

    @Test
    void aNotYetSaysItsRuleAndItsDay() {
        Readiness waiting = Readiness.of(notYet("observing", MONDAY.plusDays(9)), MONDAY);

        assertThat(waiting.view()).containsEntry("ready", false).containsEntry("waitingOn", "observing").containsEntry("from", MONDAY.plusDays(9));
    }

    @Test
    void whatTheCheckInAsksItselfIsReady() {
        for (String rule : List.of("check_in_needed_training", "check_in_needed_recovery", "check_in_needed_adherence", "cycle_check_needed")) {
            assertThat(Readiness.of(notYet(rule, MONDAY.plusDays(7)), MONDAY).waitingOn()).as(rule).isEmpty();
        }
    }

    private static Decision notYet(String rule, LocalDate review) {
        return new Decision(new Action.NoDecisionYet(), List.of(new Reason(new RuleId(rule), SOURCE)), Confidence.LOW, review,
                new CopyKey("decision.no_decision_yet." + rule));
    }
}
