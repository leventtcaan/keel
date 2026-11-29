package app.keel.decision;

import app.keel.engine.Phase;
import app.keel.profile.Goal;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

/**
 * What a change of goal does to the plan (K-1340, ADR-140; contract DirectionPreview): the phase, the targets and the week's
 * cardio before and after, each said only when it changes. The numbers are the engine's (PlanChange, PlanTargets, the
 * program's cardio); the phone writes them and works none out (U1).
 *
 * @param inForce     the plan's phase now; none without a plan (before the first check-in, or without the health data consent)
 * @param watchDays   the days the scale is watched at maintenance before the first calorie step; on a turn only
 * @param callPassed  this week's call, made for the old direction, can no longer be used once the plan turns
 * @param turnsBack   on today's data the phase gate would turn the new direction back at a weekly call (rule named, U4: no number)
 */
record Direction(Goal goal, Optional<Phase> inForce, Optional<Change<Phase>> phase, Optional<Change<Integer>> targetKcal,
        Optional<Change<Integer>> proteinG, Optional<Change<Integer>> carbsG, Optional<Change<Integer>> fatG,
        Optional<Change<CardioWeek>> cardio, Optional<Integer> watchDays, boolean callPassed, Optional<TurnBack> turnsBack) {

    /** One value before and after; either may be none (no calorie target yet, no cardio). */
    record Change<T>(T before, T after) {

        /** Said only when it changes. */
        static <T> Optional<Change<T>> of(T before, T after) {
            return Objects.equals(before, after) ? Optional.empty() : Optional.of(new Change<>(before, after));
        }
    }

    /** The week's cardio as the program shows it: its length and how many sessions. */
    record CardioWeek(int minutes, int sessionsPerWeek) {

        Map<String, Object> json() {
            return Map.of("minutes", minutes, "sessionsPerWeek", sessionsPerWeek);
        }
    }

    /** The phase the gate would turn to, and the rule's id. */
    record TurnBack(Phase to, String rule) {
    }

    /** Nothing turns: no plan, or a goal whose phase is the plan's. */
    static Direction nothing(Goal goal, Optional<Phase> inForce) {
        return new Direction(goal, inForce, Optional.empty(), Optional.empty(), Optional.empty(), Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(), false, Optional.empty());
    }

    /** Whether the plan turns. */
    boolean turns() {
        return phase.isPresent();
    }

    /** The contract's DirectionPreview; a field that does not change is left out. */
    Map<String, Object> json() {
        Map<String, Object> json = new LinkedHashMap<>();
        json.put("goal", goal.name());
        json.put("planned", inForce.isPresent());
        inForce.ifPresent(now -> json.put("inForce", now.name()));
        phase.ifPresent(change -> json.put("phase", Map.of("before", change.before().name(), "after", change.after().name())));
        targetKcal.ifPresent(change -> json.put("targetKcal", values(change.before(), change.after())));
        proteinG.ifPresent(change -> json.put("proteinG", values(change.before(), change.after())));
        carbsG.ifPresent(change -> json.put("carbsG", values(change.before(), change.after())));
        fatG.ifPresent(change -> json.put("fatG", values(change.before(), change.after())));
        cardio.ifPresent(change -> json.put("cardio", values(json(change.before()), json(change.after()))));
        watchDays.ifPresent(days -> json.put("watchDays", days));
        json.put("callPassed", callPassed);
        turnsBack.ifPresent(turn -> json.put("turnsBack", Map.of("to", turn.to().name(), "rule", turn.rule())));
        return json;
    }

    // A value that is none is left out of its side.
    private static Map<String, Object> values(Object before, Object after) {
        Map<String, Object> json = new LinkedHashMap<>();
        if (before != null) {
            json.put("before", before);
        }
        if (after != null) {
            json.put("after", after);
        }
        return json;
    }

    private static Map<String, Object> json(CardioWeek week) {
        return week == null ? null : week.json();
    }
}
