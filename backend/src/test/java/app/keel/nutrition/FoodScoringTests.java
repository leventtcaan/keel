package app.keel.nutrition;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import java.util.Properties;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;
import org.springframework.core.io.ClassPathResource;

/**
 * The text score of the food search read off every word of the query (K-1208): no database, the weights are the ones of application.yml.
 * The foods are written as (name, brand, source); the score is what {@link FoodScoring#score} says of them.
 */
class FoodScoringTests {

    static final FoodScoring.Settings SETTINGS;
    static final FoodRanking.Weights WEIGHTS;

    static {
        YamlPropertiesFactoryBean yaml = new YamlPropertiesFactoryBean();
        yaml.setResources(new ClassPathResource("application.yml"));
        Properties properties = yaml.getObject();
        Binder binder = new Binder(new MapConfigurationPropertySource(properties));
        SETTINGS = binder.bind("keel.nutrition.search.score", FoodScoring.Settings.class).get();
        WEIGHTS = binder.bind("keel.nutrition.search", FoodRanking.Weights.class).get();
    }

    private static double score(String query, String name, String brand, String source) {
        return FoodScoring.score(name, brand, source, false, FoodSearchTerms.of(query), SETTINGS, WEIGHTS);
    }

    @Test
    void aGenericFoodBeatsEveryBrandedNameThatHoldsTheSameWords() {
        double generic = score("chicken breast", "Chicken, breast, raw", null, "FOUNDATION");

        // A flood of products: the name is the query itself, or the query and more, from any brand.
        assertThat(score("chicken breast", "Chicken Breast", "Tyson", "BRANDED")).isLessThan(generic);
        for (String name : new String[] {"Chicken breast fillets", "Chicken breast nuggets, breaded", "Grilled chicken breast strips", "Chicken Breast Tenders"}) {
            assertThat(score("chicken breast", name, "Perdue", "BRANDED")).as(name).isLessThan(generic);
        }
    }

    @Test
    void theSecondWordChangesTheOrder() {
        // Both start with "chicken" and hold "breast": the one with the words side by side in the query's order is first.
        double together = score("chicken breast", "Chicken breast meal", null, "BRANDED");
        double apart = score("chicken breast", "Chicken meal with breast", null, "BRANDED");
        double reversed = score("chicken breast", "Breast of chicken meal", null, "BRANDED");

        assertThat(together).isGreaterThan(apart);
        assertThat(apart).isGreaterThan(reversed);
        // The same name for another second word: "chicken soup" is not helped by "breast".
        assertThat(score("chicken soup", "Chicken breast meal", null, "BRANDED")).isLessThan(score("chicken soup", "Chicken soup, canned", null, "BRANDED"));
    }

    @Test
    void aWordThatStartsAWordOfTheNameBeatsOneInsideIt() {
        assertThat(score("breast", "Chicken, breast", null, "BRANDED")).isGreaterThan(score("breast", "Chicken breastbone", null, "BRANDED"));
        assertThat(score("egg", "Egg, whole, raw", null, "FOUNDATION")).isGreaterThan(score("egg", "Eggplant, raw", null, "FOUNDATION"));
        assertThat(score("egg", "Eggplant, raw", null, "FOUNDATION")).isGreaterThan(score("egg", "Deggy bread", null, "FOUNDATION"));
    }

    @Test
    void theNameThatIsTheQueryBeatsALongerOneAndAPluralIsTheSingular() {
        assertThat(score("egg", "Eggs", "Kirkland", "BRANDED")).isGreaterThan(score("egg", "Eggs, scrambled with cheese and ham", "Kirkland", "BRANDED"));
        assertThat(score("eggs", "Egg, whole, raw", null, "FOUNDATION")).isCloseTo(score("egg", "Egg, whole, raw", null, "FOUNDATION"), org.assertj.core.data.Offset.offset(1e-9));
    }

    @Test
    void adr085RuleChickenNamesThatStartWithItBeforeOneHoldingItLaterAndFoundationBeforeBranded() {
        // FoodMappingTests.searchFindsEveryWordAndPutsNamesThatStartWithItFirst, without a database.
        double roasted = score("chicken", "Chicken breast, roasted", null, "FOUNDATION");
        double nuggets = score("chicken", "Chicken nuggets", "Frozen Brand", "BRANDED");
        double later = score("chicken", "Rice with chicken", null, "SR_LEGACY");

        assertThat(roasted).isGreaterThan(nuggets);
        assertThat(nuggets).isGreaterThan(later);
    }

