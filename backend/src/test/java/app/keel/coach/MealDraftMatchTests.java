package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.nutrition.FoodFinder;
import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * The food a coach's meal draft takes without asking (K-1484, ADR-277 Ek 5): the one food whose name holds the words whole, or the one
 * whose name is the words. Two alike ("pide": Kıymalı pide, Kaşarlı pide) are not guessed: the person picks (ADR-277 Ek 4 finding).
 */
class MealDraftMatchTests {

    private static FoodFinder.FoodMatch food(String id, String name) {
        return new FoodFinder.FoodMatch(id, name, null);
    }

    private static final FoodFinder.FoodMatch KIYMALI = food("tr:kiymali-pide", "Kıymalı pide");
    private static final FoodFinder.FoodMatch KASARLI = food("tr:kasarli-pide", "Kaşarlı pide");
    private static final FoodFinder.FoodMatch MERCIMEK = food("tr:mercimek-corbasi", "Mercimek çorbası");
    private static final FoodFinder.FoodMatch EZOGELIN = food("tr:ezogelin-corbasi", "Ezogelin çorbası");

    @Test
    void oneFoodThatHoldsTheWordsIsSure() {
        assertThat(MealDraft.unambiguous(List.of("mercimek", "çorbası"), List.of(MERCIMEK, EZOGELIN))).contains(MERCIMEK);
        assertThat(MealDraft.unambiguous(List.of("kıymalı", "pide"), List.of(KIYMALI, KASARLI))).contains(KIYMALI);
    }

    @Test
    void twoFoodsThatHoldTheWordsAreNotGuessed() {
        assertThat(MealDraft.unambiguous(List.of("pide"), List.of(KIYMALI, KASARLI))).isEmpty();
        assertThat(MealDraft.unambiguous(List.of("egg"), List.of(food("fdc:1", "Egg, whole, raw, fresh"), food("fdc:2", "Egg, white, raw, fresh"))))
                .isEmpty();
    }

    @Test
    void amongThoseTheOneNamedByTheWordsIsSure() {
        FoodFinder.FoodMatch pide = food("tr:pide", "Pide");
        assertThat(MealDraft.unambiguous(List.of("pide"), List.of(KIYMALI, pide, KASARLI))).contains(pide);
    }

    @Test
    void noFoodThatHoldsTheWordsIsNoneSure() {
        assertThat(MealDraft.unambiguous(List.of("pide"), List.of(food("x:1", "Pita bread")))).isEmpty();
        assertThat(MealDraft.unambiguous(List.of("pide"), List.of())).isEmpty();
    }

    /** A generic food as the finder gives it (K-1485): its stored English name and the names file's names in every language. */
    private static FoodFinder.FoodMatch named(String id, String name, String... names) {
        return new FoodFinder.FoodMatch(id, name, null, List.of(names));
    }

    private static final FoodFinder.FoodMatch EGG = named("fdc:171287", "Egg, whole, raw, fresh", "Egg", "Yumurta", "tavuk yumurtası");
    private static final FoodFinder.FoodMatch WHOLE_MILK = named("fdc:171265", "Milk, whole, 3.25% milkfat, with added vitamin D", "Whole milk", "Süt",
            "tam yağlı süt", "inek sütü");
    private static final FoodFinder.FoodMatch SEMI_SKIMMED = named("fdc:171267", "Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin D",
            "Semi-skimmed milk", "Yarım yağlı süt", "light süt");

    @Test
    void aTurkishWordForAGenericFoodIsSureByItsTurkishName() {
        // ADR-277 Ek 5 finding: "yumurta" was never sure, the check read only the stored English name.
        FoodFinder.FoodMatch village = new FoodFinder.FoodMatch("off:1", "Köy Yumurtası", "Brand");
        assertThat(MealDraft.unambiguous(List.of("yumurta"), List.of(EGG, village))).as("among those that hold it, the one named so").contains(EGG);
        assertThat(MealDraft.unambiguous(List.of("süt"), List.of(WHOLE_MILK, SEMI_SKIMMED))).contains(WHOLE_MILK);
        assertThat(MealDraft.unambiguous(List.of("yarım", "yağlı", "süt"), List.of(WHOLE_MILK, SEMI_SKIMMED))).contains(SEMI_SKIMMED);
        assertThat(MealDraft.unambiguous(List.of("eggs"), List.of(EGG, food("fdc:2", "Egg, white, raw, fresh")))).as("in English too, by its English name")
                .contains(EGG);
    }

    @Test
    void whetherTheSureFoodIsSureByItsStoredNameIsSaid() {
        // K-1485: a weight needs the stored name to decide ("Pirinç" is raw rice by the names file; its stored name says raw).
        FoodFinder.FoodMatch raw = named("fdc:168877", "Rice, white, long-grain, regular, raw, enriched", "White rice", "Pirinç");
        FoodFinder.FoodMatch cooked = named("fdc:168878", "Rice, white, long-grain, regular, enriched, cooked", "Cooked white rice", "Pirinç (pişmiş)");

        DraftMealTool.Match pirinc = MealDraft.sureOf(List.of("pirinç"), List.of(raw, cooked));
        assertThat(pirinc.sure()).contains(raw);
        assertThat(pirinc.byOwnName()).isFalse();
        assertThat(MealDraft.sureOf(List.of("mercimek", "çorbası"), List.of(MERCIMEK, EZOGELIN)).byOwnName()).isTrue();
        assertThat(MealDraft.sureOf(List.of("pide"), List.of(KIYMALI, KASARLI)).sure()).isEmpty();
    }

    @Test
    void threePilafsAreStillNotGuessed() {
        // "pilav" names none of them: each holds it (pilavı is pilav + ı, K-1326), none is it.
        List<FoodFinder.FoodMatch> pilafs = List.of(named("tr:bulgur-pilavi", "Bulgur pilavı", "bulgur pilaf"),
                named("tr:pirinc-pilavi", "Pirinç pilavı", "rice pilaf", "sade pilav"), named("tr:sehriyeli-pilav", "Şehriyeli pilav", "rice pilaf with vermicelli"));
        assertThat(MealDraft.unambiguous(List.of("pilav"), pilafs)).isEmpty();
        assertThat(MealDraft.unambiguous(List.of("sade", "pilav"), pilafs)).as("an alias that holds the words").contains(pilafs.get(1));
    }
}
