package app.keel.nutrition;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The measure words (K-1484, data/food/measure-words.json; K2: no word in the code): what a person writes for a measure, in Turkish or
 * in another English form, and the units it may be — a serving's measure word or a Turkish household measure of tr-measures.json.
 * They name a measure, never a weight: the grams stay the database's.
 */
class MeasureWordsTests {

    private static JsonNode read(String resource) throws Exception {
        try (InputStream in = MeasureWordsTests.class.getResourceAsStream(resource)) {
            return JsonMapper.builder().build().readTree(new String(in.readAllBytes(), StandardCharsets.UTF_8));
        }
    }

    @Test
    void theWordsAreDataAndEveryTurkishUnitIsOneOfTheHouseholdMeasures() throws Exception {
        JsonNode words = read("/data/food/measure-words.json");
        Set<String> measures = new HashSet<>();
        read("/data/food/tr-measures.json").path("units").forEach(unit -> measures.add(TurkishMeasures.PREFIX + unit.path("id").asString()));
        assertThat(words.path("words").size()).isGreaterThanOrEqualTo(10);
        Set<String> said = new HashSet<>();
        words.path("words").forEach(word -> {
            assertThat(word.path("said").size()).isPositive();
            assertThat(word.path("units").size()).isPositive();
            word.path("said").forEach(form -> assertThat(said.add(FoodSearchTerms.fold(form.asString()))).as("one entry per word: " + form).isTrue());
            word.path("units").forEach(unit -> assertThat(!unit.asString().startsWith(TurkishMeasures.PREFIX) || measures.contains(unit.asString()))
                    .as(unit.asString()).isTrue());
            assertThat(word.path("units").toString()).as("a measure, never a weight").doesNotContainPattern("\\d");
        });
    }

    @Test
    void theWordsOfAPersonsMeasureAreThere() {
        MeasureWords words = MeasureWords.load();
        assertThat(words.units("dilim")).contains("slice");
        assertThat(words.units("adet")).contains("piece");
        assertThat(words.units("tane")).contains("piece");
        assertThat(words.units("kase")).contains("bowl");
        assertThat(words.units("bardak")).contains("tr:su-bardagi");
        assertThat(words.units("yemek kaşığı")).contains("tr:yemek-kasigi");
        assertThat(words.units("çay kaşığı")).contains("tr:cay-kasigi");
        assertThat(words.units("porsiyon")).contains("portion", "serving");
        assertThat(words.units("avuç")).contains("handful");
        assertThat(words.units("Yemek Kaşığı")).as("folded as the search folds").contains("tr:yemek-kasigi");
        assertThat(words.units("tablespoons")).as("a plural as its singular (K-1484 live)").contains("tr:yemek-kasigi");
        assertThat(words.units("spoonful of something")).isEmpty();
    }

    @Test
    void aPieceIsTheFoodsOwnPieceThenItsMiddleSize() {
        // K-1485 (ADR-277 Ek 6): "2 yumurta" comes with the measure "piece" (data/coach/tools.json: piece when none was written).
        MeasureWords words = MeasureWords.load();
        for (String said : java.util.List.of("piece", "pieces", "adet", "tane", "parça", "pc")) {
            assertThat(words.units(said)).as(said).containsExactly("piece", MealEstimates.SIZED_PIECE);
        }
        assertThat(words.units("dilim")).doesNotContain(MealEstimates.SIZED_PIECE);
        assertThat(words.isMeasure("sized")).as("the unit is no word a person writes").isFalse();
    }

    @Test
    void aFoodsWordsLoseTheMeasuresLeftInThem() {
        // K-1484 live: the model wrote "dilim pide" and "two slices of toast" as the food.
        MeasureWords words = MeasureWords.load();
        assertThat(words.without("dilim pide")).isEqualTo("pide");
        assertThat(words.without("çay bardağı süt")).as("a two-word measure").isEqualTo("süt");
        assertThat(words.without("two slices of toast")).isEqualTo("two of toast");
        assertThat(words.without("bir kase yoğurt")).isEqualTo("bir yoğurt");
        assertThat(words.without("çay")).as("tea is a drink, a çay bardağı a measure").isEqualTo("çay");
        assertThat(words.without("su")).isEqualTo("su");
    }
}
