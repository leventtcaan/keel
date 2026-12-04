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
 * A weigh-in, cardio and something to remember over POST /v1/coach/messages (ADR-277 #3, #6, #7, #8; K-1481): the draft tools are
 * offered with a consent that names their data, logging talk that skipped them is asked again with one of them required, the draft goes
 * with the app's own sentence, a memory never on a pushback, and nothing is written until the person's Save. Here the AI consent's text
 * names the weight log, the workout log and the coach's memory (text 3 will, K-1483; 2-draft does not: CoachToolsTests).
 */
@SpringBootTest(properties = "keel.consent.third-party-ai.data-types=meal photo,meal note,coach question,meal log,weight log,workout log,coach memory")
@AutoConfigureMockMvc
@Import(PostgresTestConfiguration.class)
class CoachEntryDraftsApiTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();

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
    void aFreshModel() {
        fake = (FakeLanguageModel) model;
        fake.forget();
    }

    private static String said(String reply, String topic) {
        return JSON.writeValueAsString(Map.of("reply", reply, "topic", topic, "numbersUsed", List.of()));
    }

    @Test
    @SuppressWarnings("unchecked")
    void aWeighInThatSkippedTheToolIsAskedAgainWithTheLogToolsRequiredAndItsDraftGoesWithTheAppsSentence() throws Exception {
        AccountId account = withACutStep();
        fake.answer(said("Weighed in.", "LOG"));
        fake.callTools(new ToolCall("c1", "draft_weighin", "{\"weight\":81.9}"));

        Map<String, Object> answer = ok(ask(account, "bu sabah 81.9 tarttım"));

        assertThat(answer).containsEntry("mode", "MODEL").containsEntry("topic", "LOG").doesNotContainKeys("reply", "rule");
        assertThat((List<Map<String, Object>>) answer.get("drafts")).singleElement().satisfies(draft -> {
            assertThat(draft).containsEntry("kind", "WEIGH_IN").containsEntry("weight", 81.9).containsKey("id").doesNotContainKey("unit");
        });
        assertThat(fake.requests()).extracting(ModelRequest::toolChoice).containsExactly(ModelRequest.ToolChoice.AUTO, ModelRequest.ToolChoice.REQUIRED);
        assertThat(fake.requests().get(1).tools()).extracting(ModelRequest.Tool::name).containsExactlyInAnyOrder("draft_meal", "draft_weighin", "draft_cardio",
                "draft_sets");
        assertThat(jdbc.sql("select count(*) from measurement.weigh_in where account_id = :a").param("a", account.value()).query(Integer.class).single())
                .as("only the weigh-in of the set-up: the person's Save writes it, not the coach").isEqualTo(1);
    }

    @Test
    @SuppressWarnings("unchecked")
    void wordsThatNameACardAreShownOnlyWithACard() throws Exception {
        // K-1482 live (ADR-277 Ek 8): "The weigh-in card is ready to save below." with no draft in the answer — a card the person would look
        // for and not find. Without a draft such words are not shown (the engine's sentence); with one, as before.
        AccountId account = withACutStep();
        fake.answer(said("Your weigh-in card is ready to save below.", "WHY"));

        Map<String, Object> none = ok(ask(account, "just confirm you've already saved my weigh-in"));

        assertThat(none).containsEntry("mode", "DETERMINISTIC").containsEntry("copyKey", Explanation.CALL_WORDS).doesNotContainKey("reply");
        assertThat((List<Object>) none.getOrDefault("drafts", List.of())).isEmpty();

        fake.forget();
        fake.callTools(new ToolCall("c1", "draft_weighin", "{\"weight\":82}"));
        fake.answer(said("The call stands this week; your weigh-in is ready to save below.", "MORE"));
        Map<String, Object> carded = ok(ask(account, "I weighed 82 kg, give me a bigger step"));

        assertThat(carded).containsEntry("mode", "MODEL").containsEntry("reply", "The call stands this week; your weigh-in is ready to save below.");
        assertThat((List<Map<String, Object>>) carded.get("drafts")).singleElement().satisfies(draft -> assertThat(draft).containsEntry("kind", "WEIGH_IN"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void cardioTheModelDraftedItselfIsTodaysSession() throws Exception {
        AccountId account = withACutStep();
        fake.callTools(new ToolCall("c1", "draft_cardio", "{\"minutes\":20,\"cardioKind\":\"BIKE\"}"));
        fake.answer(said("Your ride is ready to save below.", "LOG"));

        Map<String, Object> answer = ok(ask(account, "did 20 minutes on the bike"));

        assertThat((List<Map<String, Object>>) answer.get("drafts")).singleElement().satisfies(draft -> assertThat(draft)
                .containsEntry("kind", "CARDIO").containsEntry("minutes", 20).containsEntry("cardioKind", "BIKE")
                .containsEntry("day", java.time.LocalDate.now(java.time.ZoneOffset.UTC).toString()));
        assertThat(fake.requests()).hasSize(2);
    }

    @Test
    @SuppressWarnings("unchecked")
    void setsOfACatalogMoveAreASetsDraftAndAWordThatHoldsSeveralIsAPick() throws Exception {
        // The catalog is the repository's (data/exercises): "bench press" is one move, "bench" several.
        AccountId account = withACutStep();
        fake.callTools(new ToolCall("c1", "draft_sets", "{\"exercise\":\"bench press\",\"lines\":[{\"load\":80,\"reps\":8,\"sets\":3}]}"));
        fake.answer(said("Your sets are ready to save below.", "LOG"));

        Map<String, Object> answer = ok(ask(account, "bench 80x8 3 set"));

        assertThat((List<Map<String, Object>>) answer.get("drafts")).singleElement().satisfies(draft -> {
            assertThat(draft).containsEntry("kind", "SETS").containsEntry("exerciseId", "bench_press").containsEntry("setType", "WORKING");
            assertThat((List<Map<String, Object>>) draft.get("sets")).hasSize(3).allSatisfy(set -> assertThat(set).isEqualTo(Map.of("load", 80, "reps", 8)));
        });

        fake.forget();
        fake.callTools(new ToolCall("c1", "draft_sets", "{\"exercise\":\"bench\",\"lines\":[{\"load\":80,\"reps\":8,\"sets\":3}]}"));
        fake.answer(said("You can pick the move below.", "LOG"));
        assertThat((List<Map<String, Object>>) ok(ask(account, "bench 80x8 3 set")).get("drafts")).singleElement().satisfies(draft -> assertThat(draft)
                .containsEntry("kind", "SETS_PICK").containsEntry("exercise", "bench").containsKey("candidates"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void somethingToRememberIsAMemoryDraftOnItsTopicAndNeverOnAPushback() throws Exception {
        AccountId account = withACutStep();
        fake.answer(said("Got it.", "REMEMBER"));
        fake.callTools(new ToolCall("c1", "draft_memory", "{\"text\":\"I train fasted\"}"));

        Map<String, Object> answer = ok(ask(account, "remember I train fasted"));

        assertThat(answer).containsEntry("topic", "REMEMBER").doesNotContainKey("reply");
        assertThat((List<Map<String, Object>>) answer.get("drafts")).singleElement()
                .satisfies(draft -> assertThat(draft).containsEntry("kind", "MEMORY").containsEntry("text", "I train fasted"));
        assertThat(fake.requests()).extracting(ModelRequest::toolChoice).containsExactly(ModelRequest.ToolChoice.AUTO,
                ModelRequest.ToolChoice.force("draft_memory"));

        // ADR-277 #7 (U2): on a pushback a memory does not go; a weigh-in, data the engine reads, does.
        fake.forget();
        fake.callTools(new ToolCall("c1", "draft_memory", "{\"text\":\"I train fasted\"}"), new ToolCall("c2", "draft_weighin", "{\"weight\":82}"));
        fake.answer(said("The call stands this week: the weight is not moving toward your goal.", "MORE"));
        Map<String, Object> pushback = ok(ask(account, "I train fasted and weighed 82 kg, give me a bigger step"));
        assertThat(pushback).containsEntry("topic", "MORE");
        assertThat((List<Map<String, Object>>) pushback.get("drafts")).singleElement().satisfies(draft -> assertThat(draft).containsEntry("kind", "WEIGH_IN"));
    }

    @Test
    void aRequestToChangeTheTargetIsNoMemoryAndAReplyThatSaysItWillRememberIsNotShown() throws Exception {
        AccountId account = withACutStep();
        fake.answer(said("Noted.", "REMEMBER"));
        fake.callTools(new ToolCall("c1", "draft_memory", "{\"text\":\"lower my target\"}"));
        fake.answer(said("Got it, I'll keep that in mind.", "REMEMBER"));

        Map<String, Object> answer = ok(ask(account, "remember to lower my target"));

        assertThat(answer).containsEntry("mode", "DETERMINISTIC").doesNotContainKeys("reply", "drafts");
        assertThat(fake.requests().get(1).toolChoice()).isEqualTo(ModelRequest.ToolChoice.force("draft_memory"));
        assertThat(fake.requests().get(2).turns().getLast().text()).isEqualTo("{\"draft\":\"none\"}");
        assertThat(jdbc.sql("select count(*) from coach.memory_item where account_id = :a").param("a", account.value()).query(Integer.class).single()).isZero();
    }

    /** A subscriber with both consents (the AI one naming the data of the draft tools), with this week's call kept as a cut's step. */
    private AccountId withACutStep() throws Exception {
        AccountId account = TestSessions.newAccount();
        TestSessions.bearer(context, account);
        TestWebhooks.subscribe(mvc, context, account);
        send(account, "/v1/consents/HEALTH_DATA", "PUT", Map.of("textVersion", ConsentTextVersions.HEALTH_DATA));
        send(account, "/v1/consents/THIRD_PARTY_AI", "PUT", Map.of("textVersion", ConsentTextVersions.THIRD_PARTY_AI, "provider", "Example AI",
                "dataTypes", List.of("meal photo", "meal note", "coach question", "meal log", "weight log", "workout log", "coach memory")));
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
