package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.nutrition.FoodFinder;
import app.keel.nutrition.MealEstimates;
import app.keel.shared.AccountId;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.json.JsonMapper;

/**
 * draft_meal (ADR-277 #3, #6, K-1480): the model names the foods, how much and in what measure; the server finds each food as the meal
 * parse does (sure, or no draft: the person picks on the meal screen), checks every amount is one the person wrote in this turn, takes
 * the measure as one of the food's own, and fills the energy and protein from the database's estimate (U1, U5). Nothing is written,
 * and the model is told only that a draft is ready and of which foods: no number.
 */
class DraftMealToolTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final AccountId ME = new AccountId(UUID.fromString("00000000-0000-4000-8000-000000000001"));
    private static final FoodFinder.FoodMatch PIDE = new FoodFinder.FoodMatch("tr:pide", "Pide", null);
    private static final MealEstimates.Range KCAL = new MealEstimates.Range(420, 540);
    private static final MealEstimates.Range PROTEIN = new MealEstimates.Range(14, 22);

    /** The database as the tests have it: pide sure, sliced; what was estimated is kept. */
    private static final class Database implements DraftMealTool.Estimates {
        final List<List<MealEstimates.Item>> estimated = new ArrayList<>();
        boolean refuses;

        @Override
        public Optional<String> unit(AccountId account, String foodId, String word) {
            return MealEstimatesUnits.of(List.of("1 slice"), word);
        }

        @Override
        public Optional<MealEstimates.Estimate> estimate(AccountId account, List<MealEstimates.Item> items) {
            estimated.add(items);
            return refuses ? Optional.empty() : Optional.of(new MealEstimates.Estimate(items.stream()
                    .map(item -> new MealEstimates.Named(item.foodId(), "Pide", item.quantity(), item.unit())).toList(), KCAL, PROTEIN));
        }
    }

    /** The unit lookup the tests use, as nutrition's own (MealEstimatesTests). */
    private static final class MealEstimatesUnits {
        static Optional<String> of(List<String> servings, String word) {
            String said = word.strip().toLowerCase(java.util.Locale.ROOT);
            return "g".equals(said) ? Optional.of("g") : servings.stream().filter(serving -> serving.equals("1 " + said) || (serving + "s").equals("1 " + said)).findFirst();
        }
    }

    private final Database database = new Database();
    private final DraftMealTool tool = new DraftMealTool(food -> food.equals("pide") ? Optional.of(PIDE) : Optional.empty(), database,
            new MealReplyCheck(20, BigDecimal.valueOf(5000), 60, ForbiddenWords.fromClasspath()));

    private static String meal(String slot, Object quantity, String unit) {
        return JSON.writeValueAsString(Map.of("slot", slot, "items", List.of(Map.of("food", "pide", "quantity", quantity, "unit", unit))));
    }

    @Test
    void twoSlicesOfPideAtNoonAreADraftOfTheDatabasesFoodWithItsRanges() {
        CoachTool.Ran ran = tool.run(ME, meal("LUNCH", 2, "slice"), "öğlen iki dilim pide yedim");

        assertThat(ran.draft()).hasValueSatisfying(draft -> {
            CoachDraft.Meal meal = (CoachDraft.Meal) draft;
            assertThat(meal.kind()).isEqualTo("MEAL");
            assertThat(meal.slot()).isEqualTo("LUNCH");
            assertThat(meal.items()).containsExactly(new CoachDraft.Item("tr:pide", "Pide", new CoachDraft.Amount(BigDecimal.TWO, "1 slice")));
            assertThat(meal.kcal()).isEqualTo(new CoachDraft.Range(420, 540));
            assertThat(meal.proteinG()).isEqualTo(new CoachDraft.Range(14, 22));
        });
        assertThat(database.estimated).containsExactly(List.of(new MealEstimates.Item("tr:pide", BigDecimal.TWO, "1 slice")));
        // The model hears that it is ready, of which food and in the person's own amount — never a number of what it holds (U1).
        assertThat(ran.result()).isEqualTo("{\"draft\":\"ready\",\"foods\":[{\"name\":\"Pide\",\"quantity\":2,\"measure\":\"slice\"}]}");
        assertThat(ReplyNumbers.in(ran.result()).stream().map(ReplyNumbers.Said::value).toList()).containsExactly(BigDecimal.TWO);
    }

    @Test
    void inEnglishTheSame() {
        assertThat(tool.run(ME, meal("LUNCH", 2, "slices"), "had two slices of pide for lunch").draft()).isPresent();
        assertThat(tool.run(ME, meal("LUNCH", 1, "slice"), "a slice of pide for lunch").draft()).as("a slice is one").isPresent();
        assertThat(tool.run(ME, meal("SNACK", 1, "slice"), "bir dilim pide").draft()).as("bir dilim is one").isPresent();
    }

    @Test
    void anAmountThePersonDidNotWriteIsNoDraft() {
        // ADR-277 #6: a portion the model made up drops the draft.
        assertThat(tool.run(ME, meal("LUNCH", 2, "slice"), "öğlen pide yedim").draft()).isEmpty();
        assertThat(tool.run(ME, meal("LUNCH", 3, "slice"), "had two slices of pide").draft()).isEmpty();
        assertThat(tool.run(ME, meal("LUNCH", 1, "slice"), "pide for lunch").draft()).isEmpty();
        assertThat(JSON.readValue(tool.run(ME, meal("LUNCH", 2, "slice")), Map.class)).as("without the person's words no number is theirs")
                .isEqualTo(Map.of("draft", "none"));
        assertThat(database.estimated).isEmpty();
    }

    @Test
    void aFoodTheMatcherIsNotSureOfIsNoDraftAndNothingIsEstimated() {
        String json = JSON.writeValueAsString(Map.of("slot", "LUNCH", "items", List.of(Map.of("food", "pide", "quantity", 2, "unit", "slice"),
                Map.of("food", "mystery stew", "quantity", 2, "unit", "slice"))));

        CoachTool.Ran ran = tool.run(ME, json, "two slices of pide and two slices of mystery stew");

        assertThat(ran.draft()).isEmpty();
        assertThat(JSON.readValue(ran.result(), Map.class)).isEqualTo(Map.of("draft", "none"));
        assertThat(database.estimated).isEmpty();
    }

    @Test
    void aMeasureTheFoodDoesNotHaveOrAnEstimateTheDatabaseRefusesIsNoDraft() {
        assertThat(tool.run(ME, meal("LUNCH", 2, "bowl"), "two bowls of pide").draft()).isEmpty();
        assertThat(database.estimated).isEmpty();

        database.refuses = true;
        assertThat(tool.run(ME, meal("LUNCH", 2, "slice"), "two slices of pide").draft()).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {
            // a slot that is none, numbers the model gives for what the food holds, a field more, no items, not JSON
            "{\"slot\":\"BRUNCH\",\"items\":[{\"food\":\"pide\",\"quantity\":2,\"unit\":\"slice\"}]}",
            "{\"slot\":\"LUNCH\",\"items\":[{\"food\":\"pide\",\"quantity\":2,\"unit\":\"slice\",\"kcal\":600}]}",
            "{\"slot\":\"LUNCH\",\"kcal\":600,\"items\":[{\"food\":\"pide\",\"quantity\":2,\"unit\":\"slice\"}]}",
            "{\"slot\":\"LUNCH\",\"items\":[]}",
            "{\"slot\":\"LUNCH\"}",
            "pide"})
    void argumentsOffTheirShapeAreNoDraft(String arguments) {
        assertThat(tool.run(ME, arguments, "öğlen iki dilim pide yedim 600").draft()).isEmpty();
        assertThat(database.estimated).isEmpty();
    }
}
