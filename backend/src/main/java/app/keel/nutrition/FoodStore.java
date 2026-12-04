package app.keel.nutrition;

import app.keel.shared.Decimals;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** The food tables (K-208, K-1061): read-only here; the FDC and Open Food Facts imports write them. */
@Repository
class FoodStore {

    record Serving(String name, BigDecimal grams) {
    }

    record Food(String id, String name, String brand, FoodRanges.Source source, FoodRanges.Per100g per100g, BigDecimal gramsPerMl,
            List<Serving> servings) {
    }

    /** Who is searching: their own logs rank first, their region's foods ahead of the rest. Either may be unknown. */
    record Searcher(Optional<UUID> account, Optional<String> region, Optional<String> language) {
        static final Searcher ANYONE = new Searcher(Optional.empty(), Optional.empty());

        /** {@code language}: the two-letter code the names are shown in (K-1287); none shows a food's own name. */
        Searcher(Optional<UUID> account, Optional<String> region) {
            this(account, region, Optional.empty());
        }
    }

    private static final String NO_REGION = "";
    // The column the words are matched in: the generated search_text (V52, ı İ folded) and the filled search_folded (V64, all folded).
    private static final String LEGACY = "search_text";
    private static final String FOLDED = "search_folded";
    private static final UUID NOBODY = new UUID(0, 0);
    // The columns a Food is read from; the search adds its score.
    // The columns a Food is read from (and localized: every language's names, K-1287, scored as names too); the search adds its score.
    static final String COLUMNS = "id, name, brand, source, region, kcal, protein_g, carbs_g, fat_g, grams_per_ml, localized";

    private final JdbcClient jdbc;
    private final FoodRanking.Weights weights;
    private final FoodScoring.Settings scoring;
    private final TransactionTemplate transaction;
    private final SearchFoldBackfill folding;

    FoodStore(JdbcClient jdbc, FoodRanking.Weights weights, FoodScoring.Settings scoring, PlatformTransactionManager transactions,
            SearchFoldBackfill folding) {
        this.folding = folding;
        this.jdbc = jdbc;
        this.weights = weights;
        this.scoring = scoring;
        this.transaction = new TransactionTemplate(transactions);
        this.transaction.setReadOnly(true);
    }

    /** A candidate as the database read it: the food, its source and region, and whether the user made it (own_food). */
    private record Row(Food food, String source, String region, boolean made, String localized) {

        /** The names the row is scored by: its own, then every language's names and aliases (K-1287). */
        List<String> names() {
            List<String> names = new java.util.ArrayList<>(List.of(food.name()));
            names.addAll(split(localized));
            return names;
        }
    }

    /** The names in a localized text (FoodNames.Entry.localized: one " | " between them); none for none. */
    private static List<String> split(String localized) {
        if (localized == null || localized.isBlank()) {
            return List.of();
        }
        return java.util.Arrays.stream(localized.split(" \\| ")).map(String::strip).filter(name -> !name.isEmpty()).toList();
    }

    /** The search without a user: the order by the text alone. */
    List<Food> search(String query, int limit) {
        return search(query, limit, Searcher.ANYONE, List.of());
    }

