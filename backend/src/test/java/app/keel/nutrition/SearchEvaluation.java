package app.keel.nutrition;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.io.FileSystemResource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The food search measured on the real food table (K-1285): every case of {@code search-eval.json} searched as the app searches it
 * for a user with no logs (FoodStore.statement for the SQL, FoodScoring and FoodRanking for the order, the weights of application.yml),
 * the SQL run READ ONLY on the production database over SSH (psql inside the database container; no password leaves the server, no
 * user data is read: only nutrition.food). Not a test: a tool, run by hand ({@code ./gradlew foodSearchEval}), because the table it
 * measures is the production one. What it leaves out: the searcher's own logs, favorites and own foods (an account with none), and
 * other accounts' logs (no food has the 20 distinct accounts that make them count today).
 *
 * <p>Writes a report (Markdown) with hit@1 and hit@3 per language and, for Turkish queries, how often the first answer has a Turkish name.
 */
public final class SearchEvaluation {

    private static final char FIELD = (char) 31;
    private static final String MARK = "###CASE ";

    record Case(String q, String region, Pattern right, Pattern wrong, Pattern tr) {
        /** Read on the folded name alone: a brand never makes a result right ("Maple syrup" by "Acme Honey" is not honey). */
        boolean isRight(Found found) {
            String name = FoodSearchTerms.fold(found.display());
            return right.matcher(name).find() && (wrong == null || !wrong.matcher(name).find());
        }

        /** Right, and its name is Turkish: read on the name in lower case with its Turkish letters ("Yogurt, plain" is not, "Sade yoğurt" is). */
        boolean isTurkish(Found found) {
            String name = java.text.Normalizer.normalize(found.display(), java.text.Normalizer.Form.NFC).toLowerCase(Locale.forLanguageTag("tr"));
            return tr != null && tr.matcher(name).find() && isRight(found);
        }
    }

    /** {@code localized}: every language's names (K-1287); {@code shown}: the name in the case's language, or "" for none. */
    private record Found(String id, String name, String brand, String source, String region, String localized, String shown) {

        /** The name the app shows. */
        String display() {
            return shown.isEmpty() ? name : shown;
        }

        List<String> names() {
            List<String> names = new ArrayList<>(List.of(name));
            if (!localized.isBlank()) {
                java.util.Arrays.stream(localized.split(" \\| ")).map(String::strip).filter(n -> !n.isEmpty()).forEach(names::add);
            }
            return names;
        }
    }

