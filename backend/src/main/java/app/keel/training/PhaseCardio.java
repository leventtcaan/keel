package app.keel.training;

import app.keel.engine.ActivityLevel;
import app.keel.engine.CardioPrescription;
import app.keel.engine.Parameters;
import app.keel.engine.Phase;
import app.keel.shared.AccountId;
import java.time.DayOfWeek;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Component;

/**
 * The week's cardio on a given phase (K-1293, ADR-101 #4): what the program screen would prescribe if the plan were on
 * {@code phase} — the same reading as its cardio (CardioWeek.prescription: the user's own whatever the phase, ADR-074 #4,
 * else the engine's default for the phase on the training days). Decision asks it for the before and after of a change of
 * direction, so the preview says the cardio the program will show, not a second rule.
 */
@Component
public class PhaseCardio {

    private final CardioStore cardio;
    private final ProgramStore programs;

    PhaseCardio(CardioStore cardio, ProgramStore programs) {
        this.cardio = cardio;
        this.programs = programs;
    }

    /** The week's cardio on {@code phase}; empty when there is none (no own cardio, no training days). */
    public Optional<CardioPrescription> on(AccountId account, Phase phase, Set<DayOfWeek> profileDays, Optional<ActivityLevel> activity, Parameters parameters) {
        Set<DayOfWeek> days = programs.current(account).map(program -> CardioWeek.trainingDays(program, profileDays)).orElse(Set.copyOf(profileDays));
        return CardioWeek.prescription(cardio.userPlan(account), Optional.of(phase), days, activity, parameters);
    }
}