    /**
     * Foods whose name or brand holds every word of the query (ADR-085 #7-9, K-1061, K-1208), best first, each name once.
     *
     * <p>Names and words are folded alike (lower case, the Turkish letters as plain ones: ı and İ as i, ş ğ ç ö ü as s g c o u; the translate comes before lower, which leaves İ with a
     * combining dot) in nutrition.food.search_text, which a trigram index serves. The words are matched as text: LIKE's % and _
     * are escaped. A plural is read as its singular too ("eggs" holds "egg"). The database cuts a pool of the best candidates by a
     * coarse score (how the name holds the first word, how many words start a word of it, generic or brand, region); the pool then
     * gets (1) the foods the user logged lately that hold the words, however low the text puts them, so a staple is never cut,
     * (2) the user's own foods ({@code made}) and (3) with fewer exact finds than {@code typo-below-exact-hits} or none scoring {@code typo-weak-score}, the foods spelled alike
     * (pg_trgm word similarity). {@link FoodScoring} scores every one of them on every word of the query, and {@link FoodRanking} adds
     * the logs (recency-weighted) and the favorites and cuts.
     */
    List<Food> search(String query, int limit, Searcher searcher, List<Food> made) {
        // The folded text (every Turkish letter plain) once its backfill is done; until then the old search text, which folds ı and İ only.
        boolean folded = folding.ready();
        FoodSearchTerms read0 = folded ? FoodSearchTerms.of(query) : FoodSearchTerms.ofLegacy(query);
        // K-1326: a Turkish searcher's words are read with their possessive forms.
        FoodSearchTerms terms = searcher.language().filter("tr"::equals).isPresent() ? read0.inTurkish() : read0;
        if (terms.words().isEmpty()) {
            return List.of();
        }
        int pool = Math.max(limit, weights.pool());
        String region = searcher.region().orElse(NO_REGION);
        // One food once: the same folded name and brand is one row, and the id the user logged comes first (their logs, then the pool).
        Map<String, Row> rows = new LinkedHashMap<>();
        java.util.Set<String> names = new java.util.HashSet<>();
        java.util.function.Consumer<Row> add = row -> {
            if (names.add(FoodSearchTerms.fold(row.food().name()) + "\0" + FoodSearchTerms.fold(row.food().brand() == null ? "" : row.food().brand()))) {
                rows.putIfAbsent(row.food().id(), row);
            }
        };
        searcher.account().ifPresent(account -> ownLogged(terms, account, folded).forEach(add));
        List<Row> exact = candidates(terms, searcher, false, pool, folded);
        exact.forEach(add);
        made.forEach(food -> rows.put(food.id(), new Row(food, "BRANDED", NO_REGION, true, null)));
        // A word that generic foods among the exact finds hold whole is a word of food names, not a typo (K-1286): no look-alike is read or
        // scored for it. Products do not count: forty products spelled "chiken" do not make it a word.
        FoodSearchTerms read = terms.withKnown(FoodScoring.knownWords(terms,
                exact.stream().filter(row -> !"BRANDED".equals(row.source())).flatMap(row -> row.names().stream()).toList(), weights.typoKnownWordHits()));
        // A product of another region than the user's comes after their region's foods and the generic ones (K-1325), unless the user logged or starred it
        // (their own logs and stars still lift it); a food the user made has no region.
        // Each row is scored by the best of its names: its own and, for a named generic food, every language's (K-1287: "bal" is USDA's Honey).
        java.util.function.ToDoubleFunction<Row> text = row -> FoodScoring.best(row.names(), row.food().brand(), row.source(),
                !region.isEmpty() && row.region().equals(region),
                !region.isEmpty() && "BRANDED".equals(row.source()) && !row.region().isEmpty() && !row.region().equals(region), read, scoring, weights);
        boolean typoWorthLookingFor = java.util.stream.IntStream.range(0, read.words().size()).anyMatch(read::fuzzy);
        // Typos are looked for (a costly read) when the exact search found few foods, or none that answers the query well.
        // How well the text answers, the foreign-product penalty left out (K-1325): a query whose exact finds are another region's products is answered.
        java.util.function.ToDoubleFunction<Row> answers = row -> FoodScoring.best(row.names(), row.food().brand(), row.source(),
                !region.isEmpty() && row.region().equals(region), false, read, scoring, weights);
        boolean exactIsPoor = exact.size() < scoring.typoBelowExactHits() || exact.stream().mapToDouble(answers).max().orElse(0) < scoring.typoWeakScore();
        if (typoWorthLookingFor && exactIsPoor) {
            typos(read, searcher, pool, folded).forEach(add);
        }
        List<String> ids = List.copyOf(rows.keySet());
        Set<String> starred = favorites(ids, searcher.account());
        List<FoodRanking.Hit> hits = rows.values().stream().map(row -> new FoodRanking.Hit(row.food(), text.applyAsDouble(row)
                + (row.made() ? scoring.ownFoodBonus() : 0) + (starred.contains(row.food().id()) ? scoring.favoriteBonus() : 0))).toList();
        return withServings(FoodRanking.rank(hits, popularity(ids, searcher.account()), weights, limit));
    }

