package app.keel.decision;

import app.keel.engine.ActivityLevel;
import app.keel.engine.InitialTarget;
import app.keel.engine.ParameterKey;
import app.keel.engine.Parameters;
import app.keel.engine.Phase;
import app.keel.engine.Profile;
import app.keel.engine.Sex;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;

/**
 * Contract StartingTarget (K-989, ADR-072 #6): where the plan's calories start before the first call — the first plan's
 * target, one number (U5: a target may be); the maintenance estimate it comes from, a range (U5); and how many days the
 * scale watches it before a calorie call (maintenance_observation_days, G2 K-8: observation beats the formula). Since
 * K-1017 the first day's other two targets too: the protein grams and the daily steps the first call plans — read off the
 * same PlanTargets the plan's targets are (U1: the phone multiplies nothing, one source).
 */
record StartingTarget(int targetKcal, Range maintenanceKcal, int observationDays, int proteinG, int stepsPerDay) {

    /** Contract KcalRange. */
    record Range(int low, int high) {
    }

    /**
     * The first plan as the first call would start it, the estimate its target comes from, the targets that plan has at the
     * user's bodyweight (protein, steps) and the parameters for the user's sex.
     */
    static StartingTarget of(CallStore.Plan first, InitialTarget.Estimate estimate, PlanTargets targets, Parameters parameters) {
        return new StartingTarget(first.targetKcal(), new Range(estimate.lowKcal(), estimate.highKcal()),
                parameters.wholeNumber(ParameterKey.MAINTENANCE_OBSERVATION_DAYS), targets.proteinG(), targets.stepsPerDay());
    }

    /**
     * What the first call would start somebody with who has one weigh-in and nothing else yet (K-1582): the engine's estimate and
     * the plan's own split of it. The phase and the day the plan starts on move none of these numbers: every plan starts at
     * maintenance (K-114), so no floor of the calorie ladder is in play.
     */
    static StartingTarget ofFirstWeighIn(Sex sex, BigDecimal kg, Profile body, Optional<ActivityLevel> activity, LocalDate today, int sessionsPerWeek,
            Parameters parameters) {
        InitialTarget.Estimate estimate = InitialTarget.estimate(sex, kg, body, activity, parameters);
        CallStore.Plan first = new CallStore.Plan(Phase.CUT, today, today, estimate.maintenanceKcal(), true, null);
        PlanTargets targets = PlanTargets.of(first, kg, sex, body.ageYears(), sessionsPerWeek, parameters).orElseThrow();
        return of(first, estimate, targets, parameters);
    }
}
