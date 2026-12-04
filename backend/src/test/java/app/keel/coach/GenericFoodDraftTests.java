package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.nutrition.FoodFinder;
import app.keel.nutrition.MealEstimates;
import app.keel.shared.AccountId;
import java.math.BigDecimal;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/**
 * A generic food said in Turkish (K-1485, ADR-277 Ek 6 — Ek 5's finding: 42 of 69 meal sentences ended as a meal to choose): "2 yumurta",
 * "bir bardak süt", "1 muz", "iki dilim ekmek" are a meal to save, because the matcher reads the food's names in every language (data/food/
 * names.json) and a count without a measure is the food's middle size. Two foods the words name alike (three pilafs), a measure the food lacks
 * (a bowl of yogurt) or a count of a food without sizes (two breads) are still a meal to choose. English as before.
 *
 * <p>The foods and their names are the repository's (names.json, tr-dishes.json); the servings are USDA SR Legacy's household measures as
 * FoodPortionsTests has them. The finder is the search's simplest form here (every word in a name); the database's search is its own tests'.
 */
class GenericFoodDraftTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final AccountId ME = new AccountId(UUID.fromString("00000000-0000-4000-8000-000000000001"));
    private static final MealEstimates.Range KCAL = new MealEstimates.Range(140, 170);
    private static final MealEstimates.Range PROTEIN = new MealEstimates.Range(11, 14);

    /** A food of the catalog: what the finder gives, and what the database holds of it (its stored name, servings, middle size). */
    record Food(FoodFinder.FoodMatch match, List<String> servings, Optional<String> sized) {
    }

    static Food food(String id, String stored, List<String> names, List<String> servings, String sized) {
        return new Food(new FoodFinder.FoodMatch(id, stored, null, names), servings, Optional.ofNullable(sized));
    }

    private static final List<String> EGG_SIZES = List.of("1 extra large", "1 large", "1 medium", "1 small", "1 jumbo", "1 cup (4.86 large eggs)");
    private static final List<String> BANANA_SIZES = List.of("1 cup, mashed", "1 extra small (less than 6\" long)", "1 small (6\" to 6-7/8\" long)",
            "1 medium (7\" to 7-7/8\" long)", "1 large (8\" to 8-7/8\" long)", "1 extra large (9\" or longer)");

    /** Also the catalog of the agent eval (AgentEvaluation, K-1482). */
    static final List<Food> CATALOG = List.of(
            food("fdc:171287", "Egg, whole, raw, fresh", List.of("Egg", "Yumurta", "tavuk yumurtası"), EGG_SIZES, "1 large"),
            food("fdc:172185", "Egg, white, raw, fresh", List.of(), List.of("1 large", "1 cup"), "1 large"),
            food("fdc:171265", "Milk, whole, 3.25% milkfat, with added vitamin D", List.of("Whole milk", "Süt", "tam yağlı süt", "inek sütü"),
                    List.of("1 cup"), null),
            food("fdc:171267", "Milk, reduced fat, fluid, 2% milkfat", List.of("Semi-skimmed milk", "Yarım yağlı süt", "light süt"), List.of("1 cup"), null),
            food("fdc:173944", "Bananas, raw", List.of("Banana", "Muz"), BANANA_SIZES, "1 medium (7\" to 7-7/8\" long)"),
            food("fdc:174924", "Bread, white, commercially prepared", List.of("White bread", "Ekmek", "beyaz ekmek", "francala"),
                    List.of("1 slice", "1 cup, cubes"), null),
            food("fdc:171284", "Yogurt, plain, whole milk", List.of("Plain yogurt", "Yoğurt", "sade yoğurt"), List.of("1 cup (8 fl oz)", "1 container (6 oz)"),
                    null),
            food("fdc:168877", "Rice, white, long-grain, regular, raw, enriched", List.of("White rice", "rice", "long grain rice", "Pirinç", "beyaz pirinç"),
                    List.of("1 cup"), null),
            food("fdc:168878", "Rice, white, long-grain, regular, enriched, cooked", List.of("Cooked white rice", "boiled rice", "Pirinç (pişmiş)",
                    "haşlanmış pirinç"), List.of("1 cup"), null),
            food("fdc:171140", "Chicken, broilers or fryers, breast, meat only, cooked, grilled", List.of(), List.of("1 cup, chopped or diced"), null),
            food("tr:bulgur-pilavi", "Bulgur pilavı", List.of("bulgur pilaf"), List.of("1 plate (170 g)"), null),
            food("tr:pirinc-pilavi", "Pirinç pilavı", List.of("rice pilaf", "sade pilav"), List.of("1 plate (160 g)"), null),
            food("tr:sehriyeli-pilav", "Şehriyeli pilav", List.of("rice pilaf with vermicelli"), List.of("1 plate (160 g)"), null));

    static String fold(String text) {
        return Normalizer.normalize(text, Normalizer.Form.NFC).replace('ı', 'i').replace('İ', 'i').replace('ş', 's').replace('ğ', 'g').replace('ç', 'c')
                .replace('ö', 'o').replace('ü', 'u').toLowerCase(Locale.ROOT);
    }

    /** The finder: the foods with every word in a name (as text, so "pilav" is in "pilavı"), then the meal parse's sure one. */
    private static DraftMealTool.Match match(String said) {
        List<String> words = Arrays.stream(said.toLowerCase(Locale.ROOT).split("[^\\p{L}]+")).filter(word -> word.length() >= 2).toList();
        List<FoodFinder.FoodMatch> found = CATALOG.stream().map(Food::match).filter(food -> java.util.stream.Stream.concat(java.util.stream.Stream.of(food.name()),
                food.names().stream()).anyMatch(name -> words.stream().allMatch(word -> fold(name).contains(fold(word).replaceAll("s$", ""))))).toList();
        return MealDraft.sureOf(words, found);
    }

    /** The database: each food's unit for the word as nutrition reads it, and a fixed estimate; what was estimated is kept. */
    private static final class Database implements DraftMealTool.Estimates {
        final List<List<MealEstimates.Item>> estimated = new ArrayList<>();

        @Override
        public Optional<String> unit(AccountId account, String foodId, String word) {
            Food food = CATALOG.stream().filter(one -> one.match().id().equals(foodId)).findFirst().orElseThrow();
            return MealEstimates.unitOf(food.match().name(), food.servings(), food.sized(), word);
        }

        @Override
        public Optional<MealEstimates.Estimate> estimate(AccountId account, List<MealEstimates.Item> items) {
            estimated.add(items);
            return Optional.of(new MealEstimates.Estimate(items.stream().map(item -> new MealEstimates.Named(item.foodId(),
                    CATALOG.stream().filter(one -> one.match().id().equals(item.foodId())).findFirst().orElseThrow().match().name(), item.quantity(), item.unit()))
                    .toList(), KCAL, PROTEIN));
        }
    }

    private final Database database = new Database();
    private final DraftMealTool tool = new DraftMealTool(GenericFoodDraftTests::match, database,
            new MealReplyCheck(20, BigDecimal.valueOf(5000), 60, ForbiddenWords.fromClasspath()));

    private CoachTool.Ran said(String food, int quantity, String unit, String sentence) {
        return tool.run(ME, JSON.writeValueAsString(Map.of("slot", "BREAKFAST", "items", List.of(Map.of("food", food, "quantity", quantity, "unit", unit)))),
                sentence);
    }

    private static CoachDraft.Item ready(CoachTool.Ran ran) {
        assertThat(ran.draft()).as("a meal to save").containsInstanceOf(CoachDraft.Meal.class);
        CoachDraft.Meal meal = (CoachDraft.Meal) ran.draft().orElseThrow();
        assertThat(meal.kcal()).as("the database's estimate").isEqualTo(new CoachDraft.Range(140, 170));
        return meal.items().getFirst();
    }

    private static CoachDraft.PickItem pick(CoachTool.Ran ran) {
        assertThat(ran.draft()).as("a meal to choose").containsInstanceOf(CoachDraft.MealPick.class);
        return ((CoachDraft.MealPick) ran.draft().orElseThrow()).items().getFirst();
    }

    @Test
    void twoEggsInTurkishAreTwoOfTheMiddleSize() {
        // tools.json: "piece if they wrote none"; the model also wrote no measure at all (K-1484 live), which is the same.
        for (String unit : List.of("piece", "", "adet", "tane")) {
            assertThat(ready(said("yumurta", 2, unit, "kahvaltıda iki yumurta yedim")).amount()).as(unit)
                    .isEqualTo(new CoachDraft.Amount(BigDecimal.TWO, "1 large"));
        }
        assertThat(database.estimated.getFirst()).containsExactly(new MealEstimates.Item("fdc:171287", BigDecimal.TWO, "1 large"));
    }

    @Test
    void aGlassOfMilkABananaAndTwoSlicesOfBread() {
        CoachDraft.Item milk = ready(said("süt", 1, "bardak", "bir bardak süt içtim"));
        assertThat(milk.foodId()).isEqualTo("fdc:171265");
        assertThat(milk.amount()).isEqualTo(new CoachDraft.Amount(BigDecimal.ONE, "tr:su-bardagi"));

        CoachDraft.Item banana = ready(said("muz", 1, "piece", "1 muz yedim"));
        assertThat(banana.foodId()).isEqualTo("fdc:173944");
        assertThat(banana.amount().unit()).isEqualTo("1 medium (7\" to 7-7/8\" long)");

        CoachDraft.Item bread = ready(said("ekmek", 2, "dilim", "iki dilim ekmek yedim"));
        assertThat(bread.foodId()).isEqualTo("fdc:174924");
        assertThat(bread.amount()).isEqualTo(new CoachDraft.Amount(BigDecimal.TWO, "1 slice"));
    }

    @Test
    void inEnglishTheSameFoods() {
        assertThat(ready(said("eggs", 2, "piece", "had two eggs for breakfast")).amount()).isEqualTo(new CoachDraft.Amount(BigDecimal.TWO, "1 large"));
        assertThat(ready(said("banana", 1, "piece", "ate a banana")).foodId()).isEqualTo("fdc:173944");
    }

    @Test
    void whatIsNotSureIsStillAMealToChoose() {
        CoachTool.Ran pilaf = said("pilav", 1, "tabak", "bir tabak pilav yedim");
        assertThat(pick(pilaf).confident()).as("three pilafs: not guessed").isFalse();
        assertThat(pick(pilaf).candidates()).hasSize(3);

        CoachDraft.PickItem yogurt = pick(said("yoğurt", 1, "kase", "bir kase yoğurt yedim"));
        assertThat(yogurt.confident()).as("the food is sure").isTrue();
        assertThat(yogurt.amount()).as("it has no bowl").isNull();

        CoachDraft.PickItem breads = pick(said("ekmek", 2, "piece", "iki ekmek yedim"));
        assertThat(breads.confident()).isTrue();
        assertThat(breads.amount()).as("bread has no sizes: a count is no amount").isNull();

        assertThat(pick(said("süt", 2, "piece", "iki süt içtim")).amount()).as("milk has no piece").isNull();
        assertThat(database.estimated).isEmpty();
    }

    /** keel.coach.meal.stop-words as the server ships them (application.yml). */
    private static java.util.Set<String> configuredStopWords() throws Exception {
        try (java.io.InputStream in = GenericFoodDraftTests.class.getResourceAsStream("/application.yml")) {
            String yaml = new String(in.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8);
            java.util.regex.Matcher list = java.util.regex.Pattern.compile("stop-words: \\[([^]]*)]").matcher(yaml);
            assertThat(list.find()).isTrue();
            return Arrays.stream(list.group(1).split(",")).map(String::strip).collect(java.util.stream.Collectors.toSet());
        }
    }

    @Test
    void aMealTimeTheModelLeftInTheFoodsWordsIsNotLookedUp() throws Exception {
        // K-1485 live: "kahvaltıda iki yumurta", "öğlen pide" came as the food; the time of the meal is the slot, not the food.
        DraftMealTool withStopWords = new DraftMealTool(GenericFoodDraftTests::match, database,
                new MealReplyCheck(20, BigDecimal.valueOf(5000), 60, ForbiddenWords.fromClasspath()), configuredStopWords());
        for (String food : List.of("kahvaltıda iki yumurta", "sabah yumurta", "akşam yumurta", "öğlen yumurta")) {
            CoachTool.Ran ran = withStopWords.run(ME, JSON.writeValueAsString(Map.of("slot", "BREAKFAST", "items", List.of(Map.of("food", food, "quantity", 2,
                    "unit", "adet")))), "kahvaltıda iki yumurta yedim");
            assertThat(ready(ran).foodId()).as(food).isEqualTo("fdc:171287");
        }
    }

    @Test
    void byWeightTheFoodIsSureByItsOwnStoredNameOnly() {
        // The names file names a food, not the state it is weighed in: "Pirinç" and "White rice" are USDA's raw rice, which by weight holds
        // about three times what cooked rice does. By weight the stored name decides, as before K-1485; the person picks otherwise.
        for (CoachTool.Ran ran : List.of(said("pirinç", 200, "gram", "öğlen 200 gram pirinç yedim"), said("white rice", 200, "g", "lunch was 200 g of white rice"))) {
            CoachDraft.PickItem rice = pick(ran);
            assertThat(rice.confident()).isTrue();
            assertThat(rice.amount()).isNull();
        }
        assertThat(ready(said("grilled chicken breast", 150, "g", "had 150 g grilled chicken breast for lunch")).amount())
                .as("sure by its stored name: by weight as before").isEqualTo(new CoachDraft.Amount(BigDecimal.valueOf(150), "g"));
        assertThat(ready(said("yoğurt", 3, "yemek kaşığı", "3 yemek kaşığı yoğurt yedim")).amount()).as("a household measure of the food as eaten")
                .isEqualTo(new CoachDraft.Amount(BigDecimal.valueOf(3), "tr:yemek-kasigi"));
    }
}
