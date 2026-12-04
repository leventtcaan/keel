package app.keel.nutrition;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonInclude;
import app.keel.consent.ConsentGate;
import app.keel.consent.ConsentKind;
import app.keel.shared.AccountId;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/**
 * The foods the coach may offer for words it read from a meal (K-504, U1): found in the food database, as the app's own
 * search finds them — the coach never says what a food holds; the estimate is the database's (/v1/food-estimates).
 */
@Service
public class FoodFinder {

    /**
     * A food to offer: which, and what it is called (a brand only when it has one). {@code names}: what else it goes by, the names file's names
     * and aliases in every language (K-1287) — read by the coach's sure match (K-1485, ADR-277 Ek 6), never sent: a reply has the id and name.
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record FoodMatch(String id, String name, String brand, @JsonIgnore List<String> names) {

        public FoodMatch {
            names = names == null ? List.of() : List.copyOf(names);
        }

        public FoodMatch(String id, String name, String brand) {
            this(id, name, brand, List.of());
        }

        /**
         * Whether one of its names — its own with the brand, or one of the others — holds every word as a whole word, folded as the search folds
         * (K-1213: "sut" is "süt"): a plural "s" either way, and a Turkish possessive ending as the search reads it (K-1326: "Köy Yumurtası" holds
         * "yumurta"). "egg" is not "Eggnog"; the words are not taken from two names at once.
         */
        public boolean holdsWhole(List<String> words) {
            return every().stream().anyMatch(named -> {
                Set<String> held = words(named);
                return words.stream().map(FoodSearchTerms::fold).allMatch(word -> FoodSearchTerms.forms(word, true).stream().anyMatch(held::contains)
                        || held.contains(word + "s") || word.endsWith("s") && held.contains(word.substring(0, word.length() - 1)));
            });
        }

        /** Whether one of its names (not the brand) is the words, folded, or the words each in the singular ("eggs" is the food named "Egg"). */
        public boolean isNamed(List<String> words) {
            String said = String.join(" ", words.stream().map(FoodSearchTerms::fold).toList());
            String singular = String.join(" ", words.stream().map(FoodSearchTerms::fold).map(FoodSearchTerms::singular).toList());
            return names().stream().map(FoodSearchTerms::fold).map(String::strip).anyMatch(name -> name.equals(said) || name.equals(singular))
                    || FoodSearchTerms.fold(name).strip().equals(said) || FoodSearchTerms.fold(name).strip().equals(singular);
        }

        /** The same food by its stored name alone, as the database's own name says it (raw, cooked…). */
        public FoodMatch ownName() {
            return new FoodMatch(id, name, brand);
        }

        /** Its own name with the brand, then each of its other names with the brand. */
        private List<String> every() {
            String with = brand == null ? "" : " " + brand;
            List<String> every = new ArrayList<>();
            every.add(name + with);
            names.forEach(other -> every.add(other + with));
            return every;
        }

        private static Set<String> words(String text) {
            return Arrays.stream(FoodSearchTerms.fold(text).split("[^\\p{L}]+")).filter(word -> !word.isEmpty()).collect(Collectors.toSet());
        }
    }

    private final FoodStore foods;
    private final FoodController.NutritionLimits limits;
    private final ConsentGate consent;

    FoodFinder(FoodStore foods, FoodController.NutritionLimits limits, ConsentGate consent) {
        this.foods = foods;
        this.limits = limits;
        this.consent = consent;
    }

    /**
     * What a meal is, is health data (ADR-026 #2: every meal route is behind the consent): a meal read from words needs it
     * as logging one does — CONSENT_REQUIRED otherwise, before anything is sent (K-504 review).
     */
    public void requireMealConsent(AccountId account) {
        consent.require(account, ConsentKind.HEALTH_DATA);
    }

    /** Foods whose name or brand holds every word, best first (FoodStore.search), at most {@code limit}; words of 2 letters or more. */
    public List<FoodMatch> find(String words, int limit) {
        if (words.strip().length() < 2 || words.length() > limits.maxQueryLength()) {
            return List.of();
        }
        List<FoodStore.Food> found = foods.search(words, Math.min(limit, limits.maxSearchResults()));
        // Every name the found foods go by, in one read (K-1485): the sure match reads the person's language, not only the stored name.
        Map<String, List<String>> names = foods.localized(found.stream().map(FoodStore.Food::id).toList());
        return found.stream().map(food -> new FoodMatch(food.id(), food.name(), food.brand(), names.getOrDefault(food.id(), List.of()))).toList();
    }

    /** The most an amount may be in grams (keel.nutrition.max-grams) — and so the largest quantity in any measure. */
    public BigDecimal maxGrams() {
        return limits.maxGrams();
    }

    /** The most items a meal may have (keel.nutrition.max-items). */
    public int maxItems() {
        return limits.maxItems();
    }
}
