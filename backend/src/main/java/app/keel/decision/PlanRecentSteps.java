package app.keel.decision;

import app.keel.consent.ConsentGate;
import app.keel.consent.ConsentKind;
import app.keel.measurement.Measurements;
import app.keel.shared.AccountId;
import app.keel.training.RecentSteps;
import java.time.LocalDate;
import java.util.List;
import org.springframework.stereotype.Component;

/**
 * Training's RecentSteps (ADR-200 #1): the step counts measurement keeps, read only with the health data consent (steps are
 * health data); without it, none, and the cardio default stays as ADR-074 has it.
 */
@Component
class PlanRecentSteps implements RecentSteps {

    private final Measurements measurements;
    private final ConsentGate consent;

    PlanRecentSteps(Measurements measurements, ConsentGate consent) {
        this.measurements = measurements;
        this.consent = consent;
    }

    @Override
    public List<Integer> before(AccountId account, LocalDate today, int days) {
        if (days < 1 || !consent.granted(account, ConsentKind.HEALTH_DATA)) {
            return List.of();
        }
        return List.copyOf(measurements.stepsByDay(account, today.minusDays(days), today.minusDays(1)).values());
    }
}