    /**
     * The names in {@code language} the names file gives these foods (K-1287: "Bal" for USDA's Honey in Turkish), by id; a food without one is
     * not in the map. Only the label the user sees: the stored name stays what the measures and lookups read.
     */
    Map<String, String> names(java.util.Collection<String> ids, Optional<String> language) {
        if (ids.isEmpty() || language.isEmpty()) {
            return Map.of();
        }
        Map<String, String> names = new java.util.HashMap<>();
        jdbc.sql("select food_id, name from nutrition.food_name where lang = :lang and food_id = any (cast(:ids as text[]))")
                .param("lang", language.get()).param("ids", ids.toArray(String[]::new))
                .query((row, n) -> names.put(row.getString("food_id"), row.getString("name"))).list();
        return Map.copyOf(names);
    }

    /**
     * Every name these foods go by in the names file (K-1287: every language's names and aliases, nutrition.food.localized), by id, in the
     * file's order; a food without any is not in the map (K-1485: the coach's sure match reads them).
     */
    Map<String, List<String>> localized(java.util.Collection<String> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        Map<String, List<String>> names = new java.util.HashMap<>();
        jdbc.sql("select id, localized from nutrition.food where localized is not null and id = any (cast(:ids as text[]))")
                .param("ids", ids.toArray(String[]::new))
                .query((row, n) -> names.put(row.getString("id"), split(row.getString("localized")))).list();
        return Map.copyOf(names);
    }

    /**
     * The foods that hold the words or words spelled alike. pg_trgm's word similarity needs its threshold set for the transaction
     * (keel.nutrition.search.typo-similarity: "chiken" is 0.50 of "chicken", "avacado" 0.45 of "avocado"; the database's 0.6 would
     * miss them) — the operator is served by the index at any threshold.
     */
    private List<Row> typos(FoodSearchTerms terms, Searcher searcher, int pool, boolean folded) {
        try {
            return transaction.execute(status -> {
                jdbc.sql("select set_config('pg_trgm.word_similarity_threshold', :threshold, true)")
                        .param("threshold", Double.toString(weights.typoSimilarity())).query().singleValue();
                return bounded(statement(terms, searcher, true, pool, weights, folded));
            });
        } catch (DataAccessException e) {
            if (!timedOut(e)) {
                throw e;
            }
            // K-1410: the look-alikes are an extra; past the time limit the exact finds answer alone.
            return List.of();
        }
    }

    /**
     * The matches, read within {@code timeout-millis} (K-1410); past it, the generic foods alone (a small indexed set, read without the
     * limit): a word that matches half the table answers with the foods it names, never a wait. The request log shows the time.
     */
    private List<Row> candidates(FoodSearchTerms terms, Searcher searcher, boolean typos, int pool, boolean folded) {
        try {
            return transaction.execute(status -> bounded(statement(terms, searcher, typos, pool, weights, folded)));
        } catch (DataAccessException e) {
            // A query of short words was read in the generic foods already: the same read again would only wait again (review of #1072).
            if (!timedOut(e) || shortOnly(terms, weights)) {
                throw e;
            }
            // The generic foods under a time limit of their own.
            return transaction.execute(status -> bounded(statement(terms, searcher, typos, pool, weights, folded, true)));
        }
    }

    /** Every word shorter than {@code short-word-letters}: the query is read in the generic foods alone (K-1410). */
    static boolean shortOnly(FoodSearchTerms terms, FoodRanking.Weights weights) {
        return terms.words().stream().allMatch(word -> word.length() < weights.shortWordLetters());
    }

