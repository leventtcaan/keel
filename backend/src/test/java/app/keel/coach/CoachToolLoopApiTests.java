package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.consent.ConsentTextVersions;
import app.keel.identity.TestSessions;
import app.keel.persistence.PostgresTestConfiguration;
import app.keel.profile.TestOnboarding;
import app.keel.shared.AccountId;
import app.keel.subscription.TestWebhooks;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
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
 * The tool loop over POST /v1/coach/messages (ADR-277 #2, #5): every step is a call of its own through CoachModel — the consent
 * gate and the month's spend each time — and the person's message is one use of the day however many steps it takes. Past the
 * step limit, or for a tool that was not offered, the engine's words and the use stays (the model was asked); a provider that fails
 * mid-turn gives the use back. A stand-in read tool is offered here (the real ones come in K-1479).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import({PostgresTestConfiguration.class, CoachToolLoopApiTests.StandInTool.class})
class CoachToolLoopApiTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String STANDS = "The call stands this week, and the cut is 500 kcal a day.";

    /** A read tool that says nothing of anyone and counts its runs. */
    @TestConfiguration
    static class StandInTool {

        static final List<String> RUNS = Collections.synchronizedList(new ArrayList<>());

        @Bean
        @Primary
        CoachTools standInTools() {
            CoachTool tool = new CoachTool() {
                @Override
                public String name() {
                    return "get_week_call";
                }

                @Override
                public String run(AccountId account, String arguments) {
                    RUNS.add(arguments);
                    if (FAILS.get()) {
                        throw new IllegalStateException("the reader failed");
                    }
                    return RESULT.get();
                }
            };
            String definitions = """
                    {"tools": [{"name": "get_week_call", "description": "This week's call.", "dataType": "coach question", "kind": "read",
                      "parameters": {"type": "object", "additionalProperties": false, "properties": {}, "required": []}}]}""";
            CoachTools.Consents everything = new CoachTools.Consents() {
                @Override
                public boolean health(AccountId account) {
                    return true;
                }

                @Override
                public boolean carries(AccountId account, String dataType) {
                    return true;
                }
            };
            return new CoachTools(List.of(tool), ToolDefinitions.read(definitions), ToolDefinitions.declared(definitions), everything);
        }

        static final java.util.concurrent.atomic.AtomicBoolean FAILS = new java.util.concurrent.atomic.AtomicBoolean();
        static final java.util.concurrent.atomic.AtomicReference<String> RESULT = new java.util.concurrent.atomic.AtomicReference<>();
    }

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
    void forget() {
        fake = (FakeLanguageModel) model;
        fake.forget();
        StandInTool.RUNS.clear();
        StandInTool.FAILS.set(false);
        StandInTool.RESULT.set("{\"action\":\"ADJUST_CALORIES\"}");
        jdbc.sql("delete from coach.model_spend").update();
    }

    @Test
    void aNumberAToolReadMayBeSaidAndOneItDidNotReadDropsTheReply() throws Exception {
        // ADR-277 #6 (K-1479): what the tool read is a fact of the turn, with its unit; not a fact before it is read.
        AccountId account = withACutStep();
        StandInTool.RESULT.set("{\"kcalLeft\":1200}");
        String left = "You have 1,200 kcal left today, and the cut is 500 kcal a day.";
        fake.callTools(new ToolCall("c1", "get_week_call", "{}"));
        fake.answer(JSON.writeValueAsString(Map.of("reply", left, "topic", "WHY", "numbersUsed", List.of(1200, 500))));

        assertThat(ok(ask(account, "How much is left?"))).containsEntry("mode", "MODEL").containsEntry("reply", left);

        fake.answer(JSON.writeValueAsString(Map.of("reply", left, "topic", "WHY", "numbersUsed", List.of(1200, 500))));
        assertThat(ok(ask(account, "And now?"))).as("no tool read it this turn").containsEntry("mode", "DETERMINISTIC");
    }

    @Test
    void aToolThatFailsGivesTheEnginesWordsAndTheUseBack() throws Exception {
        // K-1479 (ADR-277 Ek 1 (f)): a reader of ours that fails is no fault of the person's — as a provider that is down.
        AccountId account = withACutStep();
        StandInTool.FAILS.set(true);
        fake.callTools(new ToolCall("c1", "get_week_call", "{}"));
        fake.answer(told());

        assertThat(ok(ask(account, "Why?"))).containsEntry("mode", "DETERMINISTIC").containsEntry("copyKey", "coach.answer.call");
        assertThat(fake.requests()).as("no step after the failure").hasSize(1);
        assertThat(used(account)).isZero();
    }

    private static String told() {
        return JSON.writeValueAsString(Map.of("reply", STANDS, "topic", "WHY", "numbersUsed", List.of(500)));
    }

    @Test
    void aToolStepIsACallOfItsOwnCountedAndTheMessageIsOneUse() throws Exception {
        AccountId account = withACutStep();
        fake.answer(new ModelReply("", 1_000_000, 0, List.of(new ToolCall("c1", "get_week_call", "{}"))));
        fake.answer(told(), 1_000_000, 500_000);

        assertThat(ok(ask(account, "Why less food?"))).containsEntry("mode", "MODEL").containsEntry("reply", STANDS);

        assertThat(StandInTool.RUNS).containsExactly("{}");
        assertThat(fake.requests()).hasSize(2).allSatisfy(request -> {
            assertThat(request.tools()).extracting(ModelRequest.Tool::name).containsExactly("get_week_call");
            assertThat(request.schema()).isNotNull();
        });
        assertThat(fake.requests().get(1).turns()).containsExactly(Turn.user("Why less food?"),
                Turn.calling(List.of(new ToolCall("c1", "get_week_call", "{}"))), Turn.toolResult("c1", "{\"action\":\"ADJUST_CALORIES\"}"));
        assertThat(calls()).isEqualTo(2);
        // The test prices (0.10 in, 0.40 out per million): 0.10 for the step, 0.10 + 0.20 for the answer.
        assertThat(jdbc.sql("select cost_usd from coach.model_spend").query(java.math.BigDecimal.class).single()).isEqualByComparingTo("0.40");
        assertThat(used(account)).isEqualTo(1);
    }

    @Test
    void pastTheStepLimitTheEnginesWordsAndTheUseStays() throws Exception {
        AccountId account = withACutStep();
        for (int step = 1; step <= 5; step++) {
            fake.callTools(new ToolCall("c" + step, "get_week_call", "{}"));
        }

        assertThat(ok(ask(account, "Why?"))).containsEntry("mode", "DETERMINISTIC").containsEntry("copyKey", "coach.answer.call").containsKey("call")
                .doesNotContainKeys("reply", "topic", "drafts");
        assertThat(StandInTool.RUNS).hasSize(4);
        assertThat(calls()).isEqualTo(5);
        assertThat(used(account)).isEqualTo(1);
    }

    @Test
    void aProviderThatFailsMidTurnGivesTheEnginesWordsAndTheUseBack() throws Exception {
        AccountId account = withACutStep();
        fake.callTools(new ToolCall("c1", "get_week_call", "{}"));
        fake.thenFail(new ModelUnavailable("OpenAI answered 503"));

        assertThat(ok(ask(account, "Why?"))).containsEntry("mode", "DETERMINISTIC").containsEntry("copyKey", "coach.answer.call");
        assertThat(calls()).as("the step that answered and the one that failed").isEqualTo(2);
        assertThat(used(account)).isZero();
    }

    @Test
    void aToolThatWasNotOfferedRunsNothingAndTheCallStays() throws Exception {
        AccountId account = withACutStep();
        Map<String, Object> before = latest(account);
        fake.callTools(new ToolCall("c1", "apply_call", "{\"decisionId\":\"" + before.get("id") + "\"}"));
        fake.answer(told());

        assertThat(ok(ask(account, "Apply it."))).containsEntry("mode", "DETERMINISTIC").containsEntry("copyKey", "coach.answer.call");
        assertThat(StandInTool.RUNS).isEmpty();
        assertThat(fake.requests()).hasSize(1);
        assertThat(latest(account)).isEqualTo(before);
        assertThat(used(account)).isEqualTo(1);
    }

    private int calls() {
        return jdbc.sql("select coalesce(sum(calls), 0) from coach.model_spend").query(Integer.class).single();
    }

    private int used(AccountId account) {
        return jdbc.sql("select coalesce(sum(used), 0) from subscription.daily_use where account_id = :a").param("a", account.value())
                .query(Integer.class).single();
    }

    /** A subscriber with both consents, weighed in, with this week's call kept as a cut's step of 500 kcal a day. */
    private AccountId withACutStep() throws Exception {
        AccountId account = TestSessions.newAccount();
        TestSessions.bearer(context, account);
        TestWebhooks.subscribe(mvc, context, account);
        send(account, "/v1/consents/HEALTH_DATA", "PUT", Map.of("textVersion", ConsentTextVersions.HEALTH_DATA));
        send(account, "/v1/consents/THIRD_PARTY_AI", "PUT", Map.of("textVersion", ConsentTextVersions.THIRD_PARTY_AI, "provider", "Example AI",
                "dataTypes", List.of("meal photo", "meal note", "coach question")));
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

    private Map<String, Object> latest(AccountId account) throws Exception {
        return ok(send(account, "/v1/decisions/current", "GET", null));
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
