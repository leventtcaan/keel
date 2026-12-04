package app.keel.nutrition;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

/**
 * The unit a person's measure word names for a food (ADR-277 #3, #6, K-1480): g, ml and oz as they are, else one of the food's own
 * servings of one ("1 slice", "1 piece (280 g)") whose measure is the word, singular or plural. Nothing else: a slice is not a piece,
 * two slices are not a serving of "2 slices" — the draft then is none and the person picks on the meal screen.
 */
class MealEstimatesTests {

    private static final List<String> PIDE = List.of("1 piece (280 g)");
    private static final List<String> BREAD = List.of("1 slice", "1 cup, cubed", "2 slices (56 g)", "1 oz");

    @Test
    void gramsMillilitresAndOuncesAreThemselves() {
        assertThat(MealEstimates.unitOf(BREAD, "g")).contains("g");
        assertThat(MealEstimates.unitOf(BREAD, " ML ")).contains("ml");
        assertThat(MealEstimates.unitOf(List.of(), "oz")).contains("oz");
    }

    @Test
    void aMeasureWordIsTheFoodsServingOfOneOfIt() {
        assertThat(MealEstimates.unitOf(BREAD, "slice")).contains("1 slice");
        assertThat(MealEstimates.unitOf(BREAD, "Slices")).contains("1 slice");
        assertThat(MealEstimates.unitOf(BREAD, "cup")).contains("1 cup, cubed");
        assertThat(MealEstimates.unitOf(PIDE, "piece")).contains("1 piece (280 g)");
    }

    @Test
    void aWordNoServingOfOneNamesIsNoUnit() {
        assertThat(MealEstimates.unitOf(PIDE, "slice")).isEmpty();
        assertThat(MealEstimates.unitOf(PIDE, "dilim")).isEmpty();
        assertThat(MealEstimates.unitOf(BREAD, "bowl")).isEmpty();
        assertThat(MealEstimates.unitOf(List.of("2 slices (56 g)"), "slice")).as("a serving of two is not one slice").isEmpty();
        assertThat(MealEstimates.unitOf(BREAD, " ")).isEqualTo(Optional.empty());
    }

    @Test
    void aMeasureWordInTurkishOrAnotherEnglishFormIsReadThroughTheMeasureWords() {
        // K-1484 (ADR-277 Ek 4: "dilim" found nothing): the words are data (data/food/measure-words.json, K2), the units the database's.
        assertThat(MealEstimates.unitOf(BREAD, "dilim")).contains("1 slice");
        assertThat(MealEstimates.unitOf(BREAD, "DİLİM")).contains("1 slice");
        assertThat(MealEstimates.unitOf(PIDE, "adet")).contains("1 piece (280 g)");
        assertThat(MealEstimates.unitOf(PIDE, "tane")).contains("1 piece (280 g)");
        assertThat(MealEstimates.unitOf(List.of("1 bowl (250 g)"), "kase")).contains("1 bowl (250 g)");
        assertThat(MealEstimates.unitOf(List.of("1 tbsp"), "tablespoon")).contains("1 tbsp");
        assertThat(MealEstimates.unitOf(List.of("1 serving"), "porsiyon")).contains("1 serving");
        assertThat(MealEstimates.unitOf(BREAD, "gram")).contains("g");
        assertThat(MealEstimates.unitOf(PIDE, "dilim")).as("a slice the food does not have is still none").isEmpty();
    }

    @Test
    void aTurkishHouseholdMeasureIsTheFoodsOwnWhenItsKindHasOne() {
        // tr-measures.json: milk is a liquid, so a su bardağı of it is known; a dish of no kind has none (nothing guessed).
        assertThat(MealEstimates.unitOf("Milk, whole, 3.25% milkfat", List.of("1 cup"), "bardak")).contains("tr:su-bardagi");
        assertThat(MealEstimates.unitOf("Süt", List.of(), "su bardağı")).contains("tr:su-bardagi");
        assertThat(MealEstimates.unitOf("Yogurt, plain, whole milk", List.of(), "yemek kaşığı")).contains("tr:yemek-kasigi");
        assertThat(MealEstimates.unitOf("Kıymalı pide", PIDE, "bardak")).isEmpty();
    }

    @Test
    void aCountWithoutAMeasureIsTheFoodsMiddleSizeWhenItHasSizes() {
        // K-1485 (ADR-277 Ek 6): "2 yumurta", "a banana" — the piece the app itself starts at (FoodPortions, ADR-090 #5: the size people mean),
        // only when the food comes in sizes. Its own "1 piece" serving comes first; no sizes, no count: the person picks.
        List<String> egg = List.of("1 extra large", "1 large", "1 medium", "1 small", "1 jumbo", "1 cup");
        Optional<String> large = Optional.of("1 large");
        assertThat(MealEstimates.unitOf("Egg, whole, raw, fresh", egg, large, "piece")).contains("1 large");
        assertThat(MealEstimates.unitOf("Egg, whole, raw, fresh", egg, large, "adet")).contains("1 large");
        assertThat(MealEstimates.unitOf("Egg, whole, raw, fresh", egg, large, "tane")).contains("1 large");
        assertThat(MealEstimates.unitOf("Egg, whole, raw, fresh", egg, large, "pieces")).contains("1 large");
        assertThat(MealEstimates.unitOf("Kıymalı pide", PIDE, Optional.of("1 small"), "adet")).as("its own piece first").contains("1 piece (280 g)");
        assertThat(MealEstimates.unitOf("Bread, white", BREAD, Optional.empty(), "piece")).as("no sizes: no count").isEmpty();
        assertThat(MealEstimates.unitOf("Egg, whole, raw, fresh", egg, large, "bowl")).as("a measure it lacks is not a count").isEmpty();
        assertThat(MealEstimates.unitOf("Egg, whole, raw, fresh", egg, large, "slice")).isEmpty();
    }

    @Test
    void aPortionOfADishIsItsOnePlateOrBowl() {
        // K-1485: tr-dishes.json's serving is the dish's standard portion ("bir porsiyon menemen" is its "1 plate (220 g)").
        assertThat(MealEstimates.unitOf("Menemen", List.of("1 plate (220 g)"), "porsiyon")).contains("1 plate (220 g)");
        assertThat(MealEstimates.unitOf("Mercimek çorbası", List.of("1 bowl (250 g)"), "serving")).contains("1 bowl (250 g)");
        assertThat(MealEstimates.unitOf("Pilav", List.of("1 serving (150 g)", "1 plate (160 g)"), "porsiyon")).as("its own serving first").contains("1 serving (150 g)");
        assertThat(MealEstimates.unitOf("Kıymalı pide", PIDE, "porsiyon")).as("a piece is no portion").isEmpty();
    }
}