    /** The statement under the time limit, inside the caller's transaction (set_config(..., true) lasts until it ends). */
    private List<Row> bounded(Statement statement) {
        jdbc.sql("select set_config('statement_timeout', :limit, true)").param("limit", Integer.toString(weights.timeoutMillis())).query().singleValue();
        return jdbc.sql(statement.sql()).params(statement.params()).query((row, n) -> row(row)).list();
    }

    /** PostgreSQL's "canceling statement due to statement timeout" (SQLSTATE 57014), however Spring wrapped it. */
    static boolean timedOut(Throwable e) {
        for (Throwable cause = e; cause != null; cause = cause.getCause()) {
            if (cause instanceof java.sql.SQLException sql && "57014".equals(sql.getSQLState())) {
                return true;
            }
        }
        return false;
    }

    private static Row row(java.sql.ResultSet row) throws java.sql.SQLException {
        String region = row.getString("region");
        return new Row(food(row), row.getString("source"), region == null ? NO_REGION : region, false, row.getString("localized"));
    }

    /** One log's weight: 1 now, a half every half-life (numeric, so a very old log is a very small number, not an error; a meal dated in the future weighs 1, not more). */
    private static final String DECAY = "exp(-ln(2.0) * greatest(0, extract(epoch from (now() - m.eaten_at))) / 86400.0 / cast(:half as numeric))";

    /**
     * The foods the user logged within {@code own-lookback-days} that hold every word, the {@code own-pool} they eat most (each log weighs
     * 1 today and half as much {@code own-half-life-days} ago): the pool cut must not lose a staple to a hundred better texts.
     */
    private List<Row> ownLogged(FoodSearchTerms terms, UUID account, boolean folded) {
        if (scoring.ownPool() == 0) {
            return List.of();
        }
        Map<String, Object> params = new LinkedHashMap<>();
        String matches = matches(terms, false, params, folded ? FOLDED : LEGACY);
        params.put("account", account);
        params.put("half", scoring.ownHalfLifeDays());
        params.put("lookback", scoring.ownLookbackDays());
        params.put("ownPool", scoring.ownPool());
        String sql = """
                select {columns} from nutrition.food f join (
                    select mi.food_id, sum({decay}) as w
                    from nutrition.meal m join nutrition.meal_item mi on mi.meal_id = m.id
                    where m.account_id = :account and m.eaten_at >= now() - cast(:lookback as int) * interval '1 day'
                    group by mi.food_id) mine on mine.food_id = f.id
                where {matches}
                order by mine.w desc, f.id
                limit :ownPool"""
                .replace("{columns}", "f." + COLUMNS.replace(", ", ", f.")).replace("{decay}", DECAY).replace("{matches}", matches);
        return jdbc.sql(sql).params(params).query((row, n) -> row(row)).list();
    }

    /** The ids the user starred, of these. */
    private Set<String> favorites(List<String> ids, Optional<UUID> account) {
        if (ids.isEmpty() || account.isEmpty()) {
            return Set.of();
        }
        return Set.copyOf(jdbc.sql("select food_id from nutrition.food_favorite where account_id = :account and food_id = any (cast(:ids as text[]))")
                .param("account", account.get()).param("ids", ids.toArray(String[]::new)).query(String.class).list());
    }

