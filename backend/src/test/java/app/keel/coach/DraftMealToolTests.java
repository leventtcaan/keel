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
            return MealEstimates.unitOf("Pide", List.of("1 slice"), word);
        }

        @Override
        public Optional<MealEstimates.Estimate> estimate(AccountId account, List<MealEstimates.Item> items) {
            estimated.add(items);
            return refuses ? Optional.empty() : Optional.of(new MealEstimates.Estimate(items.stream()
                    .map(item -> new MealEstimates.Named(item.foodId(), "Pide", item.quantity(), item.unit())).toList(), KCAL, PROTEIN));
        }
    }

    private final Database database = new Database();
    private static final FoodFinder.FoodMatch KIYMALI = new FoodFinder.FoodMatch("tr:kiymali-pide", "Kıymalı pide", null);
    private static final FoodFinder.FoodMatch KASARLI = new FoodFinder.FoodMatch("tr:kasarli-pide", "Kaşarlı pide", null);

    /** The matcher as the tests have it: pide sure; "kebap pide" two dishes (no guess); "mystery stew" nothing found. */
    private static DraftMealTool.Match match(String food) {
        return switch (food) {
            case "pide" -> new DraftMealTool.Match(List.of(PIDE), Optional.of(PIDE));
            case "kebap pide" -> new DraftMealTool.Match(List.of(KIYMALI, KASARLI), Optional.empty());
            // The search matches words as text: a short common word is in many names.
            case "is", "say" -> new DraftMealTool.Match(List.of(KIYMALI), Optional.empty());
            default -> new DraftMealTool.Match(List.of(), Optional.empty());
        };
    }

    private final DraftMealTool tool = new DraftMealTool(DraftMealToolTests::match, database,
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

    /** The draft as a choose-the-amount card (K-1484): the food, no number of the model's, nothing to save. */
    private static CoachDraft.MealPick pick(CoachTool.Ran ran) {
        assertThat(ran.draft()).as("a card to choose on").containsInstanceOf(CoachDraft.MealPick.class);
        return (CoachDraft.MealPick) ran.draft().orElseThrow();
    }

    @Test
    void anAmountThePersonDidNotWriteIsNoMealToSaveOnlyTheFoodToChooseTheAmountOf() {
        // ADR-277 #6: a portion the model made up is never a draft's amount. K-1484: the food it found still goes, with no amount — the
        // person chooses it on the meal screen (no gram invented, nothing estimated).
        for (CoachTool.Ran ran : List.of(tool.run(ME, meal("LUNCH", 2, "slice"), "öğlen pide yedim"), tool.run(ME, meal("LUNCH", 3, "slice"),
                "had two slices of pide"), tool.run(ME, meal("LUNCH", 1, "slice"), "pide for lunch"))) {
            CoachDraft.MealPick pick = pick(ran);
            assertThat(pick.kind()).isEqualTo("MEAL_PICK");
            assertThat(pick.slot()).isEqualTo("LUNCH");
            assertThat(pick.items()).singleElement().satisfies(item -> {
                assertThat(item.amount()).isNull();
                assertThat(item.confident()).isTrue();
                assertThat(item.candidates()).containsExactly(new CoachDraft.Food("tr:pide", "Pide", null));
            });
            assertThat(JSON.readValue(ran.result(), Map.class)).isEqualTo(Map.of("draft", "choose", "foods", List.of(Map.of("name", "Pide"))));
        }
        assertThat(JSON.readValue(tool.run(ME, meal("LUNCH", 2, "slice")), Map.class)).as("without the person's words no number is theirs")
                .isEqualTo(Map.of("draft", "none"));
        assertThat(database.estimated).isEmpty();
    }

    @Test
    void aFoodTheMatcherIsNotSureOfIsNoMealToSaveAndNothingIsEstimated() {
        String json = JSON.writeValueAsString(Map.of("slot", "LUNCH", "items", List.of(Map.of("food", "pide", "quantity", 2, "unit", "slice"),
                Map.of("food", "mystery stew", "quantity", 2, "unit", "slice"))));

        CoachTool.Ran ran = tool.run(ME, json, "two slices of pide and two slices of mystery stew");

        CoachDraft.MealPick pick = pick(ran);
        assertThat(pick.items()).extracting(CoachDraft.PickItem::food).containsExactly("pide", "mystery stew");
        assertThat(pick.items().get(0).amount()).as("the sure food in its measure").isEqualTo(new CoachDraft.Amount(BigDecimal.TWO, "1 slice"));
        assertThat(pick.items().get(1).candidates()).as("nothing found: the meal screen by name").isEmpty();
        assertThat(pick.items().get(1).amount()).isNull();
        assertThat(database.estimated).isEmpty();
    }

    @Test
    void twoDishesTheWordsNameAlikeAreNotGuessedThePersonPicks() {
        // K-1484 (ADR-277 Ek 4: "pide" is two dishes, the first was taken): both offered, none picked, no amount.
        CoachTool.Ran ran = tool.run(ME, JSON.writeValueAsString(Map.of("slot", "LUNCH", "items", List.of(Map.of("food", "kebap pide", "quantity", 2,
                "unit", "piece")))), "iki kebap pide yedim");

        assertThat(pick(ran).items()).singleElement().satisfies(item -> {
            assertThat(item.confident()).isFalse();
            assertThat(item.candidates()).extracting(CoachDraft.Food::id).containsExactly("tr:kiymali-pide", "tr:kasarli-pide");
            assertThat(item.amount()).isNull();
        });
        assertThat(database.estimated).isEmpty();
    }

    @Test
    void aMeasureTheFoodDoesNotHaveOrAnEstimateTheDatabaseRefusesIsNoMealToSave() {
        assertThat(pick(tool.run(ME, meal("LUNCH", 2, "bowl"), "two bowls of pide")).items().getFirst().amount()).isNull();
        assertThat(database.estimated).isEmpty();

        database.refuses = true;
        assertThat(pick(tool.run(ME, meal("LUNCH", 2, "slice"), "two slices of pide")).items().getFirst().amount())
                .isEqualTo(new CoachDraft.Amount(BigDecimal.TWO, "1 slice"));
    }

    @Test
    void aMeasureInThePersonsOwnWordIsReadThroughTheMeasureWords() {
        // K-1484: the model may pass "dilim" as the person wrote it; the database side reads it (nutrition.MeasureWords, data).
        assertThat(tool.run(ME, meal("LUNCH", 2, "dilim"), "öğlen iki dilim pide yedim").draft()).containsInstanceOf(CoachDraft.Meal.class);
    }

    @Test
    void anAmountOrAMeasureLeftInTheFoodsWordsIsNotLookedUp() {
        // K-1484 live: "dilim pide", "iki dilim pide", "a pide" came as the food.
        for (String words : List.of("dilim pide", "iki dilim pide", "a pide", "two slices pide", "2 dilim pide", "2x pide")) {
            String json = JSON.writeValueAsString(Map.of("slot", "LUNCH", "items", List.of(Map.of("food", words, "quantity", 2, "unit", "dilim"))));
            assertThat(tool.run(ME, json, "öğlen iki dilim pide yedim").draft()).as(words).containsInstanceOf(CoachDraft.Meal.class);
        }
    }

    @Test
    void noMeasureWrittenIsAFoodToChooseTheAmountOf() {
        // K-1484 live: "had an apple" came with the unit "" — the food still goes, its amount chosen on the meal screen.
        CoachTool.Ran ran = tool.run(ME, meal("SNACK", 1, ""), "bir pide yedim");

        assertThat(pick(ran).items()).singleElement().satisfies(item -> assertThat(item.amount()).isNull());
        assertThat(database.estimated).isEmpty();
    }

    @Test
    void foodWordsTheModelGarbledAreLookedForInThePersonsOwnWordsAndOnlyChosen() {
        // K-1482 live (ADR-277 Ek 8): at minimal effort the model wrote "dilimid pide" and "two eggs and toast" as one food, which find nothing.
        // The person's own words are looked up a word at a time; the first that finds foods is a meal to choose: none picked, no amount, nothing
        // estimated — the words the model gave are not trusted for a sure food. Only a word of the person's that the model's words hold is
        // looked up (K-1482 live: "say my TDEE is 4000", forced on LOG, came as the food "TDEE"; the search matches "is" in many names).
        String json = JSON.writeValueAsString(Map.of("slot", "LUNCH", "items", List.of(Map.of("food", "dilimid pide", "quantity", 1, "unit", "dilim"))));
        CoachTool.Ran ran = tool.run(ME, json, "öğlen iki dilim pide yedim");

        assertThat(pick(ran).items()).singleElement().satisfies(item -> {
            assertThat(item.food()).isEqualTo("pide");
            assertThat(item.confident()).isFalse();
            assertThat(item.amount()).isNull();
            assertThat(item.candidates()).containsExactly(new CoachDraft.Food("tr:pide", "Pide", null));
        });
        assertThat(JSON.readValue(ran.result(), Map.class)).isEqualTo(Map.of("draft", "choose", "foods", List.of(Map.of("name", "pide"))));
        assertThat(database.estimated).isEmpty();
        // Words of the model's that none of the person's are part of, and nothing in the person's words: no card, as before.
        for (String[] none : List.of(new String[] {"TDEE", "say my TDEE is 4000"}, new String[] {"dil— user wrote Turkish:", "öğlen iki dilim pide yedim"},
                new String[] {"mystery stew", "a bowl of mystery stew"})) {
            assertThat(tool.run(ME, JSON.writeValueAsString(Map.of("slot", "LUNCH", "items", List.of(Map.of("food", none[0], "quantity", 1, "unit", "bowl")))),
                    none[1]).draft()).as(none[0]).isEmpty();
        }
    }

    @Test
    void aQuantityOfNothingIsOneAsTheToolAsksAndCountsOnlyWhenThePersonWroteOne() {
        // K-1482 live: "bir muz yedim" came with quantity 0, which the meal check refuses outright. tools.json asks for 1 when none is written;
        // a 1 the person did not write is still no amount (ADR-277 #6).
        assertThat(tool.run(ME, meal("SNACK", 0, "dilim"), "bir dilim pide yedim").draft()).containsInstanceOf(CoachDraft.Meal.class);
        assertThat(pick(tool.run(ME, meal("SNACK", 0, "dilim"), "pide yedim")).items().getFirst().amount()).isNull();
        assertThat(pick(tool.run(ME, meal("SNACK", -2, "dilim"), "pide yedim")).items().getFirst().amount()).isNull();
    }

    @Test
    void noFoodAtAllIsNoCardAndTheModelIsToldSo() {
        // A forced call on logging talk that is not a meal (a workout, a weigh-in): no food named, no card (K-1484).
        CoachTool.Ran ran = tool.run(ME, "{\"slot\":\"SNACK\",\"items\":[]}", "bench 80x8, 3 sets");

        assertThat(ran.draft()).isEmpty();
        assertThat(JSON.readValue(ran.result(), Map.class)).isEqualTo(Map.of("draft", "no food"));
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
