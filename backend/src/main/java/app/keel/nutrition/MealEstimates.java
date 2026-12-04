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

    private static final MeasureWords MEASURE_WORDS = MeasureWords.load();
    private static final TurkishMeasures TURKISH_MEASURES = TurkishMeasures.load();

    /**
     * The unit a piece word may be after the food's own piece (data/food/measure-words.json, K-1485): the food's middle size when it comes in
     * sizes ({@link FoodPortions#sizedPiece}). Two words, so no word a person writes is read as it.
     */
    public static final String SIZED_PIECE = "sized piece";

    private final FoodEstimator estimator;
    private final FoodPortions.Settings portions;

    MealEstimates(FoodEstimator estimator, FoodPortions.Settings portions) {
        this.estimator = estimator;
        this.portions = portions;
    }

    /** Whether the unit is a weight or a volume as it is (g, ml, oz), not a serving or a household measure of the food. */
    public static boolean byWeight(String unit) {
        return AS_THEY_ARE.contains(unit);
    }

    /** Whether the name is one of the meal's slots (contract MealSlot). */
    public static boolean isSlot(String name) {
        return Arrays.stream(MealStore.Slot.values()).anyMatch(slot -> slot.name().equals(name));
    }

    /**
     * The unit of this food the word names (g, ml and oz as they are; a Turkish household measure its kind has; else a serving of one of
     * it); none for a food not there.
     */
    public Optional<String> unit(AccountId account, String foodId, String word) {
        return estimator.food(account, foodId).flatMap(food -> unitOf(food.name(), food.servings().stream().map(FoodStore.Serving::name).toList(),
                FoodPortions.sizedPiece(food, portions), word));
    }

    /** A food's words without the measures the model left in them ("dilim pide": pide; K-1484, data/food/measure-words.json). */
    public static String withoutMeasures(String words) {
        return MEASURE_WORDS.without(words);
    }

    static Optional<String> unitOf(List<String> servings, String word) {
        return unitOf("", servings, word);
    }

    /**
     * The unit the person's measure word names for a food of this name and these servings (K-1484): the word itself, then what the measure
     * words say it may be ("dilim": slice; "bardak": a su bardağı), each tried in turn — as it is (g, ml, oz), a Turkish household measure
     * the food's kind has (tr-measures.json), or the food's serving of one of it, singular or plural. No word turns into grams here.
     */
    public static Optional<String> unitOf(String foodName, List<String> servings, String word) {
        return unitOf(foodName, servings, Optional.empty(), word);
    }

    /**
     * As above, with the food's middle size ({@code sized}, FoodPortions#sizedPiece): a piece word ("piece", "adet", "tane"; data) the food has
     * no "1 piece" of is that size (K-1485, ADR-277 Ek 6: "2 yumurta" is two large eggs, the piece the app itself starts at).
     */
    public static Optional<String> unitOf(String foodName, List<String> servings, Optional<String> sized, String word) {
        String said = word.strip().toLowerCase(Locale.ROOT);
        if (said.isEmpty()) {
            return Optional.empty();
        }
        List<String> tried = new java.util.ArrayList<>(List.of(said));
        MEASURE_WORDS.units(said).stream().filter(unit -> !tried.contains(unit)).forEach(tried::add);
        for (String unit : tried) {
            if (AS_THEY_ARE.contains(unit)) {
                return Optional.of(unit);
            }
            if (unit.equals(SIZED_PIECE)) {
                if (sized.isPresent()) {
                    return sized;
                }
                continue;
            }
            if (unit.startsWith(TurkishMeasures.PREFIX)) {
                if (TURKISH_MEASURES.grams(foodName, unit).isPresent()) {
                    return Optional.of(unit);
                }
                continue;
            }
            Optional<String> serving = servings.stream().filter(name -> {
                Matcher one = ONE.matcher(name.strip().toLowerCase(Locale.ROOT));
                return one.matches() && (one.group(1).equals(unit) || (one.group(1) + "s").equals(unit));
            }).findFirst();
            if (serving.isPresent()) {
                return serving;
            }
        }
        return Optional.empty();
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