    /** The WHERE of a search: every word held (or, with typos, held by a look-alike), the words' parameters put into {@code params}. */
    private static String matches(FoodSearchTerms terms, boolean typos, Map<String, Object> params, String column) {
        StringBuilder matches = new StringBuilder();
        for (int i = 0; i < terms.words().size(); i++) {
            String like = "f." + column + " like any (cast(:w" + i + " as text[]))";
            params.put("w" + i, terms.containsAny(i));
            if (i > 0) {
                matches.append(" and ");
            }
            if (typos && terms.fuzzy(i)) {
                // <% is pg_trgm's word similarity (its threshold, 0.6, is the database's): the index serves it.
                matches.append("(").append(like).append(" or cast(:t").append(i).append(" as text) <% f.").append(column).append(")");
                params.put("t" + i, terms.words().get(i));
            } else {
                matches.append(like);
            }
        }
        if (LEGACY.equals(column)) {
            // The old generated text has no names (K-1287): until the folded text is filled, a food whose names hold every word matches too. The
            // names are read in the small names table and the food by its id (the primary key), so the trigram side stays indexed: no table scan.
            StringBuilder named = new StringBuilder();
            for (int i = 0; i < terms.words().size(); i++) {
                named.append(i > 0 ? " and " : "").append("f.id = any (array(select fn.food_id from nutrition.food_name fn where lower(translate(fn.name || ' '")
                        .append(" || coalesce(fn.aliases, ''), 'ıİ', 'ii')) like any (cast(:w").append(i).append(" as text[]))))");
            }
            return "((" + matches + ") or (" + named + "))";
        }
        return matches.toString();
    }

    /** The search as SQL with named parameters; a function of the query, the searcher and the weights, so it can be read without a database. */
    record Statement(String sql, Map<String, Object> params) {
    }

    /** The search over the old search text (V52), which folds ı and İ only: for the time before the folded text is filled. */
    static Statement statement(FoodSearchTerms terms, Searcher searcher, boolean typos, int pool, FoodRanking.Weights weights) {
        return statement(terms, searcher, typos, pool, weights, false);
    }

    /** {@code folded}: over search_folded (every Turkish letter plain, V64) and names folded by nutrition.fold_text. */
    static Statement statement(FoodSearchTerms terms, Searcher searcher, boolean typos, int pool, FoodRanking.Weights weights, boolean folded) {
        return statement(terms, searcher, typos, pool, weights, folded, false);
    }

