package app.keel.nutrition;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/**
 * A food the coach may offer, read by every name it goes by (K-1485, ADR-277 Ek 6): its stored name and the names file's names and aliases in
 * every language (K-1287). "yumurta" is held whole by USDA's egg through its Turkish name; folded as the search folds (K-1213) and with the
 * Turkish possessive as the search reads it (K-1326). The names never leave in a reply.
 */
class FoodMatchTests {

    private static final FoodFinder.FoodMatch EGG = new FoodFinder.FoodMatch("fdc:171287", "Egg, whole, raw, fresh", null,
            List.of("Egg", "Yumurta", "tavuk yumurtası"));
    private static final FoodFinder.FoodMatch MILK = new FoodFinder.FoodMatch("fdc:171265", "Milk, whole, 3.25% milkfat, with added vitamin D", null,
            List.of("Whole milk", "Süt", "tam yağlı süt", "inek sütü"));
    private static final FoodFinder.FoodMatch FETA = new FoodFinder.FoodMatch("fdc:173420", "Cheese, feta", null,
            List.of("Feta cheese", "Beyaz peynir", "peynir", "feta peyniri"));

    @Test
    void aWordOfAnotherLanguagesNameIsHeldWhole() {
        assertThat(EGG.holdsWhole(List.of("yumurta"))).isTrue();
        assertThat(MILK.holdsWhole(List.of("süt"))).isTrue();
        assertThat(FETA.holdsWhole(List.of("beyaz", "peynir"))).isTrue();
        assertThat(EGG.holdsWhole(List.of("egg"))).as("the stored name as before").isTrue();
        assertThat(EGG.holdsWhole(List.of("eggs"))).as("a plural either way, as before").isTrue();
    }

    @Test
    void foldedAsTheSearchFoldsAndWithTheTurkishPossessive() {
        assertThat(MILK.holdsWhole(List.of("sut"))).as("a keyboard without the Turkish letters").isTrue();
        assertThat(new FoodFinder.FoodMatch("x:1", "Köy Yumurtası", "Brand").holdsWhole(List.of("yumurta"))).as("yumurta + sı (K-1326)").isTrue();
        assertThat(new FoodFinder.FoodMatch("x:2", "İnek sütü", null).holdsWhole(List.of("süt"))).isTrue();
    }

    @Test
    void everyWordInOneNameNotAcrossThem() {
        assertThat(EGG.holdsWhole(List.of("yumurta", "egg"))).as("two names, one word each: no name holds both").isFalse();
        assertThat(EGG.holdsWhole(List.of("yumurtalık"))).as("a part of a word is not the word").isFalse();
        assertThat(MILK.holdsWhole(List.of("süt", "tozu"))).isFalse();
    }

    @Test
    void namedByTheWordsWhenANameOrAnAliasIsThem() {
        assertThat(EGG.isNamed(List.of("yumurta"))).isTrue();
        assertThat(EGG.isNamed(List.of("eggs"))).as("its singular").isTrue();
        assertThat(FETA.isNamed(List.of("peynir"))).as("an alias").isTrue();
        assertThat(MILK.isNamed(List.of("yarım", "yağlı", "süt"))).isFalse();
        assertThat(new FoodFinder.FoodMatch("tr:pide", "Pide", null).isNamed(List.of("pide"))).as("the stored name, as before").isTrue();
    }

    @Test
    void theNamesStayOnTheServer() {
        assertThat(JsonMapper.builder().build().writeValueAsString(EGG)).isEqualTo("{\"id\":\"fdc:171287\",\"name\":\"Egg, whole, raw, fresh\"}");
        assertThat(new FoodFinder.FoodMatch("x:1", "Pide", null).names()).isEmpty();
    }
}
