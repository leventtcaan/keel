package app.keel.training;

import java.util.Map;
import java.util.Optional;

/**
 * A move as the engine and Progress read it (ADR-180 #5): the catalog's, or the account's own move that names its muscles. Its
 * kind, its main muscle's region and its load model are all the rules read of a move (NextTargets, SessionTable,
 * ProgressSummary), so an own move with muscles takes the same sourced rules (G6 K-33) as a catalog move; it has no
 * alternatives, setup or clips (U14).
 */
record TrainingMoves(ExerciseCatalog catalog, Map<String, ExerciseCatalog.Exercise> own) {

    /** Only the catalog: an account with no own move, and a test's. */
    static TrainingMoves of(ExerciseCatalog catalog) {
        return new TrainingMoves(catalog, Map.of());
    }

    Optional<ExerciseCatalog.Exercise> find(String exerciseId) {
        return catalog.find(exerciseId).or(() -> Optional.ofNullable(exerciseId).map(own::get));
    }
}
