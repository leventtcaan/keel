package app.keel.coach;

import app.keel.shared.AccountId;
import app.keel.training.TrainingReads;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * get_today_plan (ADR-277 #4): today's session as the program screen shows it (training's open reader) — each move, this week's sets
 * by the rep range, the reps in reserve, the next target where there is one and its swap options. No program: none; a day
 * without a session: no moves.
 */
@Component
class TodayPlanTool implements CoachTool {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private final Function<AccountId, Optional<List<TrainingReads.PlannedMove>>> today;

    @Autowired
    TodayPlanTool(TrainingReads training) {
        this(training::today);
    }

    TodayPlanTool(Function<AccountId, Optional<List<TrainingReads.PlannedMove>>> today) {
        this.today = today;
    }

    @Override
    public String name() {
        return "get_today_plan";
    }

    @Override
    public String run(AccountId account, String arguments) {
        List<Map<String, Object>> moves = today.apply(account).map(planned -> planned.stream().map(move -> {
            Map<String, Object> told = new LinkedHashMap<>();
            told.put("exerciseId", move.exerciseId());
            told.put("sets", move.sets());
            told.put("repsMin", move.repsMin());
            told.put("repsMax", move.repsMax());
            told.put("targetRir", move.targetRir());
            if (move.nextLoadKg() != null) {
                told.put("kgNext", move.nextLoadKg());
            }
            if (move.nextReps() != null) {
                told.put("repsNext", move.nextReps());
            }
            told.put("swapOptions", move.swapOptions());
            return told;
        }).toList()).orElse(null);
        Map<String, Object> told = new LinkedHashMap<>();
        told.put("moves", moves);
        return JSON.writeValueAsString(told);
    }
}
