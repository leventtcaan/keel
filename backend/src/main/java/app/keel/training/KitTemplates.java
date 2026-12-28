package app.keel.training;

import app.keel.engine.ParameterKey;
import app.keel.engine.Parameters;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Predicate;

/**
 * A template's day for somebody without a full gym (K-1583, ADR-288, G1 K-36): a move the kit has stays; one it lacks gives its place
 * and its sets to the kit's first move for the same muscle that is not on the day (for a lat pull, a row: swap_groups, G1 K-77). A
 * compound move is replaced only by a compound one (G6 K-35). With no such move left, the sets go to the day's move for that muscle. A
 * muscle's sets on the day stay within sets_per_session_per_muscle_max (G1 K-10), and a second move is not added for less than
 * sets_per_session_per_muscle_min. A muscle the kit has nothing for is left out, never filled with something else.
 */
final class KitTemplates {

    private KitTemplates() {
    }

    static ProgramTemplates.Day day(ProgramTemplates.Day day, ProgramEquipment kit, ExerciseCatalog catalog, Parameters parameters) {
        int most = parameters.wholeNumber(ParameterKey.SETS_PER_SESSION_PER_MUSCLE_MAX);
        int fewest = parameters.wholeNumber(ParameterKey.SETS_PER_SESSION_PER_MUSCLE_MIN);
        // The places stay the template's: null where a move is still to be found, or none was.
        List<ProgramTemplates.Slot> places = new ArrayList<>();
        day.exercises().forEach(slot -> places.add(catalog.canDo(kit, move(slot, catalog)) ? slot : null));
        for (int i = 0; i < places.size(); i++) {
            if (places.get(i) != null) {
                continue;
            }
            ProgramTemplates.Slot lacking = day.exercises().get(i);
            ExerciseCatalog.Exercise wanted = move(lacking, catalog);
            Optional<String> found = catalog.standIns(wanted.muscles().getFirst()).stream()
                    .filter(m -> catalog.kitMoves(kit, m).stream().anyMatch(fits(wanted))).findFirst();
            if (found.isEmpty()) {
                continue;
            }
            String muscle = found.get();
            int planned = places.stream().filter(slot -> trains(slot, muscle, catalog)).mapToInt(ProgramTemplates.Slot::sets).sum();
            int sets = Math.min(lacking.sets(), most - planned);
            if (sets <= 0) {
                continue;
            }
            Optional<ExerciseCatalog.Exercise> other = catalog.kitMoves(kit, muscle).stream().filter(fits(wanted))
                    .filter(move -> places.stream().noneMatch(slot -> slot != null && slot.exerciseId().equals(move.id()))).findFirst();
            int same = firstFor(places, muscle, catalog);
            if (other.isPresent() && (sets >= fewest || same < 0)) {
                places.set(i, new ProgramTemplates.Slot(other.get().id(), sets));
            } else if (same >= 0) {
                places.set(same, new ProgramTemplates.Slot(places.get(same).exerciseId(), places.get(same).sets() + sets));
            }
        }
        List<ProgramTemplates.Slot> filled = places.stream().filter(Objects::nonNull).toList();
        if (filled.isEmpty()) {
            throw new IllegalArgumentException("Program kits: " + kit + " has no move for the day " + day.key());
        }
        return new ProgramTemplates.Day(day.key(), filled);
    }

    private static Predicate<ExerciseCatalog.Exercise> fits(ExerciseCatalog.Exercise wanted) {
        return move -> wanted.kind() == ExerciseCatalog.Kind.ISOLATION || move.kind() == ExerciseCatalog.Kind.COMPOUND;
    }

    private static int firstFor(List<ProgramTemplates.Slot> places, String muscle, ExerciseCatalog catalog) {
        for (int i = 0; i < places.size(); i++) {
            if (trains(places.get(i), muscle, catalog)) {
                return i;
            }
        }
        return -1;
    }

    private static boolean trains(ProgramTemplates.Slot slot, String muscle, ExerciseCatalog catalog) {
        return slot != null && move(slot, catalog).muscles().getFirst().equals(muscle);
    }

    private static ExerciseCatalog.Exercise move(ProgramTemplates.Slot slot, ExerciseCatalog catalog) {
        return catalog.find(slot.exerciseId()).orElseThrow();
    }
}
