package app.keel.decision;

import app.keel.consent.ConsentGate;
import app.keel.consent.ConsentKind;
import app.keel.engine.ActivityLevel;
import app.keel.engine.ParameterSet;
import app.keel.engine.Profile;
import app.keel.engine.Sex;
import app.keel.measurement.Measurements;
import app.keel.profile.BodyRules;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import app.keel.shared.RateLimitGroup;
import app.keel.shared.RateLimited;
import app.keel.training.ProgramEquipment;
import app.keel.training.ProgramPreviews;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * The contract's /v1/auth/plan-preview (K-1582, ADR-287): the plan worked out before there is an account. Open and limited per
 * address. It has no store and writes no log line of its own; what fails is logged by SafeLog's type and place (V3).
 */
@RestController
class PlanPreviewController {

    /** Contract PlanPreviewRequest. */
    record PreviewRequest(String timeZone, List<DayOfWeek> trainingDays, ProgramEquipment equipment, Health health) {
    }

    /** Contract PlanPreviewHealth. */
    record Health(String consentTextVersion, Sex sex, Integer birthYear, Integer heightCm, BigDecimal weightKg, ActivityLevel activityLevel) {

        /** Health data stays out of any text made of this (V3), as the engine's Snapshot does. */
        @Override
        public String toString() {
            return "Health[not shown]";
        }
    }

    /** Contract PlanPreview. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record PlanPreview(ProgramPreviews.Workout firstWorkout, StartingTarget startingTarget) {
    }

    private final ProgramPreviews programs;
    private final ConsentGate consent;
    private final BodyRules bodies;
    private final Measurements measurements;
    private final ParameterSet parameters;
    private final Clock clock;

    PlanPreviewController(ProgramPreviews programs, ConsentGate consent, BodyRules bodies, Measurements measurements, ParameterSet parameters,
            Clock clock) {
        this.programs = programs;
        this.consent = consent;
        this.bodies = bodies;
        this.measurements = measurements;
        this.parameters = parameters;
        this.clock = clock;
    }

    @PostMapping("/v1/auth/plan-preview")
    @RateLimited(RateLimitGroup.ANONYMOUS_TELEMETRY)
    PlanPreview preview(@RequestBody PreviewRequest request) {
        Health health = request.health();
        // The consent before anything is read of what it covers (V3).
        if (health != null && !consent.stands(ConsentKind.HEALTH_DATA, health.consentTextVersion())) {
            throw new ApiException(ErrorCode.CONSENT_REQUIRED);
        }
        ZoneId zone = BodyRules.zone(request.timeZone()).orElseThrow(PlanPreviewController::invalid);
        List<DayOfWeek> days = request.trainingDays();
        if ((days == null && health == null) || (days != null && !programs.canPlan(days)) || (health != null && !valid(health, zone))) {
            throw invalid();
        }
        LocalDate today = LocalDate.now(clock.withZone(zone));
        // Without the health answers the parameters are the ones an account without a profile gets (ProgramController.parametersFor).
        Sex sex = health == null ? Sex.MALE : health.sex();
        return new PlanPreview(days == null ? null : programs.firstWorkout(EnumSet.copyOf(days), request.equipment(), sex, today),
                health == null ? null : StartingTarget.ofFirstWeighIn(sex, health.weightKg(), new Profile(today.getYear() - health.birthYear(),
                        health.heightCm()), Optional.ofNullable(health.activityLevel()), today, days == null ? 0 : days.size(), parameters.forSex(sex)));
    }

    private boolean valid(Health health, ZoneId zone) {
        return health.sex() != null && bodies.accepts(health.heightCm(), health.birthYear(), zone) && measurements.couldWeigh(health.weightKg());
    }

    private static ApiException invalid() {
        return new ApiException(ErrorCode.VALIDATION_FAILED);
    }
}
