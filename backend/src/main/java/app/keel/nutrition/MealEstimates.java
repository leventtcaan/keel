package app.keel.nutrition;

import app.keel.shared.AccountId;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;

/**
 * What a meal the coach drafted holds, for another module (ADR-277 #3, #6, #10: the coach's draft_meal): the estimate
 * POST /v1/food-estimates answers — the database's ranges (U1, U5), nothing stored — and the unit a person's measure word names for a
 * food. A meal the estimate refuses is none: the person picks it on the meal screen.
 */
@Service
public class MealEstimates {

    /** A food and how much of it, as the contract's ItemRequest sends it: {@code unit} is one the food takes. */
    public record Item(String foodId, BigDecimal quantity, String unit) {
    }

    /** A range of the estimate (U5): low ≤ high. */
    public record Range(int low, int high) {
    }

    /** The items with their database names, and the meal's energy and protein. */
    public record Estimate(List<Named> items, Range kcal, Range proteinG) {
    }

    public record Named(String foodId, String name, BigDecimal quantity, String unit) {
    }

    private static final List<String> AS_THEY_ARE = List.of(FoodPortions.GRAMS, FoodPortions.MILLILITRES, FoodPortions.OUNCES);
    // A serving of one: "1 slice", "1 piece (280 g)", "1 cup, cubed" — its measure is the words after the 1, before a comma or a bracket.
    private static final Pattern ONE = Pattern.compile("1 ([\\p{L} ]+?)\\s*(?:[,(].*)?");

    private final FoodEstimator estimator;

    MealEstimates(FoodEstimator estimator) {
        this.estimator = estimator;
    }

    /** Whether the name is one of the meal's slots (contract MealSlot). */
    public static boolean isSlot(String name) {
        return Arrays.stream(MealStore.Slot.values()).anyMatch(slot -> slot.name().equals(name));
    }

    /** The unit of this food the word names (g, ml and oz as they are; else a serving of one of it); none for a food not there. */
    public Optional<String> unit(AccountId account, String foodId, String word) {
        return estimator.food(account, foodId).flatMap(food -> unitOf(food.servings().stream().map(FoodStore.Serving::name).toList(), word));
    }

    static Optional<String> unitOf(List<String> servings, String word) {
        String said = word.strip().toLowerCase(Locale.ROOT);
        if (said.isEmpty()) {
            return Optional.empty();
        }
        if (AS_THEY_ARE.contains(said)) {
            return Optional.of(said);
        }
        return servings.stream().filter(serving -> {
            Matcher one = ONE.matcher(serving.strip().toLowerCase(Locale.ROOT));
            return one.matches() && (one.group(1).equals(said) || (one.group(1) + "s").equals(said));
        }).findFirst();
    }

    /** The database's estimate of the items (FoodEstimator, the stored names); none when it refuses one (VALIDATION_FAILED). */
    public Optional<Estimate> estimate(AccountId account, List<Item> items) {
        FoodEstimator.Estimate estimate;
        try {
            estimate = estimator.estimate(account, items.stream()
                    .map(item -> new FoodEstimator.ItemRequest(item.foodId(), new FoodEstimator.Amount(item.quantity(), item.unit(), null))).toList());
        } catch (ApiException refused) {
            if (refused.code() == ErrorCode.VALIDATION_FAILED) {
                return Optional.empty();
            }
            throw refused;
        }
        return Optional.of(new Estimate(estimate.items().stream()
                .map(item -> new Named(item.foodId(), item.name(), item.amount().quantity(), item.amount().unit())).toList(),
                new Range(estimate.total().kcal().low(), estimate.total().kcal().high()),
                new Range(estimate.total().proteinG().low(), estimate.total().proteinG().high())));
    }
}
