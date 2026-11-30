package app.keel.nutrition;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;

/** The search's SQL (K-1061) read without a database: every placeholder has a value, typos are asked for only when asked. */
class FoodSearchStatementTests {

    private static final FoodRanking.Weights WEIGHTS = FoodScoringTests.WEIGHTS;
    private static final FoodStore.Searcher US = new FoodStore.Searcher(Optional.empty(), Optional.of("US"));

    private static FoodStore.Statement statement(String query, boolean typos) {
        return FoodStore.statement(FoodSearchTerms.of(query), US, typos, 100, WEIGHTS);
    }

    /** The :names in the SQL outside quoted text and comments (the regex class "[[:space:]]" is quoted text). */
    private static Set<String> placeholders(String sql) {
        String bare = sql.replaceAll("--[^\n]*", "").replaceAll("'[^']*'", "''");
        Set<String> names = new HashSet<>();
        Matcher match = Pattern.compile("(?<!:):([a-zA-Z][a-zA-Z0-9]*)").matcher(bare);
        while (match.find()) {
            names.add(match.group(1));
        }
        return names;
    }

    @Test
    void everyPlaceholderHasAValueAndEveryValueAPlaceholder() {
        for (String query : new String[] {"egg", "rice white", "Chicken breast raw", "100%_pure", "ülker gofret", "bananas"}) {
            for (boolean typos : new boolean[] {false, true}) {
                FoodStore.Statement statement = statement(query, typos);

                assertThat(statement.sql()).doesNotContain("{", "}");
                assertThat(placeholders(statement.sql())).as(query + " typos=" + typos).isEqualTo(statement.params().keySet());
            }
        }
    }

    @Test
    void aKnownWordIsNotAskedAboutForTypos() {
        // K-1286: "pide" named enough exact finds; the typo read asks only about the other word.
        FoodStore.Statement statement = FoodStore.statement(FoodSearchTerms.of("pide chiken").withKnown(Set.of(0)), US, true, 100, WEIGHTS);

        assertThat(statement.sql()).doesNotContain(":t0").contains("cast(:t1 as text) <% f.search_text");
        assertThat(placeholders(statement.sql())).isEqualTo(statement.params().keySet());
    }

    @Test
    void aProductOfAnotherRegionIsPushedDownInThePoolToo() {
        // K-1325: the pool's cut reads the same rule, so foreign products do not fill the pool ahead of the region's own.
        FoodStore.Statement statement = statement("ayran", false);

        assertThat(statement.sql()).contains("case when source = 'BRANDED' and cast(:region as text) <> '' and region <> cast(:region as text) then cast(:foreignPenalty as int) else 0 end");
        assertThat(statement.params()).containsEntry("foreignPenalty", WEIGHTS.foreignProductPenalty());
    }

    @Test
    void theNameInTheSearchersLanguageRanksThePoolAndTheBrandBonusReadsIt() {
        // K-1287: the pool's coarse rank is the best of the own name and the name in the searcher's language.
        FoodStore.Statement statement = FoodStore.statement(FoodSearchTerms.of("bal"),
                new FoodStore.Searcher(Optional.empty(), Optional.of("TR"), Optional.of("tr")), false, 100, WEIGHTS, true);

        assertThat(statement.params()).containsEntry("lang", "tr");
        assertThat(statement.sql()).contains("left join nutrition.food_name fn on fn.food_id = matching.id and fn.lang = cast(:lang as text)")
                .contains("nutrition.fold_text(fn.name) as folded_local").contains("when folded_local = cast(:whole as text)")
                .contains("and spaced_local not like '% ' || cast(:firstLike as text) || '%' then cast(:brandBonus as int)");
        assertThat(placeholders(statement.sql())).isEqualTo(statement.params().keySet());
        assertThat(statement("bal", false).params()).as("no language").containsEntry("lang", "");
    }

    @Test
    void theWholeWordAnywhereRanksThePoolAndInTurkishItsPossessiveFormsToo() {
        // K-1326: the pool's coarse rank reads a later whole word (and, in Turkish, bal + ı) as step 3.
        FoodStore.Statement turkish = FoodStore.statement(FoodSearchTerms.of("bal").inTurkish(),
                new FoodStore.Searcher(Optional.empty(), Optional.of("TR"), Optional.of("tr")), false, 100, WEIGHTS, true);
        FoodStore.Statement english = statement("egg", false);

        assertThat((String[]) turkish.params().get("exactWords")).containsExactly("% bal %", "% bali %");
        assertThat((String[]) english.params().get("exactWords")).as("English keeps ADR-085's order").isEmpty();
        assertThat(turkish.sql()).contains("like any (cast(:exactWords as text[])) then 3");
        assertThat(placeholders(turkish.sql())).isEqualTo(turkish.params().keySet());
    }

