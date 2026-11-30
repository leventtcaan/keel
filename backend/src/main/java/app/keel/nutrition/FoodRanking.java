package app.keel.nutrition;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * How the food search orders what it found (K-1061, ADR-090 #1). The database scores the text of each candidate (how the
 * name matches, a generic food for a generic word, a brand for a brand word, the user's region); this adds what only the logs
 * know — the foods this user logs, and the foods many other accounts log — and cuts the list. Pure: the scores and counts come in.
 *
 * <p>A candidate's popularity is a bonus on its text score, never a match on its own: a food that does not hold the words is
 * not a candidate. The user's own logs count first (a point each up to a cap: the food they eat is the one they mean), the
 * logs of other accounts only from a minimum number of distinct accounts, by their logarithm and under one name-match step.
 * The ties the bonuses leave keep the database's order (source, shorter name).
 */
final class FoodRanking {

    /**
     * How a food is logged: by this user (each log weighs 1 today and less the older it is, K-1208: a staple eaten this week outweighs
     * one eaten once last year), by how many other accounts (distinct, each counted once).
     */
    record Popularity(double mine, int otherAccounts) {
        static final Popularity NONE = new Popularity(0, 0);
    }

    /** What the database made of one candidate. */
    record Hit(FoodStore.Food food, double score) {
    }

    /**
     * The weights of the ranking (keel.nutrition.search): the text score's steps (applied in SQL), and the popularity bonuses.
     * {@code rankStep} points for each step of how well the name matches (6 steps, 0 to 5), {@code genericBonus} for a generic
     * food whose name starts with the word, {@code brandBonus} for a brand the word starts, {@code regionBonus} for the user's
     * region, {@code personalBonus} points per own log up to {@code personalCap} logs, {@code globalBonus} points per
     * natural-log unit of everyone's logs, {@code pool} candidates read before the cut, {@code typoSimilarity} (0 to 1) how like
     * a typed word another must be spelled to be offered when the exact search finds few (pg_trgm word similarity), {@code popularityMinAccounts} how many other accounts must have logged a food before
     * that counts at all (a food one other person logged says nothing about it that the ranking may show), {@code typoKnownWordHits} how many generic foods
     * among the exact finds must hold a query word whole for it to be a word of food names, never read as a typo (K-1286), {@code foreignProductPenalty}
     * points off a product of another region than the user's (K-1325: more than any name match earns, so it comes after every food of the user's
     * own region and every generic food, and is still found), {@code prefilter} matches kept by a cheap read of the stored search text before
     * the costly score is worked out (K-1410: generic foods first, then the user's region's products, then by how the text starts), and
     * {@code shortWordLetters}: a query whose every word is shorter is read in the generic foods alone, and {@code timeoutMillis} the longest
     * a read of the matches may take before the generic foods alone answer (K-1410).
     */
    @ConfigurationProperties("keel.nutrition.search")
    record Weights(int rankStep, int genericBonus, int brandBonus, int regionBonus, int personalBonus, int personalCap, int globalBonus, int pool,
            double typoSimilarity, int popularityMinAccounts, int typoKnownWordHits, int foreignProductPenalty, int prefilter, int shortWordLetters, int timeoutMillis) {

        public Weights {
            if (rankStep < 1 || pool < 1 || personalCap < 0 || typoSimilarity <= 0 || typoSimilarity > 1 || popularityMinAccounts < 1 || typoKnownWordHits < 1
                    || foreignProductPenalty < 0 || prefilter < pool || shortWordLetters < 1 || timeoutMillis < 1) {
                throw new IllegalArgumentException("keel.nutrition.search: rank-step and pool at least 1, personal-cap not negative, typo-similarity in (0, 1],"
                        + " popularity-min-accounts and typo-known-word-hits at least 1, foreign-product-penalty not negative, prefilter at least the pool,"
                        + " short-word-letters and timeout-millis at least 1");
            }
        }
    }

    private FoodRanking() {
    }

    /**
     * The bonus a food's logs earn. The user's own logs: a point value each up to a cap. Other accounts: only once at least
     * {@code popularityMinAccounts} distinct accounts have logged the food (below that, one account logging a rare food would show up
     * in another user's order), by the logarithm of how many, and never more than a step short of one step of the name match, so
     * everyone's habits never put a food ahead of a better name match.
     */
    static int bonus(Popularity popularity, Weights weights) {
        int others = popularity.otherAccounts() >= weights.popularityMinAccounts()
                ? Math.min(weights.rankStep() - 1, (int) Math.round(weights.globalBonus() * Math.log1p(popularity.otherAccounts()))) : 0;
        return (int) Math.round(Math.min(popularity.mine(), weights.personalCap()) * weights.personalBonus()) + others;
    }

    /** The hits by text score plus popularity, best first, at most {@code limit}; a tie keeps the order the hits came in. */
    static List<FoodStore.Food> rank(List<Hit> hits, Map<String, Popularity> popularity, Weights weights, int limit) {
        return hits.stream()
                .sorted(Comparator.comparingDouble((Hit hit) -> hit.score() + bonus(popularity.getOrDefault(hit.food().id(), Popularity.NONE), weights))
                        .reversed())
                .limit(limit).map(Hit::food).toList();
    }
}