    @Test
    void adr085RuleRiceFirstWordAndCommaBeforeFirstWordBeforeAWordLaterInTheName() {
        // FoodSearchRankingTests.aNameThatStartsWithTheWordComesBeforeOneThatHoldsItLater: a better source does not overturn the word.
        for (String query : new String[] {"rice", "rice white"}) {
            double comma = score(query, "Rice, white, long-grain, cooked", null, "SR_LEGACY");
            double flour = score(query, "Rice flour, white", null, "FOUNDATION");

            assertThat(comma).as(query).isGreaterThan(flour);
        }
        assertThat(score("rice", "Rice flour, white", null, "FOUNDATION")).isGreaterThan(score("rice", "Brown rice, cooked", null, "FOUNDATION"));
    }

    @Test
    void adr085RuleEggTheNameThenTheCommaFormThenNamesThatStartWithTheLettersThenALaterWord() {
        // FoodSearchRankingTests.theWholeFoodComesBeforeTheFoodsThatOnlyStartWithTheLetters.
        double[] order = {score("egg", "Egg", null, "SR_LEGACY"), score("egg", "Egg, whole, raw", null, "FOUNDATION"),
                score("egg", "Eggnog", null, "FOUNDATION"), score("egg", "Eggplant, raw", null, "FOUNDATION"),
                score("egg", "Fried egg sandwich", null, "FOUNDATION")};

        for (int i = 1; i < order.length; i++) {
            assertThat(order[i - 1]).as("place " + i).isGreaterThan(order[i]);
        }
    }

    @Test
    void aPluralNameIsTheWordItselfNotAPrefixOfIt() {
        // K-1061: the product that is exactly "Eggs" outranks "Eggplant", for "egg" and for "eggs".
        for (String query : new String[] {"egg", "eggs"}) {
            assertThat(score(query, "Eggs", "Kirkland", "BRANDED")).as(query).isGreaterThan(score(query, "Eggplant, raw", null, "FOUNDATION"));
        }
        assertThat(FoodScoring.tier("eggs", List.of("egg"))).isZero();
        assertThat(score("eggs", "Eggs", null, "SR_LEGACY")).isGreaterThan(score("eggs", "Eggplant, raw", null, "FOUNDATION"));
        assertThat(score("eggs", "Eggs", null, "SR_LEGACY")).isGreaterThan(score("eggs", "Egg, whole, raw", null, "FOUNDATION"));
        // The generic food of the singular still leads the product called Eggs (ADR-085 #8, K-1061).
        assertThat(score("egg", "Egg, whole, raw", null, "FOUNDATION")).isGreaterThan(score("egg", "Eggs", "Kirkland", "BRANDED"));
        // "apple": Apples and "Apple, raw" before "Applesauce".
        assertThat(score("apple", "Apples", "Farm", "BRANDED")).isGreaterThan(score("apple", "Applesauce, canned", null, "FOUNDATION"));
        assertThat(score("apple", "Apple, raw", null, "FOUNDATION")).isGreaterThan(score("apple", "Applesauce, canned", null, "FOUNDATION"));
        // ADR-085 #8: first word and a comma ("Rice, white") is a better step than the first word alone ("Rice cakes").
        assertThat(score("rice", "Rice, white, cooked", null, "SR_LEGACY")).isGreaterThan(score("rice", "Rice cakes", null, "SR_LEGACY"));
    }

    @Test
    void theSourceBreaksTheTieFoundationFirst() {
        double foundation = score("rice", "Rice, white", null, "FOUNDATION");
        double legacy = score("rice", "Rice, white", null, "SR_LEGACY");
        double survey = score("rice", "Rice, white", null, "FNDDS");
        double branded = score("rice", "Rice, white", "Uncle", "BRANDED");

        assertThat(foundation).isGreaterThan(legacy);
        assertThat(legacy).isGreaterThan(survey);
        assertThat(survey).isGreaterThan(branded);
    }

    @Test
    void aBrandWordWinsTheProduct() {
        double product = score("chobani yogurt", "Greek Yogurt, Strawberry", "Chobani", "BRANDED");
        double other = score("chobani yogurt", "Greek Yogurt, Strawberry", "Fage", "BRANDED");

        assertThat(product).isGreaterThan(other + WEIGHTS.brandBonus() - 1.0);
    }

    @Test
    void aFoodIsScoredByTheBestOfItsNames() {
        // K-1287: USDA's Honey named "Bal" in Turkish is the thing "bal" asks for, ahead of every name that only starts with it.
        java.util.List<String> honey = java.util.List.of("Honey", "Bal", "süzme bal");
        FoodSearchTerms bal = FoodSearchTerms.of("bal");

        assertThat(FoodScoring.best(honey, null, "SR_LEGACY", false, false, bal, SETTINGS, WEIGHTS))
                .isGreaterThan(score("bal", "Balsamic vinegar", null, "SR_LEGACY"))
                .isGreaterThan(FoodScoring.score("Çiçek Balı", "Balparmak", "BRANDED", true, bal, SETTINGS, WEIGHTS));
        assertThat(FoodScoring.best(honey, null, "SR_LEGACY", false, false, FoodSearchTerms.of("honey"), SETTINGS, WEIGHTS))
                .isEqualTo(score("honey", "Honey", null, "SR_LEGACY"));
    }

