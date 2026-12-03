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
}
