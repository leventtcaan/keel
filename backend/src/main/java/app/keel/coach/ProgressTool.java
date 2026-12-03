package app.keel.coach;

import app.keel.measurement.WeeklyWeight;
import app.keel.shared.AccountId;
import app.keel.training.TrainingReads;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * get_progress (ADR-277 #4): the weekly trend weight (measurement's open reader: the latest trend kg and its change over the week)
 * and the strength reading (training's: the lifts that got stronger, of those with a line). No date, no daily weigh-in.
 */
@Component
class ProgressTool implements CoachTool {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private final Function<AccountId, Optional<WeeklyWeight.Trend>> weight;
    private final Function<AccountId, TrainingReads.Strength> strength;

    @Autowired
    ProgressTool(WeeklyWeight weight, TrainingReads training) {
        this(weight::now, training::strength);
    }

    ProgressTool(Function<AccountId, Optional<WeeklyWeight.Trend>> weight, Function<AccountId, TrainingReads.Strength> strength) {
        this.weight = weight;
        this.strength = strength;
    }

    @Override
    public String name() {
        return "get_progress";
    }

    @Override
    public String run(AccountId account, String arguments) {
        Map<String, Object> told = new LinkedHashMap<>();
        told.put("weight", weight.apply(account).map(trend -> {
            Map<String, Object> read = new LinkedHashMap<>();
            read.put("kgTrend", trend.kg());
            if (trend.changeKg() != null) {
                read.put("kgChangeOverWeek", trend.changeKg());
            }
            return read;
        }).orElse(null));
        TrainingReads.Strength read = strength.apply(account);
        told.put("strength", Map.of("strongerLifts", read.strongerLifts(), "trackedLifts", read.trackedLifts()));
        return JSON.writeValueAsString(told);
    }
}