    public static void main(String[] args) throws Exception {
        Path cases = Path.of(args.length > 0 ? args[0] : "src/test/resources/nutrition/search-eval.json");
        Path report = Path.of(args.length > 1 ? args[1] : "build/search-eval.md");
        String host = System.getProperty("keel.eval.ssh", "keel-vps");
        Binder binder = binder(Path.of("src/main/resources/application.yml"));
        FoodRanking.Weights weights = binder.bind("keel.nutrition.search", FoodRanking.Weights.class).get();
        FoodScoring.Settings scoring = binder.bind("keel.nutrition.search.score", FoodScoring.Settings.class).get();
        int limit = binder.bind("keel.nutrition.default-search-results", Integer.class).get();
        List<Case> all = read(cases);

        Map<Integer, Double> exactMillis = new LinkedHashMap<>();
        Map<Integer, Double> typoMillis = new LinkedHashMap<>();
        Map<Integer, List<Found>> exact = run(host, all.stream().map(SearchEvaluation::terms).toList(), all, weights, false, exactMillis);
        // As FoodStore.search: the words the generic exact finds hold whole are known, no typo is read or scored for them.
        List<FoodSearchTerms> read = new ArrayList<>();
        for (int i = 0; i < all.size(); i++) {
            FoodSearchTerms terms = terms(all.get(i));
            read.add(terms.withKnown(FoodScoring.knownWords(terms, exact.get(i).stream().filter(f -> !"BRANDED".equals(f.source())).flatMap(f -> f.names().stream()).toList(), weights.typoKnownWordHits())));
        }
        List<Integer> needTypos = new ArrayList<>();
        for (int i = 0; i < all.size(); i++) {
            Case c = all.get(i);
            FoodSearchTerms terms = read.get(i);
            // As FoodStore.search: how well the text answers, the foreign-product penalty left out.
            double best = exact.get(i).stream().mapToDouble(f -> score(f, c, terms, scoring, weights, false)).max().orElse(0);
            boolean worth = java.util.stream.IntStream.range(0, terms.words().size()).anyMatch(terms::fuzzy);
            if (worth && (exact.get(i).size() < scoring.typoBelowExactHits() || best < scoring.typoWeakScore())) {
                needTypos.add(i);
            }
        }
        Map<Integer, Double> typoMillisRun = new LinkedHashMap<>();
        Map<Integer, List<Found>> typos = needTypos.isEmpty() ? Map.of()
                : run(host, needTypos.stream().map(read::get).toList(), needTypos.stream().map(all::get).toList(), weights, true, typoMillisRun).entrySet().stream()
                        .collect(java.util.stream.Collectors.toMap(e -> needTypos.get(e.getKey()), Map.Entry::getValue));
        // The run's own indexes are the typo list's: back to the cases' (review of #1072).
        typoMillisRun.forEach((at, ms) -> typoMillis.put(needTypos.get(at), ms));

        StringBuilder out = new StringBuilder("# Food search evaluation\n\n");
        StringBuilder rows = new StringBuilder();
        Map<String, int[]> tally = new LinkedHashMap<>();
        StringBuilder tops = new StringBuilder("{");
        for (int i = 0; i < all.size(); i++) {
            Case c = all.get(i);
            FoodSearchTerms terms = read.get(i);
            Map<String, Found> pool = new LinkedHashMap<>();
            Set<String> names = new HashSet<>();
            for (Found f : concat(exact.get(i), typos.getOrDefault(i, List.of()))) {
                if (names.add(FoodSearchTerms.fold(f.name()) + "\0" + FoodSearchTerms.fold(f.brand()))) {
                    pool.putIfAbsent(f.id(), f);
                }
            }
            List<FoodRanking.Hit> hits = pool.values().stream()
                    .map(f -> new FoodRanking.Hit(new FoodStore.Food(f.id(), f.name(), f.brand().isEmpty() ? null : f.brand(), null, null, null, List.of()),
                            score(f, c, terms, scoring, weights)))
                    .toList();
            List<FoodStore.Food> ranked = FoodRanking.rank(hits, Map.of(), weights, limit);
            List<Found> top = ranked.stream().map(food -> pool.get(food.id())).toList();
            tops.append('"').append(c.q().replace("\"", "")).append('|').append(c.region()).append("\": [")
                    .append(String.join(", ", top.stream().limit(5).map(f -> '"' + f.id() + '"').toList())).append("],");
            boolean at1 = !top.isEmpty() && c.isRight(top.getFirst());
            boolean at3 = top.stream().limit(3).anyMatch(c::isRight);
            boolean tr1 = c.tr() != null && !top.isEmpty() && c.isTurkish(top.getFirst());
            String lang = c.tr() != null ? "tr" : "en";
            int[] t = tally.computeIfAbsent(lang, k -> new int[5]);
            t[0]++;
            t[1] += at1 ? 1 : 0;
            t[2] += at3 ? 1 : 0;
            t[3] += tr1 ? 1 : 0;
            // A generic food (USDA analysed, a survey food, a home dish) first, not a product: informational, a product may be the right answer.
            boolean generic1 = at1 && !"BRANDED".equals(top.getFirst().source());
            t[4] += generic1 ? 1 : 0;
            rows.append("| ").append(c.q()).append(" | ").append(c.region()).append(" | ").append(at1 ? "✓" : "✗").append(" | ").append(at3 ? "✓" : "✗")
                    .append(c.tr() != null ? (tr1 ? " | ✓" : " | ✗") : " | ").append(" | ").append(generic1 ? "G" : "").append(" | ")
                    .append(String.join(" · ", top.stream().limit(3).map(f -> (f.display() + (f.brand().isEmpty() ? "" : " (" + f.brand() + ")")).replace("|", "/")).toList()))
                    .append(" |\n");
        }
        out.append("| set | cases | hit@1 | hit@3 | Turkish name @1 | generic food @1 |\n|---|---|---|---|---|---|\n");
        tally.forEach((lang, t) -> out.append("| ").append(lang).append(" | ").append(t[0]).append(" | ").append(t[1]).append(" | ").append(t[2])
                .append(" | ").append(lang.equals("tr") ? String.valueOf(t[3]) : "").append(" | ").append(t[4]).append(" |\n"));
        out.append(latency(all, exactMillis, typoMillis));
        // The app stops a read at timeout-millis and answers from the generic foods (K-1410); the tool reads on, so such a case is named here.
        long over = java.util.stream.IntStream.range(0, all.size())
                .filter(i -> exactMillis.getOrDefault(i, 0.0) > weights.timeoutMillis() || typoMillis.getOrDefault(i, 0.0) > weights.timeoutMillis()).count();
        out.append("\nreads past timeout-millis (").append(weights.timeoutMillis()).append(" ms; the app answers those from the generic foods): ").append(over).append('\n');
        out.append("\n| query | region | @1 | @3 | TR@1 | generic | first three |\n|---|---|---|---|---|---|---|\n").append(rows);
        // The first five ids of each case, for a look at them elsewhere (the simulator, a diff of two runs): {"query|region": [ids]}.
        Files.createDirectories(report.toAbsolutePath().getParent());
        Files.writeString(Path.of(report.toString().replaceAll("[.]md$", "") + "-top.json"), tops.toString().replaceAll(",$", "") + "}");
        Files.writeString(report, out);
        System.out.println(out.substring(0, out.indexOf("\n| query")));
        System.out.println("report: " + report.toAbsolutePath());
    }