    /** {@code genericOnly}: the generic foods alone, as for a query of short words (K-1410: the answer when the full read passed its time limit). */
    static Statement statement(FoodSearchTerms terms, Searcher searcher, boolean typos, int pool, FoodRanking.Weights weights, boolean folded,
            boolean genericOnly) {
        FoodSearchTerms singular = terms.singulars();
        Map<String, Object> params = new LinkedHashMap<>();
        String column = folded ? FOLDED : LEGACY;
        String matches = matches(terms, typos, params, column);
        // K-1410: a query of short words only ("et", "su") is read in the generic foods; the text is matched off the trigram index (it cannot
        // serve two letters and would read all of itself), on the generic foods' own index (V71).
        boolean shortOnly = genericOnly || shortOnly(terms, weights);
        if (shortOnly) {
            matches = "f.source <> 'BRANDED' and " + matches.replace("f." + column + " like any", "(f." + column + " || '') like any");
        }
        params.put("prefilter", Math.max(pool, weights.prefilter()));
        // How many words of the query start a word of the name: the coarse all-words part of the pool's cut (FoodScoring is the final score).
        StringBuilder started = new StringBuilder("0");
        for (int i = 0; i < terms.words().size(); i++) {
            started.append(" + (case when spaced_name like '% ' || cast(:p").append(i).append(" as text) || '%' then 1 else 0 end)");
            params.put("p" + i, terms.escapedWord(i));
        }
        params.put("whole", terms.whole());
        params.put("first", terms.first());
        params.put("firstLike", terms.firstEscaped());
        params.put("wholeS", singular.whole());
        params.put("firstS", singular.first());
        params.put("firstLikeS", singular.firstEscaped());
        params.put("rankStep", weights.rankStep());
        params.put("genericBonus", weights.genericBonus());
        params.put("brandBonus", weights.brandBonus());
        params.put("regionBonus", weights.regionBonus());
        params.put("region", searcher.region().orElse(NO_REGION));
        params.put("lang", searcher.language().orElse(""));
        params.put("exactWords", terms.exactWordPatterns());
        params.put("foreignPenalty", weights.foreignProductPenalty());
        // Among the foods spelled alike, the likest first: the first word that may have a typo says how alike.
        String alike = "0";
        for (int i = 0; typos && i < terms.words().size(); i++) {
            if (terms.fuzzy(i)) {
                alike = "cast(round(word_similarity(cast(:t" + i + " as text), " + column + ") * cast(:rankStep as int) * 2) as int)";
                break;
            }
        }
        params.put("pool", pool);
        String foldedName = folded ? "nutrition.fold_text(f.name)" : "lower(translate(f.name, 'ıİ', 'ii'))";
        String foldedLocal = folded ? "nutrition.fold_text(fn.name)" : "lower(translate(fn.name, 'ıİ', 'ii'))";
        String foldedAll = folded ? "nutrition.fold_text(matching.localized)" : "lower(translate(matching.localized, 'ıİ', 'ii'))";
        String foldedBrand = folded ? "nutrition.fold_text(coalesce(f.brand, ''))" : "lower(translate(coalesce(f.brand, ''), 'ıİ', 'ii'))";
        // K-1410: the matches are cut on the stored search text first (no folding, no expression per row), and the costly score below is
        // worked out once per kept row (materialized: otherwise every use of spaced_name runs its regular expression again).
        String sql = """
                with cut as materialized (
                    select f.id
                    from nutrition.food f
                    where {matches}
                    order by (f.source = 'BRANDED'), (f.source = 'BRANDED' and cast(:region as text) <> '' and f.region <> cast(:region as text)),
                             case when f.{column} like cast(:firstLike as text) || ' %' then 0 when f.{column} like cast(:firstLike as text) || '%' then 1
                                  when ' ' || f.{column} like '% ' || cast(:firstLike as text) || '%' then 2 else 3 end,
                             length(f.{column}), f.id
                    limit :prefilter),
                matching as materialized (
                    select f.*,
                           {folded_name} as folded_name,
                           {folded_brand} as folded_brand
                    from cut join nutrition.food f on f.id = cut.id),
                named as (
                    -- the name in the searcher's language (K-1287), folded as the own name is
                    select matching.*, {folded_local} as folded_local,
                           -- every language's names and aliases, each between bars: "| honey | bal | suzme bal |"
                           '| ' || coalesce({folded_all}, '') || ' |' as barred_names
                    from matching left join nutrition.food_name fn on fn.food_id = matching.id and fn.lang = cast(:lang as text)),
                spaced as materialized (
                    select named.*,
                           -- the name as words behind a space: commas, brackets, slashes, hyphens, runs of spaces become one space
                           ' ' || regexp_replace(folded_name, '[[:space:],;:()/"-]+', ' ', 'g') as spaced_name,
                           ' ' || regexp_replace(coalesce(folded_local, ''), '[[:space:],;:()/"-]+', ' ', 'g') as spaced_local
                    from named),
                ranked as (
                    select spaced.*,
                           least({rank}, {rankS}, {rankL}, {rankLS}, {rankA}, {rankAS}) as word_rank,
                           case source when 'FOUNDATION' then 0 when 'SR_LEGACY' then 1 when 'FNDDS' then 2 else 3 end as source_rank
                    from spaced),
                scored as (
                    select ranked.*,
                           (5 - word_rank) * cast(:rankStep as int)
                           + case when source <> 'BRANDED' and word_rank <= 2 then cast(:genericBonus as int) else 0 end
                           + case when folded_brand <> '' and ' ' || folded_brand like '% ' || cast(:firstLike as text) || '%' and spaced_name not like '% ' || cast(:firstLike as text) || '%'
                                  and spaced_local not like '% ' || cast(:firstLike as text) || '%' then cast(:brandBonus as int) else 0 end
                           + case when region = cast(:region as text) then cast(:regionBonus as int) else 0 end
                           - case when source = 'BRANDED' and cast(:region as text) <> '' and region <> cast(:region as text) then cast(:foreignPenalty as int) else 0 end
                           + (cast(:rankStep as int) * ({started})) / 2
                           + {alike} as score
                    from ranked)
                select {columns}, score from (
                    select distinct on (folded_name, coalesce(brand, '')) *
                    from scored
                    order by folded_name, coalesce(brand, ''), score desc, source_rank, length(name), name, id) best
                order by score desc, source_rank, length(name), name, id
                limit :pool"""
                .replace("{folded_name}", foldedName).replace("{folded_brand}", foldedBrand).replace("{matches}", matches).replace("{column}", column).replace("{started}", started).replace("{alike}", alike).replace("{rank}", rankCase("whole", "first", "firstLike"))
                .replace("{rankS}", rankCase("wholeS", "firstS", "firstLikeS")).replace("{rankL}", rankCase("whole", "first", "firstLike", "folded_local", "spaced_local"))
                .replace("{rankLS}", rankCase("wholeS", "firstS", "firstLikeS", "folded_local", "spaced_local")).replace("{folded_local}", foldedLocal)
                .replace("{rankA}", rankNames("whole", "firstLike")).replace("{rankAS}", rankNames("wholeS", "firstLikeS")).replace("{folded_all}", foldedAll)
                .replace("{columns}", COLUMNS);
        return new Statement(sql, params);
    }

