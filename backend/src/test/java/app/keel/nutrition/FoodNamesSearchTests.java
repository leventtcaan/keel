package app.keel.nutrition;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.consent.ConsentTextVersions;
import app.keel.identity.TestSessions;
import app.keel.persistence.PostgresTestConfiguration;
import app.keel.shared.AccountId;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import tools.jackson.databind.json.JsonMapper;

/**
 * Food names by language (K-1287, ADR-100 #4): the names file's names are searched and shown in the request's language. "bal" in Turkish is USDA's
 * Honey, shown as "Bal", ahead of names that only start with the word; in English the same food is "Honey". Only this class's foods are looked at.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestConfiguration.class)
class FoodNamesSearchTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String MINE = "k1287:";

    @Autowired
    MockMvcTester mvc;

    @Autowired
    ApplicationContext context;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    FoodNameImporter importer;

    @BeforeEach
    void foods() {
        food("honey", "Honey", null, "SR_LEGACY", "US");
        food("balsamic", "Balsamic vinegar", null, "SR_LEGACY", "US");
        food("cicek", "Çiçek Balı", "Balparmak", "BRANDED", "TR");
        food("soup", "Mercimek çorbası", null, "RECIPE", "TR");
        importer.load(FoodNames.read("""
                {"version": "test", "foods": [
                  {"food": "k1287:honey", "check": "Q10987", "names": {"en": {"name": "Honey"}, "tr": {"name": "Bal", "aliases": ["süzme bal"]}}},
                  {"food": "k1287:soup", "check": "manual", "names": {"en": {"name": "Lentil soup"}}},
                  {"food": "k1287:gone", "check": "manual", "names": {"tr": {"name": "Yok"}}}
                ]}"""), "test");
    }

    @AfterEach
    void noFoodLeftForOtherTests() {
        jdbc.sql("delete from nutrition.food where id like 'k1287:%'").update();
    }

    @Autowired
    FoodFinder finder;

    @Test
    void theCoachsFinderCarriesEveryNameSoTheTurkishWordIsHeldWhole() {
        // K-1485 (ADR-277 Ek 6): the meal draft's sure match reads these, not only the stored "Honey".
        FoodFinder.FoodMatch honey = finder.find("bal", 50).stream().filter(food -> food.id().equals(MINE + "honey")).findFirst().orElseThrow();

        assertThat(honey.names()).containsExactlyInAnyOrder("Honey", "Bal", "süzme bal");
        assertThat(honey.holdsWhole(List.of("bal"))).isTrue();
        assertThat(finder.find("mercimek", 50).stream().filter(food -> food.id().equals(MINE + "soup")).findFirst().orElseThrow().names())
                .containsExactly("Lentil soup");
        assertThat(finder.find("balsamic", 50).stream().filter(food -> food.id().equals(MINE + "balsamic")).findFirst().orElseThrow().names())
                .as("no names: none").isEmpty();
    }

    @Test
    void balInTurkishIsTheHoneyShownAsBalAheadOfEveryNameThatOnlyStartsWithIt() throws Exception {
        List<Map<String, Object>> found = mine(found("bal", "tr-TR"));

        assertThat(found).extracting(food -> food.get("id")).first().isEqualTo(MINE + "honey");
        assertThat(found.getFirst()).containsEntry("name", "Bal");
        assertThat(mine(found("süzme bal", "tr-TR"))).extracting(food -> food.get("id")).first().as("an alias finds it too").isEqualTo(MINE + "honey");
    }

    @Test
    void inEnglishTheSameFoodIsHoneyAndADishHasItsEnglishName() throws Exception {
        assertThat(mine(found("honey", "en-US")).getFirst()).containsEntry("id", MINE + "honey").containsEntry("name", "Honey");
        assertThat(mine(found("bal", "en-US"))).extracting(food -> food.get("name")).as("a Turkish word still finds it, shown in English").contains("Honey");
        assertThat(mine(found("lentil soup", "en-US")).getFirst()).containsEntry("id", MINE + "soup").containsEntry("name", "Lentil soup");
        assertThat(mine(found("mercimek", "tr-TR")).getFirst()).as("no Turkish name: its own").containsEntry("name", "Mercimek çorbası");
    }

    @Test
    void aFoodFoundOnlyByAnotherLanguagesNameIsNotCutFromThePool() throws Exception {
        // Review of #936: more than a pool of names that start with "bal", and an English user typing the Turkish word: honey is still found first.
        for (int i = 0; i < 120; i++) {
            food("bal-" + i, "Balance bar " + i, "Brand", "BRANDED", "US");
        }

        assertThat(mine(found("bal", "en-US"))).extracting(food -> food.get("id")).first().isEqualTo(MINE + "honey");
        assertThat(mine(found("süzme bal", "en-US"))).extracting(food -> food.get("id")).first().isEqualTo(MINE + "honey");
    }

    @Test
    void inTurkishHoneyProductsComeBeforeANameThatOnlyStartsWithBal() throws Exception {
        // K-1326: "Çiçek Balı" is bal + ı; "Baldo Pirinç" only starts with the letters.
        food("baldo", "Baldo Pirinç", "Metro Chef", "BRANDED", "TR");

        assertThat(mine(found("bal", "tr-TR"))).extracting(food -> food.get("id")).containsSubsequence(MINE + "honey", MINE + "cicek", MINE + "baldo");
    }

    @Test
    void theLabelChangesButNotThePortionsTheStoredNameGives() throws Exception {
        // Review of #936: the measures are read off the stored name ("Mercimek çorbası"), not the English label.
        Map<String, Object> english = mine(found("lentil soup", "en-US")).getFirst();
        Map<String, Object> turkish = mine(found("mercimek", "tr-TR")).getFirst();

        assertThat(english.get("name")).isEqualTo("Lentil soup");
        assertThat(english.get("portions")).isEqualTo(turkish.get("portions"));
        assertThat(english.get("defaultAmount")).isEqualTo(turkish.get("defaultAmount"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void anEstimateNamesItsItemsInTheLanguageSoTheLoggedMealDoesToo() throws Exception {
        // Review of #936: the app logs and suggests by the estimate's name; a Turkish user's honey is "Bal" there too.
        String body = JSON.writeValueAsString(Map.of("items", List.of(Map.of("foodId", MINE + "honey", "amount", Map.of("quantity", 20, "unit", "g")))));
        for (String[] language : new String[][] {{"tr-TR", "Bal"}, {"en-US", "Honey"}}) {
            var result = mvc.post().uri("/v1/food-estimates").header("Authorization", TestSessions.bearer(context, account())).header("Accept-Language", language[0])
                    .contentType(MediaType.APPLICATION_JSON).content(body).exchange();
            assertThat(result).hasStatusOk();
            List<Map<String, Object>> items = (List<Map<String, Object>>) JSON.readValue(result.getResponse().getContentAsString(), Map.class).get("items");
            assertThat(items.getFirst()).as(language[0]).containsEntry("name", language[1]);
        }
    }

    @Test
    @SuppressWarnings("unchecked")
    void aMealLoggedInOneLanguageIsReadInTheRequestsLanguage() throws Exception {
        // Walk-through of 30 Nov (K-1341): a meal logged before the names file, or in English, kept its stored name ("Honey"), and a Turkish
        // user read it in English in the day, "Same as yesterday" and the tray. The meal is named again in the request's language.
        AccountId account = account();
        assertThat(mvc.put().uri("/v1/consents/HEALTH_DATA").header("Authorization", TestSessions.bearer(context, account))
                .contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(Map.of("textVersion", ConsentTextVersions.HEALTH_DATA)))
                .exchange()).hasStatusOk();
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        String meal = JSON.writeValueAsString(Map.of("clientId", UUID.randomUUID().toString(), "eatenAt", today.atTime(12, 0).toInstant(ZoneOffset.UTC).toString(),
                "slot", "LUNCH", "items", List.of(Map.of("foodId", MINE + "honey", "amount", Map.of("quantity", 20, "unit", "g", "certainty", "ESTIMATED")))));
        var logged = mvc.post().uri("/v1/meals").header("Authorization", TestSessions.bearer(context, account)).header("Accept-Language", "en-US")
                .contentType(MediaType.APPLICATION_JSON).content(meal).exchange();
        assertThat(logged).hasStatus(201);

        for (String[] language : new String[][] {{"tr-TR", "Bal"}, {"en-US", "Honey"}}) {
            for (String uri : List.of("/v1/meals?day=" + today, "/v1/meals?from=" + today + "&to=" + today)) {
                var read = mvc.get().uri(uri).header("Authorization", TestSessions.bearer(context, account)).header("Accept-Language", language[0]).exchange();
                assertThat(read).hasStatusOk();
                List<Map<String, Object>> meals = JSON.readValue(read.getResponse().getContentAsString(), List.class);
                List<Map<String, Object>> items = (List<Map<String, Object>>) meals.getFirst().get("items");
                assertThat(items.getFirst()).as(language[0] + " " + uri).containsEntry("name", language[1]);
            }
        }
    }

    @Test
    void oneFoodIsShownInTheLanguageToo() throws Exception {
        var result = mvc.get().uri("/v1/foods/" + MINE + "honey").header("Authorization", TestSessions.bearer(context, account()))
                .header("Accept-Language", "tr-TR").exchange();
        assertThat(result).hasStatusOk();
        assertThat(JSON.readValue(result.getResponse().getContentAsString(), Map.class)).containsEntry("name", "Bal");
    }

    @Test
    void theFileIsLoadedExactlyAgainAndAnIdTheDatabaseLacksIsCounted() {
        FoodNameImporter.Imported again = importer.load(FoodNames.read("""
                {"version": "test", "foods": [{"food": "k1287:soup", "check": "manual", "names": {"en": {"name": "Lentil soup"}}},
                  {"food": "k1287:gone", "check": "manual", "names": {"tr": {"name": "Yok"}}}]}"""), "test");

        assertThat(again).isEqualTo(new FoodNameImporter.Imported(1, 1));
        assertThat(jdbc.sql("select count(*) from nutrition.food_name where food_id = 'k1287:honey'").query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select localized from nutrition.food where id = 'k1287:honey'").query(String.class).optional()).isEmpty();
        assertThat(jdbc.sql("select search_folded from nutrition.food where id = 'k1287:soup'").query(String.class).single()).contains("lentil soup");
    }

    private void food(String number, String name, String brand, String source, String region) {
        jdbc.sql("""
                insert into nutrition.food (id, name, brand, source, kcal, protein_g, carbs_g, fat_g, region, dataset)
                values (:id, :name, :brand, :source, 300, 1, 80, 0, :region, :dataset) on conflict (id) do nothing""")
                .param("id", MINE + number).param("name", name).param("brand", brand).param("source", source).param("region", region)
                .param("dataset", "RECIPE".equals(source) ? "RECIPE" : "FDC").update();
    }

    private static AccountId account() {
        return TestSessions.newAccount();
    }

    private List<Map<String, Object>> mine(List<Map<String, Object>> foods) {
        return foods.stream().filter(food -> ((String) food.get("id")).startsWith(MINE)).toList();
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> found(String query, String language) throws Exception {
        var result = mvc.post().uri("/v1/foods/search").header("Authorization", TestSessions.bearer(context, account())).header("Accept-Language", language)
                .contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(Map.of("q", query, "limit", 50))).exchange();
        assertThat(result).hasStatusOk();
        return JSON.readValue(result.getResponse().getContentAsString(), List.class);
    }
}