    @Test
    void inTurkishAWordWithItsPossessiveSuffixIsTheWordItself() {
        // K-1326: "Çiçek Balı" is honey (bal + ı); it comes before "Baldo Pirinç", whose name only starts with the letters.
        FoodSearchTerms bal = FoodSearchTerms.of("bal").inTurkish();

        assertThat(FoodScoring.score("Çiçek Balı", "Balparmak", "BRANDED", true, bal, SETTINGS, WEIGHTS))
                .isGreaterThan(FoodScoring.score("Baldo Pirinç", "Metro Chef", "BRANDED", true, bal, SETTINGS, WEIGHTS));
        assertThat(FoodScoring.score("İnek sütü", null, "BRANDED", true, FoodSearchTerms.of("süt").inTurkish(), SETTINGS, WEIGHTS))
                .as("sütü is süt").isGreaterThan(FoodScoring.score("Sütlaç", null, "BRANDED", true, FoodSearchTerms.of("süt").inTurkish(), SETTINGS, WEIGHTS));
        assertThat(FoodScoring.score("Çiçek Balı", "Balparmak", "BRANDED", true, FoodSearchTerms.of("bal"), SETTINGS, WEIGHTS))
                .as("not in English").isLessThan(FoodScoring.score("Baldo Pirinç", "Metro Chef", "BRANDED", true, FoodSearchTerms.of("bal"), SETTINGS, WEIGHTS));
    }

    @Test
    void inTurkishALaterHeadWordStandsWithANameThatStartsWithTheLetters() {
        // K-1326: a Turkish name puts its head word last; English keeps ADR-085's order.
        assertThat(FoodScoring.tier("cicek bali", java.util.List.of("bal"), true)).isEqualTo(3);
        assertThat(FoodScoring.tier("suzme yogurt", java.util.List.of("yogurt"), true)).isEqualTo(3);
        assertThat(FoodScoring.tier("cicek bali", java.util.List.of("bal"), false)).isEqualTo(4);
    }

    @Test
    void aBrandThatRepeatsTheFoodWordEarnsNoBrandBonus() {
        // ADR-100 #2b (moved to K-1287): "Honey (Rice's Honey, LLC)" was put ahead of USDA's Honey by the brand bonus; the word names the food.
        double repeating = score("honey", "Honey", "Rice's Honey, LLC", "BRANDED");
        double plain = score("honey", "Honey", "Acme", "BRANDED");

        assertThat(repeating).isCloseTo(plain, org.assertj.core.data.Offset.offset(1e-9));
        assertThat(score("honey", "Honey", null, "SR_LEGACY")).isGreaterThan(repeating);
        assertThat(FoodScoring.brandNamed(java.util.List.of("Greek Yogurt, Strawberry"), "chobani", "chobani")).as("a brand word still wins").isTrue();
    }

    @Test
    void aQueryWordThatNamesFoodsIsKnownAndAMisspellingIsNot() {
        // K-1286, ADR-100 #2a: "pide" is a word of the generic foods found, so "Pie" is not offered as its look-alike; "chiken" is one junk name's word.
        assertThat(FoodScoring.knownWords(FoodSearchTerms.of("pide"), java.util.List.of("Kıymalı pide", "Kiymali Mini Pide", "Pide, cheese"), 2))
                .containsExactly(0);
        assertThat(FoodScoring.knownWords(FoodSearchTerms.of("chiken breast"), java.util.List.of("Chiken breast fillet", "Chicken breast, raw"), 2))
                .containsExactly(1);
        assertThat(FoodScoring.knownWords(FoodSearchTerms.of("pide"), java.util.List.of("Kıymalı pide"), 2)).isEmpty();
        // Before the folded text is filled the query keeps its Turkish letters (ofLegacy); the word is still known.
        assertThat(FoodScoring.knownWords(FoodSearchTerms.ofLegacy("köfte"), java.util.List.of("Çiğ köfte"), 1)).containsExactly(0);
    }

