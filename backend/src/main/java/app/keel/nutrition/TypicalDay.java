package app.keel.nutrition;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.stream.Collectors;

/**
 * The recap's food anchor (K-1500, ADR-278 #3), pure: of the days logged in full (at least recap_anchor_min_meals meals), the
 * one whose calories are nearest the median of those days, the more recent on a tie; none with fewer such days than
 * recap_anchor_min_days. Calories only choose the day: what comes out is the meals by name and amount as logged, no calories,
 * grams or protein (ADR-250: eaten calories enter no call, and the recap asks a direction, never an amount).
 */
public final class TypicalDay {

    /** A food as logged: its name and amount (a household measure when it was logged by one). */
    public record Item(String name, BigDecimal quantity, String unit) {
    }

    public record Meal(String slot, List<Item> items) {
    }

    public record Day(LocalDate day, List<Meal> meals) {
    }

    private TypicalDay() {
    }

    static Optional<Day> pick(List<MealStore.Meal> meals, int minMeals, int minDays) {
        Map<LocalDate, List<MealStore.Meal>> full = meals.stream().collect(Collectors.groupingBy(MealStore.Meal::day, TreeMap::new, Collectors.toList()));
        full.values().removeIf(day -> day.size() < minMeals);
        if (full.isEmpty() || full.size() < minDays) {
            return Optional.empty();
        }
        Map<LocalDate, Double> kcal = new TreeMap<>();
        full.forEach((day, logged) -> kcal.put(day, midpoint(logged)));
        double median = median(kcal.values().stream().sorted().toList());
        LocalDate nearest = kcal.entrySet().stream()
                .min(Comparator.<Map.Entry<LocalDate, Double>>comparingDouble(day -> Math.abs(day.getValue() - median))
                        .thenComparing(Map.Entry::getKey, Comparator.reverseOrder()))
                .orElseThrow().getKey();
        return Optional.of(new Day(nearest, shown(full.get(nearest))));
    }

    /** The meals in the order they were eaten, each with the foods it has to show; a meal of quick adds alone is not shown. */
    private static List<Meal> shown(List<MealStore.Meal> day) {
        return day.stream().sorted(Comparator.comparing(MealStore.Meal::eatenAt))
                .map(meal -> new Meal(meal.slot().name(), meal.items().stream().filter(item -> !FoodEstimator.QUICK.equals(item.foodId()))
                        .map(item -> new Item(item.name(), item.amount().quantity(), item.amount().unit())).toList()))
                .filter(meal -> !meal.items().isEmpty()).toList();
    }

    private static double midpoint(List<MealStore.Meal> day) {
        FoodRanges.Range total = FoodRanges.total(day.stream().flatMap(meal -> meal.items().stream()).map(FoodEstimator.EstimatedItem::nutrients).toList()).kcal();
        return (total.low() + total.high()) / 2.0;
    }

    private static double median(List<Double> sorted) {
        int middle = sorted.size() / 2;
        return sorted.size() % 2 == 1 ? sorted.get(middle) : (sorted.get(middle - 1) + sorted.get(middle)) / 2.0;
    }
}