    /**
     * The database's time per case (K-1410): the exact pool, the typo pool where the app reads one, and the two together (what one search costs
     * the database; the other reads of a search, favorites, popularity, servings, are by primary key). psql's clock in the container, so no network.
     */
    private static String latency(List<Case> all, Map<Integer, Double> exact, Map<Integer, Double> typos) {
        List<Double> total = new ArrayList<>();
        List<String> slow = new ArrayList<>();
        for (int i = 0; i < all.size(); i++) {
            double ms = exact.getOrDefault(i, 0.0) + typos.getOrDefault(i, 0.0);
            total.add(ms);
            slow.add(String.format(Locale.ROOT, "%08.1f %s%s", ms, all.get(i).q(), typos.containsKey(i) ? " (typos)" : ""));
        }
        slow.sort(java.util.Comparator.reverseOrder());
        StringBuilder out = new StringBuilder("\n| database ms | cases | p50 | p95 | max |\n|---|---|---|---|---|\n");
        out.append(percentiles("exact pool", List.copyOf(exact.values()))).append(percentiles("typo pool", List.copyOf(typos.values())))
                .append(percentiles("one search", total));
        out.append("\nslowest: ").append(String.join(" · ", slow.stream().limit(5).map(s -> s.replaceFirst("^0+(?=\\d)", "") + " ms").toList())).append('\n');
        return out.toString();
    }

    private static String percentiles(String what, List<Double> values) {
        if (values.isEmpty()) {
            return "| " + what + " | 0 | | | |\n";
        }
        List<Double> sorted = values.stream().sorted().toList();
        java.util.function.DoubleFunction<Double> at = p -> sorted.get(Math.min(sorted.size() - 1, (int) Math.ceil(p * sorted.size()) - 1));
        return String.format(Locale.ROOT, "| %s | %d | %.0f | %.0f | %.0f |%n", what, sorted.size(), at.apply(0.50), at.apply(0.95), sorted.getLast());
    }

