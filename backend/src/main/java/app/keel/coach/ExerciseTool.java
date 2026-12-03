package app.keel.coach;

import app.keel.shared.AccountId;
import app.keel.training.ExerciseCatalog;
import app.keel.training.TrainingLog;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.BiFunction;
import java.util.function.Function;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * get_exercise (ADR-277 #4): a move of the catalog through training's open readers — how it is loaded, its alternatives, and the
 * working sets of the person's sessions with it over the conversation's own window (coach_history_days, #9), newest session first:
 * load, reps and reps in reserve, no date. A move not in the catalog (the person's own) is none.
 */
@Component
class ExerciseTool implements CoachTool {

    /** What the catalog says of a move: how it is loaded and its alternatives. */
    record Move(ExerciseCatalog.Load load, List<String> alternatives) {
    }

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String NONE = "{\"exercise\":null}";

    private final Function<String, Optional<Move>> catalog;
    private final BiFunction<AccountId, String, List<TrainingLog.WorkSet>> sets;

    @Autowired
    ExerciseTool(ExerciseCatalog catalog, TrainingLog log, CoachLimits limits, Clock clock) {
        this(id -> catalog.find(id).map(move -> new Move(move.load(), move.alternatives())), (account, id) -> {
            Instant now = clock.instant();
            return log.workingSets(account, id, now.minus(Duration.ofDays(limits.historyDays())), now);
        });
    }

    ExerciseTool(Function<String, Optional<Move>> catalog, BiFunction<AccountId, String, List<TrainingLog.WorkSet>> sets) {
        this.catalog = catalog;
        this.sets = sets;
    }

    @Override
    public String name() {
        return "get_exercise";
    }

    @Override
    public String run(AccountId account, String arguments) {
        Optional<String> id = CoachTool.text(arguments, "exerciseId");
        Optional<Move> move = id.flatMap(catalog);
        if (move.isEmpty()) {
            return NONE;
        }
        // A session is a workout: its sets share its start (TrainingLog.WorkSet.at), oldest first as the log reads them.
        Map<Instant, List<Map<String, Object>>> sessions = new LinkedHashMap<>();
        for (TrainingLog.WorkSet set : sets.apply(account, id.get())) {
            Map<String, Object> told = new LinkedHashMap<>();
            if (set.loadKg() != null) {
                told.put("kg", set.loadKg());
            }
            told.put("reps", set.reps());
            if (set.rir() != null) {
                told.put("rir", set.rir());
            }
            sessions.computeIfAbsent(set.at(), start -> new ArrayList<>()).add(told);
        }
        Map<String, Object> told = new LinkedHashMap<>();
        told.put("exercise", id.get());
        told.put("load", move.get().load().name());
        told.put("alternatives", move.get().alternatives());
        told.put("sessions", new ArrayList<>(sessions.values()).reversed());
        return JSON.writeValueAsString(told);
    }
}