    /** How well the folded name holds the query, 0 to 5 (see {@link #search}); the parameters are the query's whole, first word and first word as LIKE text. */
    private static String rankCase(String whole, String first, String firstLike) {
        return rankCase(whole, first, firstLike, "folded_name", "spaced_name");
    }

    /** The same, of the given name columns: the own name, or the name in the searcher's language (K-1287; null there is rank 5). */
    private static String rankCase(String whole, String first, String firstLike, String name, String spaced) {
        return "(case when " + name + " = cast(:" + whole + " as text) or " + name + " = cast(:" + whole + " as text) || 's' then 0"
                + " when " + name + " like cast(:" + firstLike + " as text) || ',%' then 1"
                + " when " + spaced + " = ' ' || cast(:" + first + " as text) or " + spaced + " like ' ' || cast(:" + firstLike + " as text) || ' %' then 2"
                + " when " + name + " like cast(:" + firstLike + " as text) || '%' or (" + spaced + " || ' ') like any (cast(:exactWords as text[])) then 3"
                + " when " + spaced + " like '% ' || cast(:" + firstLike + " as text) || '%' then 4"
                + " else 5 end)";
    }

    /**
     * How well any of the food's names in any language holds the query, the same steps (review of #936: a food found only by another language's
     * name, "bal" for an English user, must not be cut from the pool before {@link FoodScoring#best} reads all its names): 0 a name is the query,
     * 2 a name starts with the word and goes on, 3 a name starts with it, 4 a word of a name does, else 5.
     */
    private static String rankNames(String whole, String firstLike) {
        return "(case when barred_names like '%| ' || cast(:" + whole + " as text) || ' |%' then 0"
                + " when barred_names like '%| ' || cast(:" + firstLike + " as text) || ' %' then 2"
                + " when barred_names like '%| ' || cast(:" + firstLike + " as text) || '%' or barred_names like any (cast(:exactWords as text[])) then 3"
                + " when barred_names like '% ' || cast(:" + firstLike + " as text) || '%' then 4"
                + " else 5 end)";
    }

