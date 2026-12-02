package app.keel.decision;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.engine.ActionTally;
import app.keel.engine.CheckIn;
import app.keel.engine.Phase;
import app.keel.engine.WeekTally;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;

/** Progress in four signals (K-1454, ADR-253): each from its rule, unknown never counted as a miss, no score. */
class ProgressSignalsTests {

    private static final BigDecimal ON_TRACK = new BigDecimal("0.7");
    private static final LocalDate MONDAY = LocalDate.of(2026, 11, 30);

    @Test
    void aCutGoingDownLiftsHoldingSessionsDoneAndHalfTheFoodDaysIsThreeOfFour() {
        ProgressSignals signals = ProgressSignals.of(Phase.CUT, Optional.of(new WeightChange.Change(new BigDecimal("-0.8"), WeightChange.Direction.DOWN)), false,
                CheckIn.Training.STABLE, Optional.of(week(3, 3, 7, 4, 7, 3)), ON_TRACK);

        assertThat(states(signals)).containsExactly("ON_TRACK", "ON_TRACK", "ON_TRACK", "NOT_YET");
        assertThat(signals.view()).containsEntry("onTrack", 3L).containsEntry("counted", 4L);
    }

    @Test
    void aBulkNeedsTheScaleGoingUpAndDecliningLiftsAreNotYet() {
        ProgressSignals signals = ProgressSignals.of(Phase.BULK, Optional.of(new WeightChange.Change(new BigDecimal("-0.3"), WeightChange.Direction.DOWN)), false,
                CheckIn.Training.DECLINING, Optional.empty(), ON_TRACK);

        assertThat(states(signals)).containsExactly("NOT_YET", "NOT_YET", "UNKNOWN", "UNKNOWN");
        assertThat(signals.view()).containsEntry("onTrack", 0L).containsEntry("counted", 2L);
    }

    @Test
    void aCutFasterThanTheLossCapIsNotOnTrack() {
        ProgressSignals signals = ProgressSignals.of(Phase.CUT, Optional.of(new WeightChange.Change(new BigDecimal("-3.0"), WeightChange.Direction.DOWN)), true,
                CheckIn.Training.STABLE, Optional.empty(), ON_TRACK);

        assertThat(states(signals).getFirst()).isEqualTo("NOT_YET");
    }

    @Test
    void nothingToReadIsUnknownAndNotCounted() {
        ProgressSignals signals = ProgressSignals.of(Phase.CUT, Optional.empty(), false, CheckIn.Training.UNKNOWN,
                Optional.of(week(0, 0, 0, 0, 0, 0)), ON_TRACK);

        assertThat(states(signals)).containsOnly("UNKNOWN");
        assertThat(signals.view()).containsEntry("counted", 0L);
    }

    @Test
    void aPausedWeekSaysNothingOfTrainingOrFood() {
        WeekTally paused = new WeekTally(MONDAY, new ActionTally(3, 0), new ActionTally(7, 0), new ActionTally(7, 0), new ActionTally(4, 0), true);
        ProgressSignals signals = ProgressSignals.of(Phase.CUT, Optional.empty(), false, CheckIn.Training.UNKNOWN, Optional.of(paused), ON_TRACK);

        assertThat(states(signals).subList(2, 4)).containsOnly("UNKNOWN");
    }

    private static WeekTally week(int sessionsPlanned, int sessionsDone, int proteinPlanned, int proteinDone, int stepsPlanned, int stepsDone) {
        return new WeekTally(MONDAY, new ActionTally(sessionsPlanned, sessionsDone), new ActionTally(proteinPlanned, proteinDone),
                new ActionTally(stepsPlanned, stepsDone), new ActionTally(4, 4), false);
    }

    @SuppressWarnings("unchecked")
    private static List<String> states(ProgressSignals signals) {
        return ((List<Map<String, Object>>) signals.view().get("signals")).stream().map(signal -> (String) signal.get("state")).toList();
    }
}
