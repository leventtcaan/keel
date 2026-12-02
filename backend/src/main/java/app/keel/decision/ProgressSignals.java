package app.keel.decision;

import app.keel.engine.CheckIn;
import app.keel.engine.Phase;
import app.keel.engine.WeekTally;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Progress in four signals (K-1454, ADR-253): how many are on track, each from a rule that already has its source; no score out of ten
 * (ADR-253: equal weights would be a choice of their own, U14), no sleep or HRV (not read, ADR-098 #4).
 * <ul>
 *   <li><b>weight</b>: the trend over the decision window moves the way the phase asks (a cut down, a bulk up), a cut no faster than the
 *       weekly loss cap (G2 K-17);</li>
 *   <li><b>strength</b>: the set log reads the compound lifts improving or holding (H3 B15, G2's tree); declining is not on track;</li>
 *   <li><b>training</b>: last whole week's sessions done over planned at on_track_min_ratio (G2 K-60);</li>
 *   <li><b>nutrition</b>: last whole week's protein and step days done over planned at the same ratio (ADR-020 L-6).</li>
 * </ul>
 * A signal with nothing to read (no weigh-ins on both ends, a log too thin, nothing planned, a paused week) is UNKNOWN and not counted:
 * "3 of 3" is said, never a missing signal as a miss (U7).
 */
record ProgressSignals(List<Signal> signals) {

    enum State { ON_TRACK, NOT_YET, UNKNOWN }

    record Signal(String kind, State state) {
    }

    /** {@code tooFast}: down faster than the weekly loss cap (G2 K-17): never on track. */
    static ProgressSignals of(Phase phase, Optional<WeightChange.Change> windowChange, boolean tooFast, CheckIn.Training strength,
            Optional<WeekTally> lastWeek, BigDecimal onTrack) {
        List<Signal> signals = new ArrayList<>();
        signals.add(new Signal("weight", windowChange.map(change -> towardThePhase(phase, change) && !tooFast ? State.ON_TRACK : State.NOT_YET)
                .orElse(State.UNKNOWN)));
        signals.add(new Signal("strength", switch (strength) {
            case IMPROVING, STABLE -> State.ON_TRACK;
            case DECLINING -> State.NOT_YET;
            default -> State.UNKNOWN;
        }));
        Optional<WeekTally> counted = lastWeek.filter(week -> !week.paused());
        signals.add(new Signal("training", counted.map(week -> ratio(week.training().done(), week.training().planned(), onTrack)).orElse(State.UNKNOWN)));
        signals.add(new Signal("nutrition", counted.map(week -> ratio(week.protein().done() + week.steps().done(),
                week.protein().planned() + week.steps().planned(), onTrack)).orElse(State.UNKNOWN)));
        return new ProgressSignals(List.copyOf(signals));
    }

    private static boolean towardThePhase(Phase phase, WeightChange.Change change) {
        return switch (phase) {
            case CUT -> change.direction() == WeightChange.Direction.DOWN;
            case BULK -> change.direction() == WeightChange.Direction.UP;
        };
    }

    private static State ratio(int done, int planned, BigDecimal onTrack) {
        if (planned <= 0) {
            return State.UNKNOWN;
        }
        return BigDecimal.valueOf(Math.min(done, planned)).compareTo(onTrack.multiply(BigDecimal.valueOf(planned))) >= 0 ? State.ON_TRACK : State.NOT_YET;
    }

    Map<String, Object> view() {
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("onTrack", signals.stream().filter(signal -> signal.state() == State.ON_TRACK).count());
        view.put("counted", signals.stream().filter(signal -> signal.state() != State.UNKNOWN).count());
        view.put("signals", signals.stream().map(signal -> Map.of("kind", signal.kind(), "state", signal.state().name())).toList());
        return view;
    }
}
