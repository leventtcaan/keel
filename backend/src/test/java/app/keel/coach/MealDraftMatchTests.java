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
}
