package app.keel.nutrition;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.consent.ConsentTextVersions;
import app.keel.identity.TestSessions;
import app.keel.persistence.PostgresTestConfiguration;
import app.keel.shared.AccountId;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.json.JsonMapper;

/**
 * Meals and the day's budget (K-209, contract /v1/meals, /v1/days/{day}/budget): a meal is stored with its ranges as
 * they were estimated then; "same as yesterday" logs an earlier meal again; the budget is the day's target minus the
 * eaten range. Meals are health data: HEALTH_DATA consent (ADR-026).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import({PostgresTestConfiguration.class, MealLogTests.Targets.class})
class MealLogTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Autowired
    MockMvcTester mvc;

    @Autowired
    ApplicationContext context;

    @Autowired
    JdbcClient jdbc;

    @BeforeEach
    void foods() {
        jdbc.sql("""
                insert into nutrition.food (id, name, source, kcal, protein_g, carbs_g, fat_g) values
                ('fdc:171477', 'Chicken breast, roasted', 'FOUNDATION', 165, 31, 0, 3.6),
                ('fdc:1897574', 'Toasted oat cereal', 'BRANDED', 400, 10, 70, 8) on conflict (id) do nothing""").update();
    }

    @Test
    void aMealIsStoredOncePerClientIdWithItsRanges() throws Exception {
        AccountId account = consenting();
        Map<String, Object> meal = meal(UUID.randomUUID(), "2026-09-30T12:30:00Z", "LUNCH");

        MvcTestResult first = send(account, "POST", "/v1/meals", meal);
        MvcTestResult again = send(account, "POST", "/v1/meals", meal);

        assertThat(first).hasStatus(201);
        assertThat(again).hasStatus(200);
        assertThat(map(again)).isEqualTo(map(first));
        assertThat(map(first)).containsEntry("slot", "LUNCH").containsEntry("kcal", Map.of("low", 318, "high", 742))
                .containsEntry("proteinG", Map.of("low", 53, "high", 81));
        assertThat((List<Map<String, Object>>) map(first).get("items")).extracting(item -> item.get("name"))
                .containsExactly("Chicken breast, roasted", "Toasted oat cereal");
        assertThat(list(send(account, "GET", "/v1/meals?day=2026-09-30", null))).hasSize(1);
    }

    @Test
    void sameAsYesterdayLogsTheEarlierMealAgain() throws Exception {
        AccountId account = consenting();
        String yesterday = (String) map(send(account, "POST", "/v1/meals", meal(UUID.randomUUID(), "2026-09-29T08:00:00Z", "BREAKFAST"))).get("id");

        MvcTestResult repeated = send(account, "POST", "/v1/meals", Map.of("clientId", UUID.randomUUID(), "eatenAt", "2026-09-30T08:05:00Z",
                "slot", "BREAKFAST", "repeatOf", yesterday));

        assertThat(repeated).hasStatus(201);
        assertThat(map(repeated).get("id")).as("a new meal").isNotEqualTo(yesterday);
        assertThat(map(repeated)).containsEntry("kcal", Map.of("low", 318, "high", 742));
        Object original = list(send(account, "GET", "/v1/meals?day=2026-09-29", null)).getFirst().get("items");
        assertThat(map(repeated).get("items")).as("the items as logged").isEqualTo(original);
        assertThat(list(send(account, "GET", "/v1/meals?day=2026-09-30", null))).hasSize(1);
    }

    @Test
    void aReplayGetsTheStoredMealEvenWhenItsSourceIsGone() throws Exception {
        // ADR-024: the second send of a clientId answers 200 with what was stored — not a 404 because the meal it
        // repeated was deleted in between (K-209 review).
        AccountId account = consenting();
        String yesterday = (String) map(send(account, "POST", "/v1/meals", meal(UUID.randomUUID(), "2026-09-29T08:00:00Z", "BREAKFAST"))).get("id");
        Map<String, Object> repeat = Map.of("clientId", UUID.randomUUID(), "eatenAt", "2026-09-30T08:05:00Z", "slot", "BREAKFAST",
                "repeatOf", yesterday);
        MvcTestResult first = send(account, "POST", "/v1/meals", repeat);
        send(account, "DELETE", "/v1/meals/" + yesterday, null);

        MvcTestResult again = send(account, "POST", "/v1/meals", repeat);

        assertThat(again).hasStatus(200);
        assertThat(map(again)).isEqualTo(map(first));
    }

    @Test
    void aMealIsItemsOrARepeatAndOnlyOfTheUsersOwnMeals() throws Exception {
        AccountId account = consenting();
        AccountId someone = consenting();
        String theirs = (String) map(send(someone, "POST", "/v1/meals", meal(UUID.randomUUID(), "2026-09-29T08:00:00Z", "BREAKFAST"))).get("id");
        Map<String, Object> both = new HashMap<>(meal(UUID.randomUUID(), "2026-09-30T08:00:00Z", "BREAKFAST"));
        both.put("repeatOf", theirs);

        assertThat(send(account, "POST", "/v1/meals", both)).as("items and a repeat").hasStatus(400);
        assertThat(send(account, "POST", "/v1/meals", Map.of("clientId", UUID.randomUUID(), "eatenAt", "2026-09-30T08:00:00Z",
                "slot", "BREAKFAST"))).as("neither").hasStatus(400);
        assertThat(send(account, "POST", "/v1/meals", Map.of("clientId", UUID.randomUUID(), "eatenAt", "2026-09-30T08:00:00Z",
                "slot", "BREAKFAST", "items", List.of()))).as("no items").hasStatus(400);
        assertThat(send(account, "POST", "/v1/meals", Map.of("clientId", UUID.randomUUID(), "eatenAt", "2026-09-30T08:00:00Z",
                "slot", "BREAKFAST", "repeatOf", theirs))).as("someone else's meal").hasStatus(404);
    }

    @Test
    void mealsAreHealthDataAndNeedTheConsent() {
        AccountId account = TestSessions.newAccount();

        assertThat(send(account, "POST", "/v1/meals", meal(UUID.randomUUID(), "2026-09-30T12:30:00Z", "LUNCH"))).hasStatus(403);
        assertThat(send(account, "GET", "/v1/meals?day=2026-09-30", null)).hasStatus(403);
        assertThat(send(account, "GET", "/v1/days/2026-09-30/budget", null)).hasStatus(403);
        assertThat(send(account, "DELETE", "/v1/meals/" + UUID.randomUUID(), null)).hasStatus(403);
    }

    @Test
    void aDeletedMealIsGone() throws Exception {
        AccountId account = consenting();
        String id = (String) map(send(account, "POST", "/v1/meals", meal(UUID.randomUUID(), "2026-09-30T12:30:00Z", "LUNCH"))).get("id");

        assertThat(send(account, "DELETE", "/v1/meals/" + id, null)).hasStatus(204);
        assertThat(send(account, "DELETE", "/v1/meals/" + id, null)).hasStatus(404);
        assertThat(list(send(account, "GET", "/v1/meals?day=2026-09-30", null))).isEmpty();
    }

    @Test
    void aMealBelongsToTheUsersLocalDay() throws Exception {
        AccountId account = consenting();
        send(account, "PUT", "/v1/profile", Map.of("goal", "LOSE_FAT", "sex", "MALE", "heightCm", 180, "birthYear", 1996,
                "programChoice", "BUILD_ONE_FOR_ME", "units", "METRIC",
                "schedule", Map.of("trainingDays", List.of("MONDAY"), "checkInDay", "MONDAY", "timeZone", "Europe/Istanbul")));

        // 22:30 UTC on the 30th is 01:30 on the 1st in Istanbul.
        send(account, "POST", "/v1/meals", meal(UUID.randomUUID(), "2026-09-30T22:30:00Z", "SNACK"));

        assertThat(list(send(account, "GET", "/v1/meals?day=2026-09-30", null))).isEmpty();
        assertThat(list(send(account, "GET", "/v1/meals?day=2026-10-01", null))).hasSize(1);
    }

    @Test
    void theBudgetIsTheTargetMinusTheDaysMeals() throws Exception {
        AccountId account = consenting();
        Targets.WITH_TARGETS.add(account);
        send(account, "POST", "/v1/meals", meal(UUID.randomUUID(), "2026-09-30T12:30:00Z", "LUNCH"));
        send(account, "POST", "/v1/meals", meal(UUID.randomUUID(), "2026-09-29T12:30:00Z", "LUNCH"));   // another day

        Map<String, Object> budget = map(send(account, "GET", "/v1/days/2026-09-30/budget", null));

        assertThat(budget).containsEntry("day", "2026-09-30").containsEntry("targetKcal", 2200)
                .containsEntry("left", Map.of("kcal", Map.of("low", 1458, "high", 1882), "proteinG", Map.of("low", 79, "high", 107)));
        assertThat((Map<String, Object>) budget.get("eaten")).containsEntry("kcal", Map.of("low", 318, "high", 742));
    }

    @Test
    @SuppressWarnings("unchecked")
    void theDaySuggestsTheUsersOwnFoodsInTheirUsualAmountsThatFitWhatIsLeft() throws Exception {
        // K-507: two meals of the last weeks; both foods, in the amount logged, estimated now — as estimated, a range (U5).
        AccountId account = consenting();
        Targets.WITH_TARGETS.add(account);
        send(account, "POST", "/v1/meals", meal(UUID.randomUUID(), "2026-09-20T12:30:00Z", "LUNCH"));
        send(account, "POST", "/v1/meals", meal(UUID.randomUUID(), "2026-09-30T12:30:00Z", "LUNCH"));

        List<Map<String, Object>> suggested = list(send(account, "GET", "/v1/days/2026-09-30/suggestions", null));

        assertThat(suggested).extracting(item -> item.get("foodId")).containsExactlyInAnyOrder("fdc:171477", "fdc:1897574");
        Map<String, Object> chicken = suggested.stream().filter(item -> item.get("foodId").equals("fdc:171477")).findFirst().orElseThrow();
        assertThat((Map<String, Object>) chicken.get("amount")).containsEntry("unit", "g").containsEntry("certainty", "ESTIMATED");
        assertThat(((Number) ((Map<String, Object>) chicken.get("amount")).get("quantity")).intValue()).isEqualTo(200);
        assertThat((Map<String, Object>) chicken.get("kcal")).containsKeys("low", "high");
    }

    @Test
    void aListOfFoodsToAvoidFromAnOlderAppHoldsNothingBackAndAFullDaySuggestsNothing() throws Exception {
        // ADR-130: the list is no longer kept; an older app may still send it, and the cereal is offered as any food eaten.
        AccountId account = consenting();
        Targets.WITH_TARGETS.add(account);
        assertThat(send(account, "PUT", "/v1/profile", Map.of("goal", "LOSE_FAT", "sex", "MALE", "heightCm", 180, "birthYear", 1996,
                "programChoice", "BUILD_ONE_FOR_ME", "units", "METRIC", "food", Map.of("avoid", List.of("cereal")),
                "schedule", Map.of("trainingDays", List.of("MONDAY"), "checkInDay", "MONDAY", "timeZone", "UTC")))).hasStatusOk();
        send(account, "POST", "/v1/meals", meal(UUID.randomUUID(), "2026-09-25T12:30:00Z", "LUNCH"));

        assertThat(list(send(account, "GET", "/v1/days/2026-09-30/suggestions", null))).extracting(item -> item.get("foodId"))
                .containsExactly("fdc:171477", "fdc:1897574");

        // Four such meals today: what is likely left is under nothing — no suggestion, and no word of it (U7).
        for (int i = 0; i < 4; i++) {
            send(account, "POST", "/v1/meals", meal(UUID.randomUUID(), "2026-09-30T1" + i + ":00:00Z", "SNACK"));
        }
        assertThat(list(send(account, "GET", "/v1/days/2026-09-30/suggestions", null))).isEmpty();
    }

    @Test
    void aFewAtMostTheMostEatenFirstAndARecipeGoneSinceIsSkipped() throws Exception {
        jdbc.sql("""
                insert into nutrition.food (id, name, source, kcal, protein_g, carbs_g, fat_g) values
                ('test:k507-apple', 'K-507 test apple', 'FOUNDATION', 52, 0.3, 14, 0.2),
                ('test:k507-pear', 'K-507 test pear', 'FOUNDATION', 57, 0.4, 15, 0.1) on conflict (id) do nothing""").update();
        AccountId account = consenting();
        Targets.WITH_TARGETS.add(account);
        Map<String, Object> recipe = map(send(account, "POST", "/v1/recipes", Map.of("clientId", UUID.randomUUID(), "name", "K-507 bowl",
                "portions", 2, "items", List.of(Map.of("foodId", "test:k507-apple", "amount", Map.of("quantity", 100, "unit", "g"))))));
        // Chicken and cereal three times, the bowl twice, the apple once (later), the pear once (earlier).
        for (int day = 20; day <= 22; day++) {
            send(account, "POST", "/v1/meals", meal(UUID.randomUUID(), "2026-09-" + day + "T12:30:00Z", "LUNCH"));
        }
        for (int day = 23; day <= 24; day++) {
            send(account, "POST", "/v1/meals", Map.of("clientId", UUID.randomUUID(), "eatenAt", "2026-09-" + day + "T08:00:00Z", "slot", "BREAKFAST",
                    "items", List.of(Map.of("foodId", "recipe:" + recipe.get("id"), "amount", Map.of("quantity", 1, "unit", "portion")))));
        }
        send(account, "POST", "/v1/meals", Map.of("clientId", UUID.randomUUID(), "eatenAt", "2026-09-26T16:00:00Z", "slot", "SNACK",
                "items", List.of(Map.of("foodId", "test:k507-apple", "amount", Map.of("quantity", 150, "unit", "g")))));
        send(account, "POST", "/v1/meals", Map.of("clientId", UUID.randomUUID(), "eatenAt", "2026-09-25T16:00:00Z", "slot", "SNACK",
                "items", List.of(Map.of("foodId", "test:k507-pear", "amount", Map.of("quantity", 150, "unit", "g")))));
        assertThat(send(account, "DELETE", "/v1/recipes/" + recipe.get("id"), null)).hasStatus(204);

        // The bowl is gone: skipped, not a failure; three at most, the most eaten first, then the most recent.
        assertThat(list(send(account, "GET", "/v1/days/2026-09-30/suggestions", null))).extracting(item -> item.get("foodId"))
                .containsExactly("fdc:171477", "fdc:1897574", "test:k507-apple");
    }

    @Test
    void suggestionsNeedATargetAndTheConsent() {
        assertThat(send(consenting(), "GET", "/v1/days/2026-09-30/suggestions", null)).hasStatus(404);
        assertThat(send(TestSessions.newAccount(), "GET", "/v1/days/2026-09-30/suggestions", null)).hasStatus(403);
    }

    @Test
    void noTargetYetIsNoBudget() {
        assertThat(send(consenting(), "GET", "/v1/days/2026-09-30/budget", null)).hasStatus(404);
    }

    @Test
    void eachDaysProteinIsTheSumOfItsMealsRangesForTheDaysAsked() throws Exception {
        // MealTotals.proteinByDay (K-220): the days from and to both included, each day's low and high summed apart, a day
        // with no meal absent, another account's meals never.
        AccountId account = consenting();
        Map<String, Object> one = map(send(account, "POST", "/v1/meals", meal(UUID.randomUUID(), "2026-09-28T08:00:00Z", "BREAKFAST")));
        send(account, "POST", "/v1/meals", meal(UUID.randomUUID(), "2026-09-28T19:00:00Z", "DINNER"));
        send(account, "POST", "/v1/meals", meal(UUID.randomUUID(), "2026-09-30T12:00:00Z", "LUNCH"));
        send(account, "POST", "/v1/meals", meal(UUID.randomUUID(), "2026-09-27T12:00:00Z", "LUNCH"));
        send(account, "POST", "/v1/meals", meal(UUID.randomUUID(), "2026-10-01T12:00:00Z", "LUNCH"));
        send(consenting(), "POST", "/v1/meals", meal(UUID.randomUUID(), "2026-09-29T12:00:00Z", "LUNCH"));
        Map<String, Object> protein = (Map<String, Object>) one.get("proteinG");
        int low = (Integer) protein.get("low");
        int high = (Integer) protein.get("high");

        Map<java.time.LocalDate, MealTotals.ProteinRange> days = context.getBean(MealTotals.class).proteinByDay(account,
                java.time.LocalDate.of(2026, 9, 28), java.time.LocalDate.of(2026, 9, 30));

        assertThat(days).containsExactly(Map.entry(java.time.LocalDate.of(2026, 9, 28), new MealTotals.ProteinRange(2 * low, 2 * high)),
                Map.entry(java.time.LocalDate.of(2026, 9, 30), new MealTotals.ProteinRange(low, high)));
    }

    private AccountId consenting() {
        AccountId account = TestSessions.newAccount();
        assertThat(send(account, "PUT", "/v1/consents/HEALTH_DATA", Map.of("textVersion", ConsentTextVersions.HEALTH_DATA))).hasStatusOk();
        return account;
    }

    private static Map<String, Object> meal(UUID clientId, String eatenAt, String slot) {
        return Map.of("clientId", clientId, "eatenAt", eatenAt, "slot", slot, "items", List.of(
                Map.of("foodId", "fdc:171477", "amount", Map.of("quantity", 200, "unit", "g", "certainty", "WEIGHED")),
                Map.of("foodId", "fdc:1897574", "amount", Map.of("quantity", 50, "unit", "g"))));
    }

    private MvcTestResult send(AccountId account, String method, String uri, Object body) {
        var request = switch (method) {
            case "GET" -> mvc.get();
            case "PUT" -> mvc.put();
            case "DELETE" -> mvc.delete();
            default -> mvc.post();
        };
        request = request.uri(uri).header("Authorization", TestSessions.bearer(context, account));
        if (body != null) {
            request = request.contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(body));
        }
        return request.exchange();
    }

    private static Map<String, Object> map(MvcTestResult result) throws Exception {
        return JSON.readValue(result.getResponse().getContentAsString(), Map.class);
    }

    private static List<Map<String, Object>> list(MvcTestResult result) throws Exception {
        return JSON.readValue(result.getResponse().getContentAsString(), List.class);
    }

    /**
     * The day's targets as decision gives them: 2200 kcal, 160 g protein, for the accounts a test names. Primary over
     * decision's own (K-216), so nutrition's budget is tested apart from how a plan is made; ApplyDecisionApiTests reads
     * the budget through the real one.
     */
    @TestConfiguration(proxyBeanMethods = false)
    static class Targets {

        static final Set<AccountId> WITH_TARGETS = ConcurrentHashMap.newKeySet();

        @Bean
        @Primary
        DailyTargets dailyTargets() {
            return (account, day) -> WITH_TARGETS.contains(account) ? Optional.of(new DailyTargets.Targets(2200, 160)) : Optional.empty();
        }
    }
}