    @Test
    void theMatchesAreCutCheaplyBeforeTheCostlyScoreGenericFoodsAndTheRegionsOwnFirst() {
        // K-1410: "cheddar" matched 43,639 rows and every one was folded and scored (12 s on production); the cut reads only stored text.
        FoodStore.Statement statement = FoodStore.statement(FoodSearchTerms.of("cheddar"), US, false, 100, WEIGHTS, true);

        assertThat(statement.sql()).contains("with cut as materialized (").contains("matching as materialized (")
                .contains("order by (f.source = 'BRANDED'), (f.source = 'BRANDED' and cast(:region as text) <> '' and f.region <> cast(:region as text)),")
                .contains("limit :prefilter)").contains("spaced as materialized (");
        assertThat(statement.params()).containsEntry("prefilter", WEIGHTS.prefilter());
        assertThat(WEIGHTS.prefilter()).as("many times the pool, so the costly score still chooses").isGreaterThanOrEqualTo(10 * WEIGHTS.pool());
        assertThat(placeholders(statement.sql())).isEqualTo(statement.params().keySet());
    }

    @Test
    void aQueryOfOnlyShortWordsReadsTheGenericFoodsAlone() {
        // K-1410: "et" matched half the table (32 s); two letters say a food ("et", "su", "un"), not a product, and no trigram index serves them.
        FoodStore.Statement shortOnly = FoodStore.statement(FoodSearchTerms.of("et"), US, false, 100, WEIGHTS, true);
        FoodStore.Statement mixed = FoodStore.statement(FoodSearchTerms.of("et sote"), US, false, 100, WEIGHTS, true);

        assertThat(shortOnly.sql()).contains("f.source <> 'BRANDED' and");
        assertThat(mixed.sql()).as("a longer word is served by the index").doesNotContain("f.source <> 'BRANDED' and");
        assertThat(WEIGHTS.shortWordLetters()).isEqualTo(3);
        assertThat(placeholders(shortOnly.sql())).isEqualTo(shortOnly.params().keySet());
    }

    @Test
    void aReadPastItsTimeLimitIsToldFromOtherFailuresAndAnsweredByTheGenericFoods() {
        // K-1410: PostgreSQL's statement timeout (57014), however deep Spring wraps it; any other failure is not one.
        var timeout = new org.springframework.dao.QueryTimeoutException("x", new java.sql.SQLException("canceling statement", "57014"));
        var other = new org.springframework.dao.DataAccessResourceFailureException("x", new java.sql.SQLException("gone", "08006"));

        assertThat(FoodStore.timedOut(timeout)).isTrue();
        assertThat(FoodStore.timedOut(other)).isFalse();
        assertThat(FoodStore.statement(FoodSearchTerms.of("cheddar"), US, false, 100, WEIGHTS, true, true).sql()).contains("f.source <> 'BRANDED' and");
        assertThat(WEIGHTS.timeoutMillis()).isPositive();
    }

    @Test
    void aTypoIsAskedForOnlyOnTheSecondRead() {
        FoodStore.Statement exact = statement("bananna", false);
        FoodStore.Statement typos = statement("bananna", true);

        assertThat(exact.sql()).doesNotContain("<%").doesNotContain("word_similarity");
        assertThat(typos.sql()).contains("cast(:t0 as text) <% f.search_text").contains("word_similarity(cast(:t0 as text), search_text)");
        assertThat(typos.params()).containsEntry("t0", "bananna");
    }

    @Test
    void onlyTheWordsThatMayHaveATypoAreAskedAboutAndTheLikenessFollowsTheFirstOfThem() {
        FoodStore.Statement statement = statement("egg chiken", true);

        assertThat(statement.sql()).as("egg is three letters").doesNotContain(":t0");
        assertThat(statement.sql()).contains("cast(:t1 as text) <% f.search_text").contains("word_similarity(cast(:t1 as text), search_text)");
    }

    @Test
    void everyWordMustMatchAndEachBringsItsPluralAndSingular() {
        FoodStore.Statement statement = statement("blueberries pancakes", false);

        assertThat(statement.sql()).contains("f.search_text like any (cast(:w0 as text[])) and f.search_text like any (cast(:w1 as text[]))");
        assertThat((String[]) statement.params().get("w0")).containsExactly("%blueberries%", "%blueberry%");
        assertThat((String[]) statement.params().get("w1")).containsExactly("%pancakes%", "%pancake%");
        assertThat(statement.params()).containsEntry("firstLike", "blueberries").containsEntry("firstLikeS", "blueberry").containsEntry("wholeS", "blueberry pancake");
    }

    @Test
    void theRegionAndTheWeightsAreParametersNotText() {
        FoodStore.Statement statement = statement("egg", false);

        assertThat(statement.params()).containsEntry("region", "US").containsEntry("rankStep", WEIGHTS.rankStep())
                .containsEntry("genericBonus", WEIGHTS.genericBonus()).containsEntry("brandBonus", WEIGHTS.brandBonus())
                .containsEntry("regionBonus", WEIGHTS.regionBonus()).containsEntry("pool", 100);
        assertThat(FoodStore.statement(FoodSearchTerms.of("egg"), FoodStore.Searcher.ANYONE, false, 100, WEIGHTS).params()).containsEntry("region", "");
    }
}
