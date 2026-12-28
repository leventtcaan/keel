package app.keel.nutrition;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.consent.ConsentTextVersions;
import app.keel.identity.TestSessions;
import app.keel.shared.AccountId;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationContext;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * How right the food search and the barcode are (K-1581, ADR-286 #5), asked the way the app asks: its requests, its language header, a
 * profile with the market's time zone, on a database filled by the server's own importers from the public releases. Not a test of a
 * rule but a measurement: it writes {@code build/food-quality.md} and fails only when it could not measure. Run by
 * {@code ./gradlew foodQuality} where that database is (.github/workflows/food-quality.yml); left out of {@code test}. No user's
 * data and no running server is touched.
 */
@Tag("food-quality")
@SpringBootTest(properties = "keel.nutrition.search.fold-backfill.enabled=true")
@AutoConfigureMockMvc
class FoodQuality {

    private static final Path LISTS = Path.of("src/test/resources/nutrition/quality");
    private static final int LOOKED_AT = 3;
    private static final int SEARCH_BAR = 45;
    private static final int BARCODE_BAR = 24;
    private static final double LABEL_TOLERANCE = 0.10;
    private static final int IMPORT_HOURS = 5;
    private static final JsonMapper JSON = JsonMapper.builder().build();

    /** Where a person of the market is and which language the app says (it sends the language alone). */
    private enum Market {
        US("en", "America/New_York"), UK("en", "Europe/London"), TR("tr", "Europe/Istanbul");

        private final String language;
        private final String zone;

        Market(String language, String zone) {
            this.language = language;
            this.zone = zone;
        }
    }

    @Autowired
    MockMvcTester mvc;

    @Autowired
    ApplicationContext context;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    FoodImportQueue queue;

    private final Map<Market, String> bearers = new EnumMap<>(Market.class);

    @Test
    void measure() throws Exception {
        CountDownLatch imported = new CountDownLatch(1);
        queue.submit(imported::countDown);
        assertThat(imported.await(IMPORT_HOURS, TimeUnit.HOURS)).as("the imports queued at the start are done").isTrue();
        jdbc.sql("analyze nutrition.food").update();
        if (Boolean.parseBoolean(System.getenv("FOOD_QUALITY_IMPORT_ONLY"))) {
            // The run that fills the database: nothing to measure yet.
            return;
        }
        for (Market market : Market.values()) {
            bearers.put(market, person(market));
        }
        StringBuilder report = new StringBuilder("# Food quality\n\n").append(database());
        StringBuilder rows = new StringBuilder();
        int found = search("search-50.json", "Search, the fixed 50", rows);
        int holdout = search("search-holdout.json", "Search, the holdout (never fixed for)", rows);
        int read = barcodes(rows);
        report.append("\n| measure | right | of | bar |\n|---|---|---|---|\n")
                .append("| search, right food in the first 3 with a sane kcal | ").append(found).append(" | 50 | ").append(SEARCH_BAR).append(" |\n")
                .append("| the same, holdout | ").append(holdout).append(" | ").append(cases("search-holdout.json").size()).append(" | |\n")
                .append("| barcode, kcal within 10% of the label | ").append(read).append(" | 30 | ").append(BARCODE_BAR).append(" |\n").append(rows);
        Files.createDirectories(Path.of("build"));
        Files.writeString(Path.of("build/food-quality.md"), report);
        assertThat(jdbc.sql("select count(*) from nutrition.food").query(Long.class).single()).as("a whole database, not an empty one").isGreaterThan(1_000_000L);
    }

    private int search(String file, String title, StringBuilder out) throws Exception {
        List<JsonNode> cases = cases(file);
        // Once unmeasured: a server's cache is warm, a runner's is not, and a read past the time limit answers from the generic foods alone.
        for (JsonNode c : cases) {
            found(c);
        }
        int passed = 0;
        out.append("\n## ").append(title).append("\n\n| | market | query | first three (kcal per 100 g) | sane kcal | ms |\n|---|---|---|---|---|---|\n");
        for (JsonNode c : cases) {
            long start = System.nanoTime();
            List<JsonNode> top = found(c);
            long ms = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start);
            Pattern right = Pattern.compile(c.get("right").asString());
            Pattern wrong = Pattern.compile(c.get("wrong").asString());
            int low = c.get("kcal").get(0).asInt();
            int high = c.get("kcal").get(1).asInt();
            boolean pass = false;
            List<String> shown = new ArrayList<>();
            for (JsonNode food : top) {
                String name = FoodSearchTerms.fold(food.get("name").asString());
                int kcal = kcal(food, market(c));
                boolean named = right.matcher(name).find() && !wrong.matcher(name).find();
                boolean ok = named && kcal >= low && kcal <= high;
                pass |= ok;
                shown.add((ok ? "**" : "") + label(food) + " " + kcal + (ok ? "**" : named ? " (kcal)" : ""));
            }
            passed += pass ? 1 : 0;
            out.append("| ").append(pass ? "✓" : "✗").append(" | ").append(c.get("market").asString()).append(" | ").append(c.get("q").asString()).append(" | ")
                    .append(String.join(" · ", shown)).append(" | ").append(low).append("-").append(high).append(" | ").append(ms).append(" |\n");
        }
        return passed;
    }

    private int barcodes(StringBuilder out) throws Exception {
        int passed = 0;
        out.append("\n## Barcode\n\n| | market | product | barcode | label | served | off by |\n|---|---|---|---|---|---|---|\n");
        for (JsonNode c : cases("barcode-30.json")) {
            Market market = market(c);
            MockHttpServletResponse answer = post("/v1/foods/barcode-lookup", market, Map.of("gtin", c.get("barcode").asString()));
            double label = c.get("kcal").asDouble();
            String served = "not found";
            String off = "";
            boolean pass = false;
            if (answer.getStatus() == 200) {
                JsonNode food = JSON.readTree(answer.getContentAsString());
                int kcal = kcal(food, market);
                double by = (kcal - label) / label;
                pass = Math.abs(by) <= LABEL_TOLERANCE;
                served = label(food) + " " + kcal;
                off = String.format(Locale.ROOT, "%+.0f%%", by * 100);
            } else {
                assertThat(answer.getStatus()).as("found or not found, nothing else").isEqualTo(404);
            }
            passed += pass ? 1 : 0;
            out.append("| ").append(pass ? "✓" : "✗").append(" | ").append(market).append(" | ").append(c.get("product").asString()).append(" | ")
                    .append(c.get("barcode").asString()).append(" | ").append(label).append(" | ").append(served).append(" | ").append(off).append(" |\n");
        }
        return passed;
    }

    private List<JsonNode> found(JsonNode c) throws Exception {
        MockHttpServletResponse answer = post("/v1/foods/search", market(c), Map.of("q", c.get("q").asString()));
        assertThat(answer.getStatus()).isEqualTo(200);
        List<JsonNode> foods = new ArrayList<>();
        JSON.readTree(answer.getContentAsString()).forEach(foods::add);
        return foods.subList(0, Math.min(LOOKED_AT, foods.size()));
    }

    /** The one number the app shows for 100 g: the middle of the estimate's range (ADR-090 Ek 8). */
    private int kcal(JsonNode food, Market market) throws Exception {
        MockHttpServletResponse answer = post("/v1/food-estimates", market, Map.of("items", List.of(Map.of("foodId", food.get("id").asString(),
                "amount", Map.of("quantity", BigDecimal.valueOf(100), "unit", "g")))));
        assertThat(answer.getStatus()).isEqualTo(200);
        JsonNode range = JSON.readTree(answer.getContentAsString()).get("kcal");
        return Math.round((range.get("low").asInt() + range.get("high").asInt()) / 2f);
    }

    private MockHttpServletResponse post(String uri, Market market, Object body) throws Exception {
        return send("POST", uri, market.language, bearers.get(market), body);
    }

    private MockHttpServletResponse send(String method, String uri, String language, String bearer, Object body) throws Exception {
        MockHttpServletResponse answer = mvc.method(org.springframework.http.HttpMethod.valueOf(method)).uri(uri).header("Authorization", bearer)
                .header("Accept-Language", language).contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(body)).exchange().getResponse();
        answer.setCharacterEncoding("UTF-8");
        return answer;
    }

    /** A new account of the market, with nothing logged: what a person sees on the first day. */
    private String person(Market market) throws Exception {
        AccountId account = TestSessions.newAccount();
        String bearer = TestSessions.bearer(context, account);
        assertThat(send("PUT", "/v1/consents/HEALTH_DATA", market.language, bearer, Map.of("textVersion", ConsentTextVersions.HEALTH_DATA)).getStatus()).isEqualTo(200);
        assertThat(send("PUT", "/v1/profile", market.language, bearer, Map.of("goal", "LOSE_FAT", "sex", "MALE", "heightCm", 180, "birthYear", 1996,
                "programChoice", "BUILD_ONE_FOR_ME", "units", "METRIC",
                "schedule", Map.of("trainingDays", List.of("MONDAY"), "checkInDay", "MONDAY", "timeZone", market.zone))).getStatus()).isEqualTo(200);
        return bearer;
    }

    private String database() {
        StringBuilder out = new StringBuilder("| dataset | release | foods | skipped |\n|---|---|---|---|\n");
        jdbc.sql("select dataset, release, foods, skipped from nutrition.food_import order by dataset, release").query((row, n) -> out.append("| ")
                .append(row.getString(1)).append(" | ").append(row.getString(2)).append(" | ").append(row.getLong(3)).append(" | ").append(row.getLong(4)).append(" |\n")).list();
        return out.toString();
    }

    private static Market market(JsonNode c) {
        return Market.valueOf(c.get("market").asString());
    }

    private static String label(JsonNode food) {
        return (food.get("name").asString() + (food.hasNonNull("brand") ? " (" + food.get("brand").asString() + ")" : "")).replace("|", "/");
    }

    private static List<JsonNode> cases(String file) throws IOException {
        List<JsonNode> cases = new ArrayList<>();
        JSON.readTree(Files.readString(LISTS.resolve(file))).get("cases").forEach(cases::add);
        return cases;
    }
}
