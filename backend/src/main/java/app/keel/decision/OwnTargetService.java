package app.keel.decision;

import app.keel.consent.ConsentGate;
import app.keel.consent.ConsentKind;
import app.keel.shared.AccountId;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;

@Service
class OwnTargetService {

    record DailyTarget(int value, int suggested, boolean own) {
        static DailyTarget of(Integer override, int suggested) {
            return override == null ? new DailyTarget(suggested, suggested, false) : new DailyTarget(override, suggested, true);
        }
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record DailyTargets(DailyTarget calories, DailyTarget protein, DailyTarget steps, int bmrKcal) {
    }

    private final ConsentGate consent;
    private final DecisionService decisions;
    private final CallStore calls;
    private final OwnTargets own;
    private final Clock clock;
    private final OwnTargetLimits limits;

    OwnTargetService(ConsentGate consent, DecisionService decisions, CallStore calls, OwnTargets own, Clock clock, OwnTargetLimits limits) {
        this.limits = limits;
        this.consent = consent;
        this.decisions = decisions;
        this.calls = calls;
        this.own = own;
        this.clock = clock;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    DailyTargets daily(AccountId account) {
        consent.require(account, ConsentKind.HEALTH_DATA);
        return daily(account, decisions.targetInputs(account));
    }

    @Transactional
    DailyTargets edit(AccountId account, JsonNode body) {
        calls.lockTargets(account);
        consent.require(account, ConsentKind.HEALTH_DATA);
        if (body == null || !body.isObject()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED);
        }
        Integer calories = number(body, "targetKcal");
        Integer protein = number(body, "proteinG");
        Integer steps = number(body, "stepsPerDay");
        if (calories == null && protein == null && steps == null) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED);
        }

        validate(calories, limits.kcal());
        validate(protein, limits.proteinG());
        validate(steps, limits.steps());
        var inputs = decisions.targetInputs(account);