    private static double score(Found f, Case c, FoodSearchTerms terms, FoodScoring.Settings scoring, FoodRanking.Weights weights) {
        return score(f, c, terms, scoring, weights, true);
    }

    private static double score(Found f, Case c, FoodSearchTerms terms, FoodScoring.Settings scoring, FoodRanking.Weights weights, boolean penalty) {
        String region = region(c);
        return FoodScoring.best(f.names(), f.brand().isEmpty() ? null : f.brand(), f.source(), region != null && region.equals(f.region()),
                penalty && region != null && "BRANDED".equals(f.source()) && !f.region().isEmpty() && !region.equals(f.region()), terms, scoring, weights);
    }

    /** The case's words as the app reads them: a Turkish searcher's with their possessive forms (K-1326). */
    private static FoodSearchTerms terms(Case c) {
        return "tr".equals(language(c)) ? FoodSearchTerms.of(c.q()).inTurkish() : FoodSearchTerms.of(c.q());
    }

    /** The language the names are shown in: Turkish for a Turkish case, English otherwise (the app sends the device's language). */
    private static String language(Case c) {
        return c.tr() != null ? "tr" : "en";
    }

    /** The region the app's search reads for the case: only a region the database has foods for (FoodRegion.KNOWN); "GB" is none today. */
    private static String region(Case c) {
        return c.region() != null && FoodRegion.KNOWN.contains(c.region()) ? c.region() : null;
    }

    private static List<Found> concat(List<Found> a, List<Found> b) {
        List<Found> all = new ArrayList<>(a);
        all.addAll(b);
        return all;
    }

