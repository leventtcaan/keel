package app.keel.decision;

import app.keel.engine.Action;
import app.keel.engine.Decision;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Where the next call stands mid-week (K-1453, ADR-252): the engine run on the data there is now, as of the next check-in day, and
 * nothing of its call said (U2: a preview would ask the user to steer the data). Only whether it waits, and on what: the rule of its
 * "not yet" and the day it names. A "not yet" for an answer the check-in itself asks (training, recovery, adherence, the cycle) is
 * ready: the answers come with the check-in. No LLM, no rule of its own: the engine's thresholds as they are (U1, U14).
 *
 * @param callOn the next check-in day the engine was run for
 * @param waitingOn the "not yet" rule; empty when the call has what it needs
 * @param from the day that "not yet" names (its next review); empty when ready
 */
record Readiness(LocalDate callOn, Optional<String> waitingOn, Optional<LocalDate> from) {

    /** The "not yet"s the check-in answers itself. */
    private static final Set<String> ANSWERED_AT_THE_CHECK_IN = Set.of("check_in_needed_training", "check_in_needed_recovery",
            "check_in_needed_adherence", "cycle_check_needed");

    static Readiness of(Decision call, LocalDate callOn) {
        if (!(call.action() instanceof Action.NoDecisionYet) || call.reasons().isEmpty()) {
            return new Readiness(callOn, Optional.empty(), Optional.empty());
        }
        String rule = call.reasons().getFirst().rule().value();
        if (ANSWERED_AT_THE_CHECK_IN.contains(rule)) {
            return new Readiness(callOn, Optional.empty(), Optional.empty());
        }
        return new Readiness(callOn, Optional.of(rule), Optional.of(call.nextReview()));
    }

    /** The contract's Readiness. */
    Map<String, Object> view() {
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("callOn", callOn);
        view.put("ready", waitingOn.isEmpty());
        waitingOn.ifPresent(rule -> view.put("waitingOn", rule));
        from.ifPresent(day -> view.put("from", day));
        return view;
    }
}