    @Test
    void aKnownWordIsNotMatchedByALookAlike() {
        FoodSearchTerms known = FoodSearchTerms.of("pide").withKnown(java.util.Set.of(0));

        assertThat(known.fuzzy(0)).isFalse();
        assertThat(FoodScoring.score("Pie", null, "SR_LEGACY", false, known, SETTINGS, WEIGHTS))
                .isLessThan(FoodScoring.score("Kıymalı pide", null, "RECIPE", false, known, SETTINGS, WEIGHTS));
        assertThat(known.singulars().fuzzy(0)).as("the singular reading keeps the word known").isFalse();
    }

    @Test
    void aTypoCostsButAGenericFoodSpelledAlikeStillBeatsSloppyExactNames() {
        double alike = score("chiken breast", "Chicken, breast, raw", null, "FOUNDATION");
        double exactJunk = score("chiken breast", "Chiken breast fillet", "X", "BRANDED");

        assertThat(alike).isGreaterThan(exactJunk);
        assertThat(alike).isLessThan(score("chicken breast", "Chicken, breast, raw", null, "FOUNDATION"));
    }

    @Test
    void aProductOfAnotherRegionScoresUnderEveryMatchOfTheUsersOwn() {
        // K-1325: the best name a foreign product can have, under the weakest match a product of the user's region can have.
        FoodSearchTerms terms = FoodSearchTerms.of("yogurt");
        double foreign = FoodScoring.score("Yogurt", "Blue Hill Yogurt", "BRANDED", false, true, terms, SETTINGS, WEIGHTS);
        double weakLocal = FoodScoring.score("Meyveli yogurtlu icecek", "Sutas", "BRANDED", true, false, terms, SETTINGS, WEIGHTS);
        double generic = FoodScoring.score("Yogurt, plain, whole milk", null, "SR_LEGACY", false, false, terms, SETTINGS, WEIGHTS);

        assertThat(foreign).isLessThan(weakLocal).isLessThan(generic);
        assertThat(FoodScoring.score("Yogurt", "Blue Hill Yogurt", "BRANDED", false, false, terms, SETTINGS, WEIGHTS) - foreign)
                .isCloseTo(WEIGHTS.foreignProductPenalty(), org.assertj.core.data.Offset.offset(1e-9));
    }

    @Test
    void theUsersRegionAddsItsBonus() {
        FoodSearchTerms terms = FoodSearchTerms.of("kefir");

        assertThat(FoodScoring.score("Kefir plain", "Pinar", "BRANDED", true, terms, SETTINGS, WEIGHTS)
                - FoodScoring.score("Kefir plain", "Pinar", "BRANDED", false, terms, SETTINGS, WEIGHTS)).isCloseTo(WEIGHTS.regionBonus(), org.assertj.core.data.Offset.offset(1e-9));
    }

    @Test
    void editDistanceCountsOneLetterInsertedDeletedOrChanged() {
        assertThat(FoodScoring.distance("chiken", "chicken")).isEqualTo(1);
        assertThat(FoodScoring.distance("avacado", "avocado")).isEqualTo(1);
        assertThat(FoodScoring.distance("bananna", "banana")).isEqualTo(1);
        assertThat(FoodScoring.distance("beans", "beef")).isEqualTo(3);
        assertThat(FoodScoring.distance("", "ab")).isEqualTo(2);
    }

    @Test
    void settingsThatCannotScoreAreRefused() {
        Map<String, Integer> bonus = Map.of("FOUNDATION", 1);

        assertThatThrownBy(() -> new FoodScoring.Settings(1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, bonus, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new FoodScoring.Settings(1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, null, 1, 1, 1, 1, 1, 14, 1, 1, 1, 1)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new FoodScoring.Settings(1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, bonus, 1, 1, 0, 1, 1, 14, 1, 1, 1, 1)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new FoodScoring.Settings(1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, bonus, 1, 1, 1, 1, 1, 14, 1, 1, 0, 1)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new FoodScoring.Settings(1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, bonus, 1, 1, 1, 1, 1, 14, 1, 1, 1, -1)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new FoodScoring.Settings(1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, bonus, 1, 1, 1, 1, 1, 14, 0, 1, 1, 1)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void aRecentLogWeighsMoreThanAnOldOne() {
        // The weight of a log is decided by the database (exp decay); what the ranking does with a fractional weight is decided here.
        assertThat(FoodRanking.bonus(new FoodRanking.Popularity(0.5, 0), WEIGHTS)).isEqualTo(4);
        assertThat(FoodRanking.bonus(new FoodRanking.Popularity(0.95, 0), WEIGHTS)).isGreaterThan(FoodRanking.bonus(new FoodRanking.Popularity(0.2, 0), WEIGHTS));
        assertThat(FoodRanking.bonus(new FoodRanking.Popularity(0.01, 0), WEIGHTS)).isZero();
    }
}
