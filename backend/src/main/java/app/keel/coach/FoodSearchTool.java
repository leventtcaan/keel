package app.keel.coach;

import app.keel.nutrition.FoodFinder;
import app.keel.shared.AccountId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * search_food (ADR-277 #4): foods by name through nutrition's open finder, the meal parse's few candidates at most
 * (keel.coach.meal.candidates) — each its id and name only. No nutrition goes out: a number of kcal or protein comes from the database
 * when a meal is logged, never from the model (#6, U1).
 */
@Component
class FoodSearchTool implements CoachTool {

    /** Foods whose name holds the words, best first, at most {@code limit} (FoodFinder.find). */
    @FunctionalInterface
    interface Finder {
        List<FoodFinder.FoodMatch> find(String words, int limit);
    }

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private final Finder finder;
    private final int limit;

    @Autowired
    FoodSearchTool(FoodFinder finder, MealProperties meal) {
        this(finder::find, meal.candidates());
    }

    FoodSearchTool(Finder finder, int limit) {
        this.finder = finder;
        this.limit = limit;
    }

    @Override
    public String name() {
        return "search_food";
    }

    @Override
    public String run(AccountId account, String arguments) {
        List<Map<String, String>> foods = CoachTool.text(arguments, "query").map(query -> finder.find(query, limit)).orElse(List.of()).stream()
                .map(food -> {
                    Map<String, String> told = new LinkedHashMap<>();
                    told.put("id", food.id());
                    told.put("name", food.name());
                    return told;
                }).toList();
        return JSON.writeValueAsString(Map.of("foods", foods));
    }
}
