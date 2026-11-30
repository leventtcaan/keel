package app.keel.training;

import app.keel.shared.AccountId;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The user's own moves (K-424, ADR-035). The first write of a clientId wins (ADR-024). */
@Repository
class CustomExerciseStore {

    /** What a set names it by. */
    static final String PREFIX = "custom:";

    /** {@code muscles}: main first, data/muscles.yaml's names (ADR-180 #5); empty for a move made before 1.0.2. */
    record CustomExercise(UUID id, UUID clientId, String name, ExerciseCatalog.Kind kind, ExerciseCatalog.Load load,
            ExerciseCatalog.Equipment equipment, boolean unilateral, List<String> muscles) {

        String exerciseId() {
            return PREFIX + id;
        }

        /**
         * As the catalog's moves are read by the set rules and, with its muscles, by the engine and Progress (ADR-180 #5): no
         * alternatives, setup or clips of its own.
         */
        ExerciseCatalog.Exercise asExercise() {
            return new ExerciseCatalog.Exercise(exerciseId(), kind, muscles, List.of(), load, equipment, unilateral, List.of(), null, false, null, false, null, false);
        }
    }

    record Stored(CustomExercise move, boolean created) {
    }

    private final JdbcClient jdbc;

    CustomExerciseStore(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    Stored save(AccountId account, UUID clientId, String name, ExerciseCatalog.Kind kind, ExerciseCatalog.Load load, ExerciseCatalog.Equipment equipment,
            boolean unilateral, List<String> muscles) {
        int created = jdbc.sql("""
                insert into training.custom_exercise (id, account_id, client_id, name, kind, load, equipment, unilateral, muscles, created_at)
                values (:id, :account, :client, :name, :kind, :load, :equipment, :unilateral, :muscles, now())
                on conflict (account_id, client_id) do nothing""")
                .param("id", UUID.randomUUID()).param("account", account.value()).param("client", clientId).param("name", name)
                .param("kind", kind.name()).param("load", load.name()).param("equipment", equipment.name()).param("unilateral", unilateral)
                .param("muscles", muscles.toArray(String[]::new)).update();
        CustomExercise move = jdbc.sql("select * from training.custom_exercise where account_id = :account and client_id = :client")
                .param("account", account.value()).param("client", clientId).query((row, n) -> move(row)).single();
        return new Stored(move, created == 1);
    }

    Optional<CustomExercise> findByClient(AccountId account, UUID clientId) {
        return jdbc.sql("select * from training.custom_exercise where account_id = :account and client_id = :client")
                .param("account", account.value()).param("client", clientId).query((row, n) -> move(row)).optional();
    }

    /** The account's own move named by a set's exerciseId ("custom:<uuid>"); empty for anything else. */
    Optional<CustomExercise> find(AccountId account, String exerciseId) {
        if (exerciseId == null || !exerciseId.startsWith(PREFIX)) {
            return Optional.empty();
        }
        UUID id;
        try {
            id = UUID.fromString(exerciseId.substring(PREFIX.length()));
        } catch (IllegalArgumentException notAnId) {
            return Optional.empty();
        }
        return jdbc.sql("select * from training.custom_exercise where account_id = :account and id = :id")
                .param("account", account.value()).param("id", id).query((row, n) -> move(row)).optional();
    }

    /** Every move of the account, by name (case aside); the export too (K-214). */
    List<CustomExercise> all(AccountId account) {
        return jdbc.sql("select * from training.custom_exercise where account_id = :account order by lower(name), name, id")
                .param("account", account.value()).query((row, n) -> move(row)).list();
    }

    /**
     * Muscles given, once, to an own move that names none (K-1384, ADR-180 #5); the move as it stands after, empty when it is
     * not the account's.
     */
    Optional<CustomExercise> giveMuscles(AccountId account, String exerciseId, List<String> muscles) {
        Optional<CustomExercise> move = find(account, exerciseId);
        move.ifPresent(found -> jdbc.sql("update training.custom_exercise set muscles = :muscles where account_id = :account and id = :id and muscles = '{}'")
                .param("muscles", muscles.toArray(String[]::new)).param("account", account.value()).param("id", found.id()).update());
        return move.flatMap(found -> find(account, exerciseId));
    }

    /**
     * The engine's view of the account's moves (ADR-180 #5): the catalog's, and the account's own that name their muscles. An
     * own move made before 1.0.2 names none and is left out, as before: no region, no rule.
     */
    TrainingMoves moves(AccountId account, ExerciseCatalog catalog) {
        return new TrainingMoves(catalog, all(account).stream().filter(move -> !move.muscles().isEmpty())
                .collect(java.util.stream.Collectors.toUnmodifiableMap(CustomExercise::exerciseId, CustomExercise::asExercise)));
    }

    int count(AccountId account) {
        return jdbc.sql("select count(*) from training.custom_exercise where account_id = :account").param("account", account.value())
                .query(Integer.class).single();
    }

    private static CustomExercise move(ResultSet row) throws SQLException {
        return new CustomExercise(row.getObject("id", UUID.class), row.getObject("client_id", UUID.class), row.getString("name"),
                ExerciseCatalog.Kind.valueOf(row.getString("kind")), ExerciseCatalog.Load.valueOf(row.getString("load")),
                ExerciseCatalog.Equipment.valueOf(row.getString("equipment")), row.getBoolean("unilateral"),
                List.of((String[]) row.getArray("muscles").getArray()));
    }
}