    /** Every case's pool, as the database cuts it, in one psql session (read only, with a time limit per statement). */
    private static Map<Integer, List<Found>> run(String host, List<FoodSearchTerms> terms, List<Case> cases, FoodRanking.Weights weights, boolean typos,
            Map<Integer, Double> millis) throws IOException, InterruptedException {
        // psql's own clock per statement (inside the database container: no network), summed per case into millis.
        StringBuilder script = new StringBuilder("set default_transaction_read_only = on;\nset statement_timeout = '60s';\n\\timing on\n");
        for (int i = 0; i < cases.size(); i++) {
            Case c = cases.get(i);
            FoodStore.Searcher searcher = new FoodStore.Searcher(Optional.empty(), Optional.ofNullable(region(c)), Optional.of(language(c)));
            FoodStore.Statement statement = FoodStore.statement(terms.get(i), searcher, typos, weights.pool(), weights, true);
            String sql = render(statement).replace("select " + FoodStore.COLUMNS + ", score from (",
                    "select concat_ws(chr(31), id, " + flat("name") + ", " + flat("coalesce(brand, '')") + ", source, region, " + flat("coalesce(localized, '')")
                            + ", " + flat("coalesce((select n.name from nutrition.food_name n where n.food_id = best.id and n.lang = '" + language(c) + "'), '')") + ") from (");
            script.append("\\echo '").append(MARK).append(i).append("'\n");
            if (typos) {
                script.append("begin;\nselect set_config('pg_trgm.word_similarity_threshold', '").append(weights.typoSimilarity()).append("', true) \\g /dev/null\n");
            }
            script.append(sql).append(";\n");
            if (typos) {
                script.append("commit;\n");
            }
        }
        Process psql = new ProcessBuilder("ssh", host,
                "docker exec -i keel-postgres-1 sh -c 'psql -X -q -At -v ON_ERROR_STOP=1 -U \"$POSTGRES_USER\" -d \"$POSTGRES_DB\"'")
                .redirectError(ProcessBuilder.Redirect.INHERIT).start();
        Thread writer = new Thread(() -> {
            try (var in = psql.getOutputStream()) {
                in.write(script.toString().getBytes(StandardCharsets.UTF_8));
            } catch (IOException e) {
                throw new java.io.UncheckedIOException(e);
            }
        });
        writer.start();
        String output = new String(psql.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        writer.join();
        if (psql.waitFor() != 0) {
            throw new IllegalStateException("psql failed");
        }
        Map<Integer, List<Found>> pools = new LinkedHashMap<>();
        int at = -1;
        for (String line : output.split("\n")) {
            if (line.startsWith(MARK)) {
                at = Integer.parseInt(line.substring(MARK.length()).strip());
                pools.put(at, new ArrayList<>());
            } else if (at >= 0 && line.startsWith("Time: ")) {
                millis.merge(at, Double.parseDouble(line.substring("Time: ".length()).split(" ")[0]), Double::sum);
            } else if (at >= 0 && line.indexOf(FIELD) >= 0) {
                String[] f = line.split(String.valueOf(FIELD), -1);
                pools.get(at).add(new Found(f[0], f[1], f[2], f[3], f[4], f[5], f[6]));
            }
        }
        for (int i = 0; i < cases.size(); i++) {
            pools.putIfAbsent(i, new ArrayList<>());
        }
        return pools;
    }

    /** A text column on one line and without the field separator: a line break or a separator inside a name or brand would split the row. */
    private static String flat(String column) {
        return "translate(" + column + ", chr(10) || chr(13) || chr(31), '   ')";
    }

    /** The statement with its named parameters written in as SQL literals (strings quoted, text arrays as ARRAY[...]). */
    static String render(FoodStore.Statement statement) {
        Matcher m = Pattern.compile("(?<![:\\w]):([A-Za-z]\\w*)").matcher(statement.sql());
        StringBuilder sql = new StringBuilder();
        while (m.find()) {
            String name = m.group(1);
            if (!statement.params().containsKey(name)) {
                // Not a parameter: a POSIX class of a regular expression ("[[:space:]]").
                m.appendReplacement(sql, Matcher.quoteReplacement(m.group()));
                continue;
            }
            m.appendReplacement(sql, Matcher.quoteReplacement(literal(statement.params().get(name))));
        }
        m.appendTail(sql);
        return sql.toString();
    }

    private static String literal(Object value) {
        if (value instanceof String[] array) {
            return "ARRAY[" + String.join(", ", java.util.Arrays.stream(array).map(SearchEvaluation::quote).toList()) + "]::text[]";
        }
        if (value instanceof Number number) {
            return number.toString();
        }
        return quote(String.valueOf(value));
    }

    private static String quote(String text) {
        return "'" + text.replace("'", "''") + "'";
    }

    private static List<Case> read(Path file) throws IOException {
        JsonNode root = JsonMapper.builder().build().readTree(Files.readString(file));
        List<Case> cases = new ArrayList<>();
        for (JsonNode c : root.get("cases")) {
            cases.add(new Case(c.get("q").asString(), c.hasNonNull("region") ? c.get("region").asString() : null, pattern(c.get("right")),
                    pattern(c.get("wrong")), pattern(c.get("tr"))));
        }
        return cases;
    }

    /** As written, with Unicode word characters: \\b after ç or ı is a word's end ("pirinç", "tereyağı"). */
    private static Pattern pattern(JsonNode node) {
        return node == null || node.isNull() || node.asString().isEmpty() ? null : Pattern.compile(node.asString(), Pattern.UNICODE_CHARACTER_CLASS);
    }

    private static Binder binder(Path yaml) throws IOException {
        StandardEnvironment environment = new StandardEnvironment();
        new YamlPropertySourceLoader().load("application", new FileSystemResource(yaml)).forEach(environment.getPropertySources()::addLast);
        return Binder.get(environment);
    }

    private SearchEvaluation() {
    }
}
