package app.keel.nutrition;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * How well one food's text answers the query, read off EVERY word of the query (K-1208, ADR-091; audit 1.4: the old order looked at the
 * first word only, so "breast" never changed the order of "chicken breast"). Pure: a name, a brand, a source, a query in; points out. The
 * database cuts the pool with a coarse score of its own (FoodStore.statement); the order the user sees is this one, plus what
 * {@link FoodRanking} adds from the logs.
 *
 * <p>Points: for each query word the best way a word of the name holds it (the same word, a word it starts, somewhere inside a word, or
 * spelled alike); the name's first word being the query's first word (and USDA's headline comma after it, "Egg, whole"); the words
 * standing in the query's order, and next to each other; the name being nothing but the query; a point off for each word of the name
 * that is not asked for (shorter names first); then what kind of food it is: a generic food whose words are all held, a product whose
 * brand a word names, how good its source is (Foundation, SR Legacy, Survey, Branded) and the user's region. A word held only by a
 * look-alike costs {@code typoPenalty}.
 */
final class FoodScoring {

    /**
     * The weights (keel.nutrition.search.score), all product choices (K2): no source gives a number for them, they are tuned on
     * FoodUsSearchTests and FoodScoringTests. {@code wordExact}, {@code wordPrefix}, {@code wordInside}, {@code wordFuzzy} per query word;
     * {@code leadBonus}, {@code headlineBonus}, {@code orderBonus}, {@code adjacencyBonus}, {@code wholeNameBonus}; {@code extraWordPenalty}
     * per unasked word of the name up to {@code extraWordCap} words; {@code sourceBonus} by source; {@code typoPenalty} per look-alike word,
     * a look-alike is at most {@code min(typoMaxEdits, letters / typoCharsPerEdit)} edits away; {@code favoriteBonus} for a starred food;
     * {@code ownFoodBonus} for a food the user made (their label's numbers are the one they mean, but a weak name match is not first);
     * the user's logs weigh {@code 1} today and half as much {@code ownHalfLifeDays} ago, looking back {@code ownLookbackDays}, and
     * {@code ownPool} of the foods they eat most that hold the words always enter the pool; the typo pass (a costly read) runs only when the exact
     * search found fewer than {@code typoBelowExactHits} foods or none scoring {@code typoWeakScore} (as {@link #score} counts: 80 is a generic food that starts with the words).
     */
    @ConfigurationProperties("keel.nutrition.search.score")
    record Settings(int wordExact, int wordPrefix, int wordInside, int wordFuzzy, int leadBonus, int headlineBonus, int orderBonus,
            int adjacencyBonus, int wholeNameBonus, int extraWordPenalty, int extraWordCap, Map<String, Integer> sourceBonus, int typoPenalty,
            int typoMaxEdits, int typoCharsPerEdit, int favoriteBonus, int ownFoodBonus, double ownHalfLifeDays, int ownLookbackDays,
            int ownPool, int typoBelowExactHits, int typoWeakScore) {

        public Settings {
            if (sourceBonus == null || ownHalfLifeDays <= 0 || ownLookbackDays < 1 || ownPool < 0 || typoCharsPerEdit < 1 || typoMaxEdits < 0
                    || typoBelowExactHits < 1 || typoWeakScore < 0 || extraWordCap < 0) {
                throw new IllegalArgumentException("keel.nutrition.search.score: source-bonus given, own-half-life-days above 0, own-lookback-days"
                        + " and typo-chars-per-edit and typo-below-exact-hits at least 1, typo-weak-score own-pool, typo-max-edits and extra-word-cap not negative");
            }
        }
    }

    private enum Kind {
        NONE, FUZZY, INSIDE, PREFIX, EXACT
    }

    private FoodScoring() {
    }

    /**
     * The text points of one food (see the class); {@code sameRegion}: it is of the searcher's region. Two parts. The first is ADR-085's rule,
     * whole points: how the name holds the query's first word (the {@link #tier}, a step of {@code rank-step} each), a generic food that
     * starts with it, a brand it starts, the region. It is the order accepted in ADR-085 and K-1061 and nothing below can overturn it.
     * The second is this card's (K-1208): every word of the query, their order, the source quality, the length; it only breaks the ties of
     * the first (it is added as a thousandth, always under the smallest step), so the log bonuses of {@link FoodRanking} still weigh against whole steps.
     */
    static double score(String name, String brand, String source, boolean sameRegion, FoodSearchTerms terms, Settings s, FoodRanking.Weights w) {
        return score(name, brand, source, sameRegion, false, terms, s, w);
    }

    /**
     * {@code foreign}: a product of another region than the searcher's (K-1325, product decision 30 Nov): {@code foreign-product-penalty} whole points off, so it
     * comes after every food of the user's region and every generic food (the user's own logs and stars, added later, may still lift it), and is still
     * found by whoever names it.
     */
    static double score(String name, String brand, String source, boolean sameRegion, boolean foreign, FoodSearchTerms terms, Settings s,
            FoodRanking.Weights w) {
        return score(name, brand, source, sameRegion, foreign, List.of(name), terms, s, w);
    }

    /**
     * The best score of a food's names (K-1287): its own name and, for a named generic food, every language's name and alias ("Honey", "Bal",
     * "süzme bal"). The brand bonus reads all of them: a word one of the names holds names the food, not its maker.
     */
    static double best(List<String> names, String brand, String source, boolean sameRegion, boolean foreign, FoodSearchTerms terms, Settings s,
            FoodRanking.Weights w) {
        return names.stream().mapToDouble(name -> score(name, brand, source, sameRegion, foreign, names, terms, s, w)).max().orElse(0);
    }

    private static double score(String name, String brand, String source, boolean sameRegion, boolean foreign, List<String> names, FoodSearchTerms terms,
            Settings s, FoodRanking.Weights w) {
        String folded = FoodSearchTerms.fold(name);
        List<String> nameWords = words(folded);
        int n = terms.words().size();
        int[] at = new int[n];
        Kind[] kind = new Kind[n];
        List<String> spelled = new ArrayList<>();
        int points = 0;
        int fuzzy = 0;
        for (int i = 0; i < n; i++) {
            at[i] = -1;
            kind[i] = Kind.NONE;
            for (int j = 0; j < nameWords.size(); j++) {
                Kind k = kind(nameWords.get(j), terms, i, s);
                if (k.compareTo(kind[i]) > 0) {
                    kind[i] = k;
                    at[i] = j;
                }
            }
            points += switch (kind[i]) {
                case EXACT -> s.wordExact();
                case PREFIX -> s.wordPrefix();
                case INSIDE -> s.wordInside();
                case FUZZY -> s.wordFuzzy();
                case NONE -> 0;
            };
            fuzzy += kind[i] == Kind.FUZZY ? 1 : 0;
            // A word spelled alike is read as the name spells it, so "chiken breast" holds "Chicken, breast, raw" as that name holds the query.
            spelled.add(kind[i] == Kind.FUZZY ? nameWords.get(at[i]) : terms.words().get(i));
        }
        // The name's first word is the query's first word; USDA's headline form puts a comma after it ("Egg, whole").
        // The name's first word holds the query's first word. In Turkish (K-1326) only a first word that IS it (or is spelled alike) leads: one that
        // merely starts with it ("Baldo") does not outweigh the head word later in the name ("Çiçek Balı").
        Kind lead = nameWords.isEmpty() ? Kind.NONE : kind(nameWords.getFirst(), terms, 0, s);
        if (lead == Kind.EXACT || lead == Kind.FUZZY || (!terms.turkish() && lead == Kind.PREFIX)) {
            points += s.leadBonus();
            if (kind(nameWords.getFirst(), terms, 0, s) == Kind.EXACT && folded.startsWith(nameWords.getFirst() + ",")) {
                points += s.headlineBonus();
            }
        }
        // Order and adjacency over the words the name holds.
        List<Integer> positions = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            if (at[i] >= 0) {
                positions.add(at[i]);
            }
        }
        boolean ordered = positions.size() >= 2 && positions.size() == n;
        boolean adjacent = ordered;
        for (int i = 1; i < positions.size(); i++) {
            ordered &= positions.get(i) > positions.get(i - 1);
            adjacent &= positions.get(i) == positions.get(i - 1) + 1;
        }
        points += ordered ? s.orderBonus() : 0;
        points += ordered && adjacent ? s.adjacencyBonus() : 0;
        long distinct = positions.stream().distinct().count();
        boolean allExact = Arrays.stream(kind).allMatch(k -> k == Kind.EXACT);
        points += allExact && nameWords.size() == n && (n == 1 || ordered) ? s.wholeNameBonus() : 0;
        points -= Math.min((int) Math.max(0, nameWords.size() - distinct), s.extraWordCap()) * s.extraWordPenalty();
        points += s.sourceBonus().getOrDefault(source, 0);
        points -= fuzzy * s.typoPenalty();

        int tier = tier(folded, spelled, terms.turkish());
        boolean branded = "BRANDED".equals(source);
        String foldedBrand = FoodSearchTerms.fold(brand == null ? "" : brand);
        int whole = (5 - tier) * w.rankStep()
                + (!branded && tier <= 2 ? w.genericBonus() : 0)
                + (brandNamed(names, foldedBrand, spelled.getFirst()) ? w.brandBonus() : 0)
                + (sameRegion ? w.regionBonus() : 0)
                - (foreign ? w.foreignProductPenalty() : 0);
        return whole + points / TIE_BREAK_DIVISOR;
    }

    /**
     * The indexes of the query words that are words of food names as typed (K-1286, ADR-100 #2a): at least {@code minHits} of {@code names} hold the
     * word whole (or its singular), so it is no typo and no look-alike is looked for. The search gives the names of the generic foods it found
     * exactly: "pide" in the dish "Kıymalı pide" is not a misspelling of "Pie"; "chiken" in forty products' names still is one of "chicken".
     */
    static java.util.Set<Integer> knownWords(FoodSearchTerms terms, List<String> names, int minHits) {
        java.util.Set<Integer> known = new java.util.LinkedHashSet<>();
        // Both sides folded alike: before the folded search text is filled the query keeps ş ğ ç ö ü (FoodSearchTerms.ofLegacy), the names here are folded.
        FoodSearchTerms folded = new FoodSearchTerms(terms.words().stream().map(FoodSearchTerms::fold).toList());
        List<List<String>> read = names.stream().map(name -> words(FoodSearchTerms.fold(name))).toList();
        for (int i = 0; i < terms.words().size(); i++) {
            int index = i;
            long hits = read.stream().filter(nameWords -> nameWords.stream().anyMatch(word -> exact(word, folded, index))).count();
            if (hits >= minHits) {
                known.add(i);
            }
        }
        return java.util.Set.copyOf(known);
    }

    /**
     * Whether the first word names the brand and not the food (ADR-085, K-1286, ADR-100 #2b): a word of the brand starts with it and no word of any of
     * the food's names does. "chobani yogurt" names Chobani's yogurt; "honey" does not name the maker of "Honey (Rice's Honey, LLC)". The SQL's pool reads the same.
     */
    static boolean brandNamed(List<String> names, String foldedBrand, String word) {
        return !foldedBrand.isEmpty() && (" " + foldedBrand).contains(" " + word)
                && names.stream().noneMatch(name -> spaced(FoodSearchTerms.fold(name)).contains(" " + word));
    }

    /** The name as words behind a space, as the SQL's spaced_name: commas, brackets, slashes, hyphens and runs of spaces as one space. */
    private static String spaced(String folded) {
        return " " + folded.replaceAll("[\\s,;:()/\"-]+", " ");
    }

    /** The finer points are divided by this: a few hundred at most become less than one, under the smallest whole step. */
    private static final double TIE_BREAK_DIVISOR = 1000.0;

    /**
     * How the name holds the query's first word, 0 to 5 (ADR-085 #8; the SQL's rank, read the same way): 0 the name is the query; 1 its
     * first word is that word and a comma follows ("Egg, whole"); 2 its first word is that word; 3 it starts with it; 4 some word starts
     * with it; 5 somewhere inside or not at all. The plural of the word counts as the word, and so does the plural in the name: the best of the readings.
     */
    static int tier(String folded, List<String> words) {
        return tier(folded, words, false);
    }

    /**
     * {@code turkish} (K-1326): a word with its possessive ending is the word, and a later word of the name that IS the word is step 3, as a name that
     * starts with the letters is: a Turkish food name puts its head word last ("Çiçek Balı", "İnek sütü"), so "Çiçek Balı" stands with "Baldo Pirinç"
     * and the finer points put the whole word first. English keeps ADR-085's order (a name that starts with the letters before a later word).
     */
    static int tier(String folded, List<String> words, boolean turkish) {
        // The name is read as it is and with each of its words made singular: "Eggs" is the word "egg" (a whole word, not a word that merely starts with it).
        String stemmed = Pattern.compile("[\\p{L}\\p{N}']+").matcher(folded).replaceAll(word -> FoodSearchTerms.singular(word.group()));
        int best = 5;
        for (String name : new String[] {folded, stemmed}) {
            String spaced = " " + name.replaceAll("[\\s,;:()/\"-]+", " ");
            for (boolean singular : new boolean[] {false, true}) {
                List<String> read = singular ? words.stream().map(FoodSearchTerms::singular).toList() : words;
                String first = read.getFirst();
                int rank = name.equals(String.join(" ", read)) ? 0
                        : name.startsWith(first + ",") ? 1
                        : spaced.equals(" " + first) || spaced.startsWith(" " + first + " ") ? 2
                        : name.startsWith(first) ? 3
                        : spaced.contains(" " + first) ? 4 : 5;
                String with = spaced + " ";
                if (turkish && rank > 3 && FoodSearchTerms.forms(first, turkish).stream().anyMatch(form -> with.contains(" " + form + " "))) {
                    rank = 3;
                }
                best = Math.min(best, rank);
            }
        }
        return best;
    }

    /** How one word of a name holds query word {@code i}. A plural is the singular ("Eggs" is the word "egg"). */
    private static Kind kind(String word, FoodSearchTerms terms, int i, Settings s) {
        String typed = terms.words().get(i);
        String singular = FoodSearchTerms.singular(typed);
        if (exact(word, terms, i)) {
            return Kind.EXACT;
        }
        if (word.startsWith(typed) || word.startsWith(singular)) {
            return Kind.PREFIX;
        }
        if (word.contains(typed) || word.contains(singular)) {
            return Kind.INSIDE;
        }
        if (terms.fuzzy(i) && Math.abs(word.length() - typed.length()) <= s.typoMaxEdits()
                && distance(word, typed) <= Math.min(s.typoMaxEdits(), typed.length() / s.typoCharsPerEdit())) {
            return Kind.FUZZY;
        }
        return Kind.NONE;
    }

    /** Whether one word of a name is query word {@code i} itself (a plural is its singular). */
    private static boolean exact(String word, FoodSearchTerms terms, int i) {
        String typed = terms.words().get(i);
        String singular = FoodSearchTerms.singular(typed);
        return word.equals(typed) || word.equals(singular) || FoodSearchTerms.singular(word).equals(singular)
                || FoodSearchTerms.forms(typed, terms.turkish()).contains(word);
    }

    private static List<String> words(String folded) {
        return Arrays.stream(folded.split("[^\\p{L}\\p{N}']+")).filter(word -> !word.isEmpty()).toList();
    }

    /** Edit distance (insert, delete, change one letter). */
    static int distance(String a, String b) {
        int[] previous = new int[b.length() + 1];
        for (int j = 0; j <= b.length(); j++) {
            previous[j] = j;
        }
        for (int i = 1; i <= a.length(); i++) {
            int[] row = new int[b.length() + 1];
            row[0] = i;
            for (int j = 1; j <= b.length(); j++) {
                row[j] = Math.min(Math.min(row[j - 1], previous[j]) + 1, previous[j - 1] + (a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1));
            }
            previous = row;
        }
        return previous[b.length()];
    }
}