        CallStore.Plan plan = calls.plan(account).orElse(null);
        DailyTargets before = daily(account, inputs, plan);
        if (calories != null && before.calories() == null) {
            // No number to start from yet: no plan and no weigh-in for the engine's estimate.
            throw new ApiException(ErrorCode.CONFLICT);
        }
        // The same own number again is no change: the wait is not started again, nothing is kept.
        calories = same(before.calories(), calories) ? null : calories;
        protein = same(before.protein(), protein) ? null : protein;
        steps = same(before.steps(), steps) ? null : steps;
        Instant at = clock.instant();
        if (calories != null) {
            if (plan == null) {
                // Before the first check-in (ADR-110 Ek 2): kept until the first plan starts from it.
                own.saveStartingKcal(account, calories);
            } else {
                replaceCalories(account, plan, inputs.today(), calories);
            }
            own.record(account, at, OwnTargets.Field.CALORIES, before.calories().value(), calories, true);
        }
        if (protein != null || steps != null) {
            own.save(account, new OwnTargets.Values(protein == null ? override(before.protein()) : protein,
                    steps == null ? override(before.steps()) : steps));
        }
        if (protein != null) {
            own.record(account, at, OwnTargets.Field.PROTEIN, before.protein().value(), protein, true);
        }
        if (steps != null) {
            own.record(account, at, OwnTargets.Field.STEPS, before.steps().value(), steps, true);
        }
        return daily(account, inputs);
    }

    @Transactional
    DailyTargets reset(AccountId account, OwnTargets.Field field) {
        calls.lockTargets(account);
        consent.require(account, ConsentKind.HEALTH_DATA);
        CallStore.Plan plan = calls.plan(account).orElse(null);
        var inputs = decisions.targetInputs(account);
        DailyTargets before = daily(account, inputs, plan);
        if (field == OwnTargets.Field.CALORIES && before.calories() == null) {
            throw new ApiException(ErrorCode.CONFLICT);
        }
        DailyTarget target = switch (field) {
            case CALORIES -> before.calories();
            case PROTEIN -> before.protein();
            case STEPS -> before.steps();
        };
        if (!target.own()) {
            return before;
        }
        Instant at = clock.instant();
        switch (field) {
            case CALORIES -> {
                if (plan == null) {
                    own.saveStartingKcal(account, null);
                } else {
                    replaceCalories(account, plan, inputs.today(), target.suggested());
                }
            }
            case PROTEIN -> own.save(account, new OwnTargets.Values(null, override(before.steps())));
            case STEPS -> own.save(account, new OwnTargets.Values(override(before.protein()), null));
        }
        own.record(account, at, field, target.value(), target.suggested(), false);
        return daily(account, inputs);
    }

    private DailyTargets daily(AccountId account, DecisionService.TargetInputs inputs) {
        return daily(account, inputs, calls.plan(account).orElse(null));
    }

    private DailyTargets daily(AccountId account, DecisionService.TargetInputs inputs, CallStore.Plan plan) {
        var values = own.values(account);
        return new DailyTargets(calories(account, plan), DailyTarget.of(values.proteinG(), inputs.proteinG()),
                DailyTarget.of(values.stepsPerDay(), PlanChange.steps(plan, inputs.parameters())), inputs.bmrKcal());
    }

    private DailyTarget calories(AccountId account, CallStore.Plan plan) {
        if (plan == null) {
            // Before the first check-in (ADR-110 Ek 2): the user's number beside the engine's starting estimate; none without a weigh-in.
            return decisions.suggestedStartingKcal(account).map(suggested -> DailyTarget.of(own.startingKcal(account).orElse(null), suggested))
                    .orElse(null);
        }
        if (plan.targetKcal() == null) {
            // A plan begun before any weigh-in (review of #1109): once there is one, the engine's estimate is the suggestion and the user may
            // set their own; the plan takes it, as for any own number.
            return decisions.suggestedStartingKcal(account).map(suggested -> DailyTarget.of(null, suggested)).orElse(null);
        }
        int value = plan.targetKcal();
        List<OwnTargets.Change> changes = own.changes(account, OwnTargets.Field.CALORIES);
        if (changes.isEmpty() || !changes.getLast().own()) {
            return DailyTarget.of(null, value);
        }
        Instant engineAt = calls.planSteps(account).reversed().stream()
                .filter(step -> !Objects.equals(step.before().targetKcal(), step.after().targetKcal()))
                .map(CallStore.PlanStep::appliedAt).findFirst().orElse(Instant.MIN);
        if (engineAt.isAfter(changes.getLast().changedAt())) {
            return DailyTarget.of(null, value);
        }
        int suggested = value;
        for (var change : changes.reversed()) {
            if (!change.own() || engineAt.isAfter(change.changedAt())) {
                break;
            }
            suggested = Objects.requireNonNullElse(change.beforeValue(), suggested);
        }
        return DailyTarget.of(value, suggested);
    }

    private void replaceCalories(AccountId account, CallStore.Plan plan, LocalDate today, int calories) {
        // An account that just moved time zones can still have yesterday's date on its new calendar.
        LocalDate start = today.isBefore(plan.phaseStart()) ? plan.phaseStart() : today;
        calls.replace(account, new CallStore.Plan(plan.phase(), plan.phaseStart(), start, calories, false, plan.stepsPerDay(), plan.miniCutUntil()));
    }

    private static boolean same(DailyTarget target, Integer value) {
        return target != null && value != null && target.own() && target.value() == value;
    }

    private static Integer override(DailyTarget target) {
        return target.own() ? target.value() : null;
    }

    private static Integer number(JsonNode body, String field) {
        JsonNode value = body.get(field);
        if (value == null) {
            return null;
        }
        if (!value.isIntegralNumber() || !value.canConvertToInt()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED);
        }
        return value.intValue();
    }

    private static void validate(Integer value, OwnTargetLimits.Bounds bounds) {
        if (value != null && !bounds.holds(value)) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED);
        }
    }
}
