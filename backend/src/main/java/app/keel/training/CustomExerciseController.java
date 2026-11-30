package app.keel.training;

import app.keel.shared.AccountId;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * The contract's /v1/custom-exercises (K-424, ADR-035): a move the catalog does not have, with what the engine needs of a
 * move asked of the user (L3 §1 #10). Training data: no consent gate (ADR-026).
 */
@RestController
@EnableConfigurationProperties(CustomExerciseController.Limits.class)
class CustomExerciseController {

    /** keel.training.custom-exercise: a name's length in code points, and how many a user keeps. */
    @ConfigurationProperties("keel.training.custom-exercise")
    record Limits(int maxName, int maxCount) {
    }

    /** {@code muscles}: optional (an app before 1.0.2 sends none), main first (ADR-180 #5). */
    record NewCustomExercise(UUID clientId, String name, ExerciseCatalog.Kind kind, ExerciseCatalog.Load load, ExerciseCatalog.Equipment equipment,
            Boolean unilateral, List<String> muscles) {
    }

    /** Contract CustomExercise. */
    record CustomExercise(String id, UUID clientId, String name, ExerciseCatalog.Kind kind, ExerciseCatalog.Load load,
            ExerciseCatalog.Equipment equipment, boolean unilateral, List<String> muscles) {

        static CustomExercise of(CustomExerciseStore.CustomExercise move) {
            return new CustomExercise(move.exerciseId(), move.clientId(), move.name(), move.kind(), move.load(), move.equipment(), move.unilateral(),
                    move.muscles());
        }
    }

    /** As many muscles as a catalog move names at most (data/exercises: four). */
    private static final int MAX_MUSCLES = 4;

    private final CustomExerciseStore store;
    private final Limits limits;
    private final ExerciseCatalog catalog;

    CustomExerciseController(CustomExerciseStore store, Limits limits, ExerciseCatalog catalog) {
        this.store = store;
        this.limits = limits;
        this.catalog = catalog;
    }

    @PostMapping("/v1/custom-exercises")
    ResponseEntity<CustomExercise> save(AccountId account, @RequestBody NewCustomExercise move) {
        String name = move.name() == null ? "" : move.name().strip();
        int length = name.codePointCount(0, name.length());
        require(move.clientId() != null && length >= 1 && length <= limits.maxName() && name.indexOf('\u0000') < 0 && move.kind() != null
                && move.load() != null && move.equipment() != null && move.unilateral() != null
                // As in the catalog: bodyweight equipment goes with a bodyweight load, and only with one.
                && (move.equipment() == ExerciseCatalog.Equipment.BODYWEIGHT) == (move.load() != ExerciseCatalog.Load.EXTERNAL));
        // The catalog's muscle names, each once (ADR-180 #5): a muscle the vocabulary lacks would have no region to read.
        List<String> muscles = move.muscles() == null ? List.of() : move.muscles();
        require(muscles.size() <= MAX_MUSCLES && muscles.stream().allMatch(muscle -> muscle != null && catalog.isMuscle(muscle))
                && Set.copyOf(muscles).size() == muscles.size());
        // A replay answers with what was stored (ADR-024), whatever the limit says now.
        Optional<CustomExerciseStore.CustomExercise> replayed = store.findByClient(account, move.clientId());
        if (replayed.isPresent()) {
            return ResponseEntity.ok(CustomExercise.of(replayed.get()));
        }
        require(store.count(account) < limits.maxCount());
        CustomExerciseStore.Stored stored = store.save(account, move.clientId(), name, move.kind(), move.load(), move.equipment(), move.unilateral(),
                muscles);
        return ResponseEntity.status(stored.created() ? HttpStatus.CREATED : HttpStatus.OK).body(CustomExercise.of(stored.move()));
    }

    record Muscles(List<String> muscles) {
    }

    /**
     * The contract's PUT /v1/custom-exercises/{exerciseId}/muscles (K-1384): once, to a move that names none; the same muscles
     * again answer as stored (a retry); other muscles for a move that has its own are refused.
     */
    @PutMapping("/v1/custom-exercises/{exerciseId}/muscles")
    CustomExercise giveMuscles(AccountId account, @PathVariable String exerciseId, @RequestBody Muscles body) {
        List<String> muscles = body.muscles() == null ? List.of() : body.muscles();
        require(!muscles.isEmpty() && muscles.size() <= MAX_MUSCLES && muscles.stream().allMatch(muscle -> muscle != null && catalog.isMuscle(muscle))
                && Set.copyOf(muscles).size() == muscles.size());
        CustomExerciseStore.CustomExercise move = store.giveMuscles(account, exerciseId, muscles).orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND));
        require(move.muscles().equals(muscles));
        return CustomExercise.of(move);
    }

    @GetMapping("/v1/custom-exercises")
    List<CustomExercise> all(AccountId account) {
        return store.all(account).stream().map(CustomExercise::of).toList();
    }

    private static void require(boolean valid) {
        if (!valid) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED);
        }
    }
}