    /**
     * How each food was logged: by the user (times), by how many other accounts (distinct; the user's own are not among them). Only
     * counts leave the database; FoodRanking uses the other accounts' count only above a minimum.
     */
    private Map<String, FoodRanking.Popularity> popularity(List<String> ids, Optional<UUID> account) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        record Others(String food, int accounts) {
        }
        record Mine(String food, double weight) {
        }
        UUID me = account.orElse(NOBODY);
        String[] foods = ids.toArray(String[]::new);
        Map<String, Integer> others = jdbc.sql("""
                select food_id, count(distinct account_id) as others
                from nutrition.meal_item where food_id = any (cast(:ids as text[])) and account_id <> :account group by food_id""")
                .param("ids", foods).param("account", me)
                .query((row, n) -> new Others(row.getString("food_id"), row.getInt("others"))).list().stream()
                .collect(Collectors.toMap(Others::food, Others::accounts));
        Map<String, Double> mine = account.isEmpty() ? Map.of() : jdbc.sql("""
                select mi.food_id, sum({decay}) as w
                from nutrition.meal_item mi join nutrition.meal m on m.id = mi.meal_id
                where mi.account_id = :account and mi.food_id = any (cast(:ids as text[]))
                  and m.eaten_at >= now() - cast(:lookback as int) * interval '1 day'
                group by mi.food_id""".replace("{decay}", DECAY))
                .param("ids", foods).param("account", me).param("half", scoring.ownHalfLifeDays()).param("lookback", scoring.ownLookbackDays())
                .query((row, n) -> new Mine(row.getString("food_id"), row.getDouble("w"))).list().stream()
                .collect(Collectors.toMap(Mine::food, Mine::weight));
        Map<String, FoodRanking.Popularity> popularity = new java.util.HashMap<>();
        for (String id : ids) {
            popularity.put(id, new FoodRanking.Popularity(mine.getOrDefault(id, 0.0), others.getOrDefault(id, 0)));
        }
        return popularity;
    }

    Optional<Food> find(String id) {
        return jdbc.sql("select * from nutrition.food where id = :id").param("id", id).query((row, n) -> food(row)).optional()
                .map(food -> withServings(List.of(food)).getFirst());
    }

    /** The product with this barcode, as GTIN-14, wherever it is from: USDA's label first, then a product of the user's region. */
    Optional<Food> byGtin(String gtin14) {
        return byGtin(gtin14, Optional.empty());
    }

    Optional<Food> byGtin(String gtin14, Optional<String> region) {
        // A barcode may be in USDA's Branded Foods and in the Open Food Facts files of two regions: one product of them is answered.
        // Of USDA's, the highest id (FDC numbers its releases' products upward: more digits, then larger).
        return jdbc.sql("""
                select * from nutrition.food where gtin = :gtin
                order by case dataset when 'FDC' then 0 else 1 end, case when region = :region then 0 else 1 end, length(id) desc, id desc
                limit 1""")
                .param("gtin", gtin14).param("region", region.orElse(NO_REGION)).query((row, n) -> food(row)).optional()
                .map(food -> withServings(List.of(food)).getFirst());
    }

    private static Food food(java.sql.ResultSet row) throws java.sql.SQLException {
        return new Food(row.getString("id"), row.getString("name"), row.getString("brand"),
                switch (row.getString("source")) {
                    case "BRANDED" -> FoodRanges.Source.BRANDED;
                    case "RECIPE" -> FoodRanges.Source.RECIPE;
                    default -> FoodRanges.Source.ANALYSED;
                },
                new FoodRanges.Per100g(row.getBigDecimal("kcal"), row.getBigDecimal("protein_g"), row.getBigDecimal("carbs_g"),
                        row.getBigDecimal("fat_g")),
                row.getBigDecimal("grams_per_ml"), List.of());
    }

    /** The foods with their servings, in one read for all of them; a food that carries its own (the user's, in memory) keeps them. */
    private List<Food> withServings(List<Food> foods) {
        if (foods.isEmpty()) {
            return foods;
        }
        record Row(String food, Serving serving) {
        }
        Map<String, List<Serving>> servings = jdbc.sql("""
                select food_id, name, grams from nutrition.food_serving where food_id = any (cast(:ids as text[])) order by food_id, seq""")
                .param("ids", foods.stream().map(Food::id).toArray(String[]::new))
                .query((row, n) -> new Row(row.getString("food_id"), new Serving(row.getString("name"), Decimals.plain(row.getBigDecimal("grams")))))
                .list().stream().collect(Collectors.groupingBy(Row::food, Collectors.mapping(Row::serving, Collectors.toList())));
        return foods.stream().map(food -> new Food(food.id(), food.name(), food.brand(), food.source(), food.per100g(), food.gramsPerMl(),
                List.copyOf(servings.getOrDefault(food.id(), food.servings())))).toList();
    }
}
