package app.keel.decision;

import com.fasterxml.jackson.annotation.JsonInclude;
import app.keel.engine.MacroResult;
import app.keel.engine.MacroTargets;
import app.keel.engine.Parameters;
import app.keel.engine.Sex;
import java.math.BigDecimal;
import java.util.Optional;

/**
 * Contract Targets: what the user follows today, each a plan number set by calls (K-216, ADR-020 L-13). The macros are
 * the engine's split of the calorie target at today's bodyweight (K-108); protein does not depend on calories, so it is
 * always there with a calorie target. When no split fits the target, carbs and fat are left out. Training sessions are
 * the program's days, or the profile's without a program (PlannedSessions, K-530). Before the first estimate a user-set
 * protein target can still be present ({@link #withoutCalories}).
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
record PlanTargets(Integer targetKcal, Integer proteinG, Integer carbsG, Integer fatG, int stepsPerDay, int trainingSessionsPerWeek) {

    /** What is known before the first estimate: the steps and the training sessions (a training call applied, K-217). */
    static PlanTargets withoutCalories(CallStore.Plan plan, int trainingSessionsPerWeek, Parameters parameters, OwnTargets.Values own) {
        return new PlanTargets(null, own.proteinG(), null, null, own.steps(plan, parameters), trainingSessionsPerWeek);
    }

    /** Empty before the first estimate. */
    static Optional<PlanTargets> of(CallStore.Plan plan, BigDecimal bodyweightKg, Sex sex, int ageYears, int trainingSessionsPerWeek,
            Parameters parameters) {
        return of(plan, bodyweightKg, sex, ageYears, trainingSessionsPerWeek, parameters, OwnTargets.Values.NONE);
    }

    static Optional<PlanTargets> of(CallStore.Plan plan, BigDecimal bodyweightKg, Sex sex, int ageYears, int trainingSessionsPerWeek,
            Parameters parameters, OwnTargets.Values own) {
        if (plan.targetKcal() == null) {
            return Optional.empty();
        }
        int steps = own.steps(plan, parameters);
        int suggestedProtein = MacroTargets.proteinG(bodyweightKg, sex, ageYears, parameters);
        int protein = own.proteinG() == null ? suggestedProtein : own.proteinG();
        // Keep the energy left for carbs and fat identical to the plan after accounting for the chosen protein.
        int kcalForSuggestedProtein = plan.targetKcal() + (suggestedProtein - protein) * MacroTargets.KCAL_PER_G_PROTEIN;
        if (kcalForSuggestedProtein > 0
                && MacroTargets.forTarget(kcalForSuggestedProtein, bodyweightKg, sex, ageYears, parameters) instanceof MacroResult.Split(var macros)) {
            return Optional.of(new PlanTargets(plan.targetKcal(), protein, macros.carbsG(), macros.fatG(), steps, trainingSessionsPerWeek));
        }
        return Optional.of(new PlanTargets(plan.targetKcal(), protein, null, null, steps, trainingSessionsPerWeek));
    }
}
