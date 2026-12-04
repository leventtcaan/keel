package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.consent.ConsentTextVersions;
import app.keel.identity.TestSessions;
import app.keel.persistence.PostgresTestConfiguration;
import app.keel.profile.TestOnboarding;
import app.keel.shared.AccountId;
import app.keel.subscription.TestWebhooks;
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
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.json.JsonMapper;

/**
 * "Two slices of pide at noon" over POST /v1/coach/messages (ADR-277 #3, #6, #8; K-1480): the model calls draft_meal, the server makes
 * the draft from the database — the food the meal parse is sure of, the person's amount, the food's own measure, and the energy and
 * protein /v1/food-estimates gives for the same items — and returns it in drafts[] with the checked words. Nothing is written until
 * the person's Save. Here the AI consent's text names the meal log (it will with text 3, K-1483; 2-draft does not: CoachToolsTests).
 */
@SpringBootTest(properties = "keel.consent.third-party-ai.data-types=meal photo,meal note,coach question,meal log")
@AutoConfigureMockMvc
@Import(PostgresTestConfiguration.class)
class CoachMealDraftApiTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String READY = "Your lunch is ready to save below.";

    @Autowired
    MockMvcTester mvc;

    @Autowired
    ApplicationContext context;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    LanguageModel model;

    private FakeLanguageModel fake;

    @BeforeEach
    void aSlicedFoodAndAFreshModel() {
        fake = (FakeLanguageModel) model;
        fake.forget();
        // A name no other test's search meets: the database is shared across test classes.
        jdbc.sql("""
                insert into nutrition.food (id, name, brand, source, kcal, protein_g, carbs_g, fat_g) values
                ('k1480:1', 'Zkpide, minced meat', null, 'FOUNDATION', 230, 11, 30, 7) on conflict (id) do nothing""").update();
        jdbc.sql("insert into nutrition.food_serving (food_id, seq, name, grams) values ('k1480:1', 1, '1 slice', 120) on conflict do nothing").update();
    }

    @AfterEach
    void noFoodLeftForOtherTests() {
        jdbc.sql("delete from nutrition.food where id like 'k1480:%'").update();
    }

    private static String pide(String unit) {
        return JSON.writeValueAsString(Map.of("slot", "LUNCH", "items", List.of(Map.of("food", "zkpide", "quantity", 2, "unit", unit))));
    }

    private static String said(String topic) {
        return JSON.writeValueAsString(Map.of("reply", READY, "topic", topic, "numbersUsed", List.of()));
    }

    @Test
    @SuppressWarnings("unchecked")
    void twoSlicesOfPideAreAMealDraftWithTheDatabasesRangesAndNothingIsWritten() throws Exception {
        AccountId account = withACutStep();
        fake.callTools(new ToolCall("c1", "draft_meal", pide("slice")));
        fake.answer(said("LOG"));

        Map<String, Object> answer = ok(ask(account, "öğlen iki dilim zkpide yedim"));

        // K-1484: with a card, the app's sentence (coach.topic.log), never the model's words.
        assertThat(answer).containsEntry("mode", "MODEL").containsEntry("topic", "LOG").doesNotContainKeys("reply", "rule");
        Map<String, Object> draft = ((List<Map<String, Object>>) answer.get("drafts")).getFirst();
        assertThat(draft).containsEntry("kind", "MEAL").containsEntry("slot", "LUNCH").containsKey("id");
        List<Map<String, Object>> items = List.of(Map.of("foodId", "k1480:1", "amount", Map.of("quantity", 2, "unit", "1 slice")));
        assertThat((List<Map<String, Object>>) draft.get("items")).singleElement()
                .isEqualTo(Map.of("foodId", "k1480:1", "name", "Zkpide, minced meat", "amount", Map.of("quantity", 2, "unit", "1 slice")));
        // The same numbers the app's own estimate gives for the same items (U1, U5): the database's, as a range.
        Map<String, Object> estimate = ok(send(account, "/v1/food-estimates", "POST", Map.of("items", items)));
        assertThat(draft.get("kcal")).isEqualTo(estimate.get("kcal"));
        assertThat(draft.get("proteinG")).isEqualTo(estimate.get("proteinG"));
        // The model heard only that it is ready, of which food and in the person's own amount: no number of what it holds.
        assertThat(fake.requests()).hasSize(2);
        assertThat(fake.requests().get(0).tools()).extracting(ModelRequest.Tool::name).contains("draft_meal");
        assertThat(fake.requests().get(1).turns().getLast().text())
                .isEqualTo("{\"draft\":\"ready\",\"foods\":[{\"name\":\"Zkpide, minced meat\",\"quantity\":2,\"measure\":\"slice\"}]}");
        assertThat(jdbc.sql("select count(*) from nutrition.meal where account_id = :a").param("a", account.value()).query(Integer.class).single())
                .as("the person's Save writes it, not the coach").isZero();
    }

    @Test
    @SuppressWarnings("unchecked")
    void aMeasureTheFoodDoesNotHaveIsNoMealToSaveOnlyTheFoodToChooseTheAmountOf() throws Exception {
        // ADR-277 #6: no bowl, no amount and no energy — no gram is invented. K-1484: the food found goes as a meal to choose (MEAL_PICK):
        // the person picks the amount on the meal screen.
        AccountId account = withACutStep();
        fake.callTools(new ToolCall("c1", "draft_meal", pide("bowl")));
        fake.answer(said("LOG"));

        Map<String, Object> answer = ok(ask(account, "two bowls of zkpide for lunch"));

        assertThat(answer).containsEntry("mode", "MODEL").containsEntry("topic", "LOG").doesNotContainKey("reply");
        assertThat((List<Map<String, Object>>) answer.get("drafts")).singleElement().satisfies(draft -> {
            assertThat(draft).containsEntry("kind", "MEAL_PICK").containsEntry("slot", "LUNCH").doesNotContainKeys("kcal", "proteinG");
            assertThat((List<Map<String, Object>>) draft.get("items")).singleElement().isEqualTo(Map.of("food", "zkpide", "confident", true,
                    "candidates", List.of(Map.of("id", "k1480:1", "name", "Zkpide, minced meat"))));
        });
        assertThat(fake.requests().get(1).turns().getLast().text()).isEqualTo("{\"draft\":\"choose\",\"foods\":[{\"name\":\"Zkpide, minced meat\"}]}");
    }

    @Test
    @SuppressWarnings("unchecked")
    void loggingTalkThatSkippedTheDraftIsAskedAgainWithDraftMealForced() throws Exception {
        // K-1484 (ADR-277 Ek 4: the model skipped the tool and said "Meal logged"): routed by its own topic, the server forces the call.
        AccountId account = withACutStep();
        fake.answer(JSON.writeValueAsString(Map.of("reply", "Meal logged.", "topic", "LOG", "numbersUsed", List.of())));
        fake.callTools(new ToolCall("c1", "draft_meal", pide("slice")));

        Map<String, Object> answer = ok(ask(account, "öğlen iki dilim zkpide yedim"));

        assertThat(answer).containsEntry("mode", "MODEL").containsEntry("topic", "LOG").doesNotContainKey("reply");
        assertThat((List<Map<String, Object>>) answer.get("drafts")).singleElement().satisfies(draft -> assertThat(draft).containsEntry("kind", "MEAL"));
        assertThat(fake.requests()).as("the forced call drafted: the turn ends, no step for words").extracting(ModelRequest::toolChoice)
                .containsExactly(ModelRequest.ToolChoice.AUTO, ModelRequest.ToolChoice.force("draft_meal"));
    }

    @Test
    void aQuestionIsNeverForcedIntoADraft() throws Exception {
        // K-1484 live: the model tagged "Is pide a good choice for dinner?" LOG; a question is not routed, so no draft is forced on it.
        AccountId account = withACutStep();
        fake.answer(said("LOG"));

        assertThat(ok(ask(account, "Is zkpide a good choice for dinner?"))).doesNotContainKey("drafts");
        assertThat(fake.requests()).singleElement().satisfies(request -> assertThat(request.toolChoice()).isEqualTo(ModelRequest.ToolChoice.AUTO));
    }

    @Test
    @SuppressWarnings("unchecked")
    void aReplyThatSaysTheMealWasSavedIsNotShownTheCardGoesWithTheAppsSentence() throws Exception {
        // K-1484: the coach never saves; a reply that says it did is not shown. The draft is the server's own, checked without the
        // model's words: on logging talk it goes with the app's sentence (coach.topic.log).
        AccountId account = withACutStep();
        fake.callTools(new ToolCall("c1", "draft_meal", pide("slice")));
        fake.answer(JSON.writeValueAsString(Map.of("reply", "Öğle yemeğini kaydettim.", "topic", "LOG", "numbersUsed", List.of())));

        Map<String, Object> answer = ok(ask(account, "öğlen iki dilim zkpide yedim"));

        assertThat(answer).containsEntry("mode", "MODEL").containsEntry("topic", "LOG").doesNotContainKeys("reply", "rule");
        assertThat((List<Map<String, Object>>) answer.get("drafts")).singleElement().satisfies(draft -> assertThat(draft).containsEntry("kind", "MEAL"));

        // Off logging talk, a dropped reply is the engine's words and no draft (ADR-277 #7 as it was).
        fake.callTools(new ToolCall("c1", "draft_meal", pide("slice")));
        fake.answer(JSON.writeValueAsString(Map.of("reply", "I saved it.", "topic", "WHY", "numbersUsed", List.of())));
        assertThat(ok(ask(account, "öğlen iki dilim zkpide yedim"))).containsEntry("mode", "DETERMINISTIC").doesNotContainKeys("reply", "drafts");
    }

    @Test
    void offTheTopicTheDraftDoesNotGoAndAProviderThatFailsLeavesNone() throws Exception {
        // ADR-277 #7: no draft for something else; a turn the provider fails is the engine's words, no draft (as with the provider off).
        AccountId account = withACutStep();
        fake.callTools(new ToolCall("c1", "draft_meal", pide("slice")));
        fake.answer(said("OFF_TOPIC"));
        assertThat(ok(ask(account, "öğlen iki dilim zkpide yedim"))).containsEntry("topic", "OFF_TOPIC").doesNotContainKeys("reply", "drafts");

        fake.forget();
        fake.callTools(new ToolCall("c1", "draft_meal", pide("slice")));
        fake.thenFail(new ModelUnavailable("OpenAI answered 503"));
        assertThat(ok(ask(account, "öğlen iki dilim zkpide yedim"))).containsEntry("mode", "DETERMINISTIC").doesNotContainKey("drafts");
    }

    /** A subscriber with both consents (the AI one naming the meal log), with this week's call kept as a cut's step of 500 kcal a day. */
    private AccountId withACutStep() throws Exception {
        AccountId account = TestSessions.newAccount();
        TestSessions.bearer(context, account);
        TestWebhooks.subscribe(mvc, context, account);
        send(account, "/v1/consents/HEALTH_DATA", "PUT", Map.of("textVersion", ConsentTextVersions.HEALTH_DATA));
        send(account, "/v1/consents/THIRD_PARTY_AI", "PUT", Map.of("textVersion", ConsentTextVersions.THIRD_PARTY_AI, "provider", "Example AI",
                "dataTypes", List.of("meal photo", "meal note", "coach question", "meal log")));
        assertThat(send(account, "/v1/profile", "PUT", Map.of("goal", "LOSE_FAT", "sex", "MALE", "heightCm", 180, "birthYear", 1996,
                "programChoice", "BUILD_ONE_FOR_ME", "units", "METRIC",
                "schedule", Map.of("trainingDays", List.of("MONDAY"), "checkInDay", "MONDAY", "timeZone", "UTC")))).hasStatusOk();
        TestOnboarding.finishedTwoWeeksAgo(context, account);
        send(account, "/v1/weigh-ins", "POST", Map.of("clientId", UUID.randomUUID(), "measuredAt", java.time.Instant.now().minusSeconds(3600).toString(),
                "kg", 82.4, "source", "MANUAL"));
        String weekOf = (String) ok(send(account, "/v1/check-ins/current", "GET", null)).get("weekOf");
        assertThat(send(account, "/v1/check-ins/current/answers", "POST", Map.of("clientId", UUID.randomUUID(), "weekOf", weekOf, "answers", List.of())))
                .hasStatusOk();
        jdbc.sql("""
                update decision.weekly_call set decision = decision || '{"action": {"type": "ADJUST_CALORIES", "kcalPerDay": -500},
                    "copyKey": "decision.adjust_calories.cut"}'::jsonb where account_id = :a""").param("a", account.value()).update();
        return account;
    }

    private MvcTestResult ask(AccountId account, String text) {
        return send(account, "/v1/coach/messages", "POST", Map.of("text", text));
    }

    private MvcTestResult send(AccountId account, String uri, String method, Object body) {
        var request = switch (method) {
            case "PUT" -> mvc.put();
            case "GET" -> mvc.get();
            default -> mvc.post();
        };
        request = request.uri(uri).header("Authorization", TestSessions.bearer(context, account));
        return (body == null ? request : request.contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(body))).exchange();
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> ok(MvcTestResult result) throws Exception {
        assertThat(result).hasStatusOk();
        return JSON.readValue(result.getResponse().getContentAsString(), Map.class);
    }
}
