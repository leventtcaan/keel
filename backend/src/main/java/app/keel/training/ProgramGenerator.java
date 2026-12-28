package app.keel.training;

import app.keel.engine.ParameterKey;
import app.keel.engine.Parameters;
import app.keel.engine.RepRange;
import java.time.DayOfWeek;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

/**
 * A program for the user who has none (K-211, H3 B8, G1 K-22): the template for the number of days they train, its
 * days laid on their weekdays in week order (Monday first), each move with the rep range of its kind (G1 K-21:
 * compound 6-10, isolation 8-12) and the work-set RIR target (G1 K-5). The same days always give the same program.
 */
final class ProgramGenerator {

    record Planned(String exerciseId, int sets, RepRange reps, int targetRir) {
    }

    record PlannedDay(String nameKey, DayOfWeek weekday, List<Planned> exercises) {
    }

    private ProgramGenerator() {
    }

    /** IllegalArgumentException for a number of days no template has (none, or all seven: G1 K-70 wants rest days). */
    static List<PlannedDay> generate(Set<DayOfWeek> trainingDays, ProgramTemplates templates, ExerciseCatalog catalog, Parameters parameters) {
        List<ProgramTemplates.Day> template = templates.forDays(trainingDays.size())
                .orElseThrow(() -> new IllegalArgumentException("No program for " + trainingDays.size() + " training days"));
        int targetRir = parameters.wholeNumber(ParameterKey.TARGET_RIR_MAX);
        List<DayOfWeek> weekdays = new ArrayList<>(new TreeSet<>(trainingDays));
        List<PlannedDay> program = new ArrayList<>();
        for (int i = 0; i < template.size(); i++) {
            ProgramTemplates.Day day = template.get(i);
            program.add(new PlannedDay(day.nameKey(), weekdays.get(i), day.exercises().stream().map(slot -> new Planned(slot.exerciseId(),
                    slot.sets(), range(catalog.find(slot.exerciseId()).orElseThrow(), parameters), targetRir)).toList()));
        }
        return List.copyOf(program);
    }

    /** The rep range of a move: its kind's (G1 K-21); the body cannot be made heavier, so there the reps climb further (H14 B2). */
    static RepRange range(ExerciseCatalog.Exercise move, Parameters parameters) {
        boolean compound = move.kind() == ExerciseCatalog.Kind.COMPOUND;
        return new RepRange(parameters.wholeNumber(compound ? ParameterKey.REP_RANGE_COMPOUND_MIN : ParameterKey.REP_RANGE_ISOLATION_MIN),
                parameters.wholeNumber(move.load() == ExerciseCatalog.Load.BODYWEIGHT ? ParameterKey.REP_RANGE_BODYWEIGHT_MAX
                        : compound ? ParameterKey.REP_RANGE_COMPOUND_MAX : ParameterKey.REP_RANGE_ISOLATION_MAX));
    }

    /**
     * {@code to} in the planned move's place: its sets and range, no target. In a kit's program a range that is the generator's own
     * for the old move becomes its own for the new one (K-1593): a push-up's 6-25 on a dumbbell press would hold its load back until
     * 25 reps, and a swap taken back has the push-up's again. A range the user set stays. In a gym's program nothing changes.
     */
    static ProgramStore.PlannedExercise inPlaceOf(ProgramStore.PlannedExercise planned, String to, ProgramEquipment equipment, ExerciseCatalog catalog,
            Parameters parameters) {
        RepRange kept = new RepRange(planned.repMin(), planned.repMax());
        RepRange range = equipment == null || equipment == ProgramEquipment.FULL_GYM ? kept
                : catalog.find(planned.exerciseId()).filter(old -> range(old, parameters).equals(kept)).flatMap(old -> catalog.find(to))
                        .map(move -> range(move, parameters)).orElse(kept);
        return new ProgramStore.PlannedExercise(to, planned.sets(), range.min(), range.max(), planned.targetRir());
    }
}
