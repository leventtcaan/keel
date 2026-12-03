package app.keel.coach;

import app.keel.nutrition.FoodDay;
import app.keel.shared.AccountId;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * get_food_day (ADR-277 #4): today's food budget through nutrition's open reader — the targets, what was eaten and what is left, in
 * kcal and protein grams, the single numbers the food page shows (ADR-090 #5). No meal, no food, no time. No target yet: none.
 */
@Component
class FoodDayTool implements CoachTool {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private final Function<AccountId, Optional<FoodDay.Today>> today;

    @Autowired
    FoodDayTool(FoodDay day) {
        this(day::today);
    }

    FoodDayTool(Function<AccountId, Optional<FoodDay.Today>> today) {
        this.today = today;
    }

    @Override
    public String name() {
        return "get_food_day";
    }

    @Override
    public String run(AccountId account, String arguments) {
        Map<String, Object> told = new LinkedHashMap<>();
        told.put("today", today.apply(account).map(day -> {
            Map<String, Object> read = new LinkedHashMap<>();
            read.put("kcalTarget", day.targetKcal());
            read.put("kcalEaten", day.eatenKcal());
            read.put("kcalLeft", day.leftKcal());
            read.put("proteinGTarget", day.targetProteinG());
            read.put("proteinGEaten", day.eatenProteinG());
            read.put("proteinGLeft", day.leftProteinG());
            return read;
        }).orElse(null));
        return JSON.writeValueAsString(told);
    }
}
