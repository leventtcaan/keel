package app.keel.training;

import app.keel.engine.ParameterSet;
import app.keel.engine.RepRange;
import app.keel.engine.Sex;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import org.springframework.stereotype.Service;

/**
 * The program somebody would get, before there is an account to keep it for (K-1582, ADR-287): the generator POST
 * /v1/program/generate runs, on the same templates and parameters. Nothing is stored; it has no store.
 */
@Service
public class ProgramPreviews {

    /** Contract PreviewExercise. */
    public record Move(String exerciseId, int sets, RepRange reps, int targetRir) {
    }

    /** Contract PreviewWorkout. */
    public record Workout(String nameKey, LocalDate date, List<Move> exercises) {
    }

    private final ProgramTemplates templates;
    private final ExerciseCatalog catalog;
    private final ParameterSet parameters;

    ProgramPreviews(ProgramTemplates templates, ExerciseCatalog catalog, ParameterSet parameters) {
        this.templates = templates;
        this.catalog = catalog;
        this.parameters = parameters;
    }

    /** Whether there is a program for the days: at least one, each once. */
    public boolean canPlan(List<DayOfWeek> days) {
        return days.stream().noneMatch(Objects::isNull) && Set.copyOf(days).size() == days.size() && templates.forDays(days.size()).isPresent();
    }

    /** The program's session on the first of {@code days} from {@code today} on (today's, if it is one); {@code equipment} null is a full gym. */
    public Workout firstWorkout(Set<DayOfWeek> days, ProgramEquipment equipment, Sex sex, LocalDate today) {
        LocalDate first = today.datesUntil(today.plusWeeks(1)).filter(day -> days.contains(day.getDayOfWeek())).findFirst().orElseThrow();
        ProgramGenerator.PlannedDay planned = ProgramGenerator.generate(days, templates.with(equipment), catalog, parameters.forSex(sex)).stream()
                .filter(day -> day.weekday() == first.getDayOfWeek()).findFirst().orElseThrow();
        return new Workout(planned.nameKey(), first, planned.exercises().stream()
                .map(move -> new Move(move.exerciseId(), move.sets(), move.reps(), move.targetRir())).toList());
    }
}
