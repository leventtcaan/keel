package app.keel.nutrition;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * The recap's food anchor (K-1500, ADR-278 #3): the user's own fully logged day nearest their usual, its meals by name and
 * amount. Calories only choose the day; what comes out has none (ADR-250).
 */
class TypicalDayTests {

    private static final LocalDate LAST = LocalDate.of(2026, 12, 1);
    private static final int MIN_MEALS = 3;
    private static final int MIN_DAYS = 4;

    private static FoodEstimator.EstimatedItem item(String name, int kcalLow, int kcalHigh) {
        FoodRanges.Range any = new FoodRanges.Range(10, 12);
        return new FoodEstimator.EstimatedItem("food:" + name, name, new FoodEstimator.Amount(BigDecimal.ONE, "slice", FoodEstimator.AmountCertainty.ESTIMATED),
                new FoodRanges.Range(kcalLow, kcalHigh), any, any, any);
    }

    private static MealStore.Meal meal(LocalDate day, MealStore.Slot slot, FoodEstimator.EstimatedItem... items) {
        Instant at = day.atTime(slot.ordinal() * 4 + 8, 0).toInstant(ZoneOffset.UTC);
        return new MealStore.Meal(UUID.randomUUID(), UUID.randomUUID(), at, day, slot, List.of(items));
    }

    /** A day of three meals of {@code kcal} each, its lunch named. */
    private static List<MealStore.Meal> fullDay(LocalDate day, int kcal, String lunch) {
        return List.of(meal(day, MealStore.Slot.BREAKFAST, item("Oats", kcal, kcal)), meal(day, MealStore.Slot.LUNCH, item(lunch, kcal, kcal)),
                meal(day, MealStore.Slot.DINNER, item("Rice", kcal, kcal)));
    }

    @Test
    void theDayNearestTheMedianOfTheFullyLoggedDaysIsTheAnchor() {
        List<MealStore.Meal> meals = new ArrayList<>();
        meals.addAll(fullDay(LAST.minusDays(1), 500, "Soup"));     // 1500
        meals.addAll(fullDay(LAST.minusDays(2), 700, "Pasta"));    // 2100
        meals.addAll(fullDay(LAST.minusDays(3), 600, "Salad"));    // 1800: the median of 1500, 1800, 2100, 2400 is 1950
        meals.addAll(fullDay(LAST.minusDays(4), 800, "Burger"));   // 2400

        TypicalDay.Day anchor = TypicalDay.pick(meals, MIN_MEALS, MIN_DAYS).orElseThrow();

        // 1800 and 2100 are both 150 from 1950: the more recent of the two.
        assertThat(anchor.day()).isEqualTo(LAST.minusDays(2));
        assertThat(anchor.meals()).extracting(TypicalDay.Meal::slot).containsExactly("BREAKFAST", "LUNCH", "DINNER");
        assertThat(anchor.meals().get(1).items()).extracting(TypicalDay.Item::name).containsExactly("Pasta");
    }

    @Test
    void aDayWithFewerMealsIsNotFullAndDoesNotCount() {
        List<MealStore.Meal> meals = new ArrayList<>();
        for (int back = 1; back <= 3; back++) {
            meals.addAll(fullDay(LAST.minusDays(back), 600, "Soup"));
        }
        // Two meals only: a partly logged day, neither the anchor nor one of the days the anchor needs.
        meals.add(meal(LAST.minusDays(4), MealStore.Slot.LUNCH, item("Toast", 600, 600)));
        meals.add(meal(LAST.minusDays(4), MealStore.Slot.DINNER, item("Toast", 600, 600)));

        assertThat(TypicalDay.pick(meals, MIN_MEALS, MIN_DAYS)).isEmpty();

        meals.addAll(fullDay(LAST.minusDays(5), 600, "Soup"));
        assertThat(TypicalDay.pick(meals, MIN_MEALS, MIN_DAYS)).isPresent();
    }

    @Test
    void whatComesOutIsNamesAndAmountsOnlyAndAQuickAddIsNotShown() {
        List<MealStore.Meal> meals = new ArrayList<>();
        for (int back = 1; back <= 4; back++) {
            meals.addAll(fullDay(LAST.minusDays(back), 600, "Soup"));
        }
        FoodRanges.Range any = new FoodRanges.Range(300, 300);
        meals.add(meal(LAST.minusDays(1), MealStore.Slot.SNACK, new FoodEstimator.EstimatedItem(FoodEstimator.QUICK, "Quick add",
                new FoodEstimator.Amount(BigDecimal.ONE, "portion", FoodEstimator.AmountCertainty.ESTIMATED), any, any, any, any)));

        TypicalDay.Day anchor = TypicalDay.pick(meals, MIN_MEALS, MIN_DAYS).orElseThrow();

        assertThat(anchor.day()).isEqualTo(LAST.minusDays(2)); // the quick add made the last day 2100, away from the usual 1800
        assertThat(TypicalDay.Item.class.getRecordComponents()).extracting(component -> component.getName()).containsExactly("name", "quantity", "unit");
        assertThat(anchor.meals().getFirst().items().getFirst()).isEqualTo(new TypicalDay.Item("Oats", BigDecimal.ONE, "slice"));

        TypicalDay.Day last = TypicalDay.pick(meals.stream().filter(meal -> meal.day().equals(LAST.minusDays(1))).toList(), MIN_MEALS, 1).orElseThrow();
        // The meal that is only a quick add has nothing to show, so it is not shown at all.
        assertThat(last.meals()).extracting(TypicalDay.Meal::slot).containsExactly("BREAKFAST", "LUNCH", "DINNER");
    }

    @Test
    void noMealsIsNoAnchor() {
        assertThat(TypicalDay.pick(List.of(), MIN_MEALS, MIN_DAYS)).isEmpty();
    }
}
