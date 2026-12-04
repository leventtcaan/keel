package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalStateException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.keel.privacy.AiChannel;
import app.keel.privacy.AiResponse;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import java.net.URI;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * OpenAI's chat completions as the coach's model (ADR-092 #4): what is asked (no storing, the strict schema, the cap, the
 * key only in a header), what is read back (the text and the tokens), and what a failure is (one more try for a 429, a 5xx or
 * no answer; then the engine's words). No network: a stand-in channel answers.
 */
class OpenAiLanguageModelTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String KEY = "sk-test-not-a-real-key";
    private static final String OK = "{\"choices\":[{\"message\":{\"content\":\"{\\\"reply\\\":\\\"x\\\"}\",\"refusal\":null},\"finish_reason\":\"stop\"}],"
            + "\"usage\":{\"prompt_tokens\":288,\"completion_tokens\":65}}";

    /** Answers in order what it is told, remembers what was posted. */
    private static final class Channel implements AiChannel {
        final Deque<Supplier<AiResponse>> answers = new ArrayDeque<>();
        final List<URI> uris = new ArrayList<>();
        final List<Map<String, String>> headers = new ArrayList<>();
        final List<String> bodies = new ArrayList<>();
        final List<Duration> timeouts = new ArrayList<>();

        Channel then(AiResponse answer) {
            answers.add(() -> answer);
            return this;
        }

        Channel thenFail(RuntimeException failure) {
            answers.add(() -> {
                throw failure;
            });
            return this;
        }

        @Override
        public AiResponse post(URI uri, Map<String, String> headers, String json, Duration timeout) {
            uris.add(uri);
            this.headers.add(headers);
            bodies.add(json);
            timeouts.add(timeout);
            return answers.removeFirst().get();
        }
    }

    private static OpenAiLanguageModel model(Double temperature, String effort) {
        return new OpenAiLanguageModel(new OpenAiProperties(KEY, null, Duration.ofSeconds(7), temperature, effort));
    }

    private static ModelRequest request(Channel channel, ModelRequest.Schema schema) {
        return new ModelRequest(Purpose.EXPLAIN, "gpt-5-nano-2025-08-07", 600, "system words", List.of(Turn.user("why?")), schema, channel);
    }

    private static final ModelRequest.Schema SCHEMA = new ModelRequest.Schema("coach_reply", Map.of("type", "object", "additionalProperties", false));

    @Test
    void theRequestIsStoredNowhereStrictlyShapedAndCappedAndTheKeyIsOnlyAHeader() {
        Channel channel = new Channel().then(new AiResponse(200, OK));

        model(null, "minimal").complete(request(channel, SCHEMA));

        assertThat(channel.uris).containsExactly(URI.create("https://api.openai.com/v1/chat/completions"));
        assertThat(channel.headers.getFirst()).containsExactly(Map.entry("Authorization", "Bearer " + KEY));
        assertThat(channel.timeouts).containsExactly(Duration.ofSeconds(7));
        assertThat(channel.bodies.getFirst()).doesNotContain(KEY);
        JsonNode body = JSON.readTree(channel.bodies.getFirst());
        assertThat(body.path("model").asString()).isEqualTo("gpt-5-nano-2025-08-07");
        assertThat(body.path("store").asBoolean(true)).isFalse();
        assertThat(body.path("max_completion_tokens").asInt()).isEqualTo(600);
        assertThat(body.path("reasoning_effort").asString()).isEqualTo("minimal");
        assertThat(body.has("temperature")).as("a reasoning model refuses a temperature").isFalse();
        assertThat(body.path("response_format").path("type").asString()).isEqualTo("json_schema");
        assertThat(body.path("response_format").path("json_schema").path("strict").asBoolean()).isTrue();
        assertThat(body.path("response_format").path("json_schema").path("name").asString()).isEqualTo("coach_reply");
        assertThat(body.path("messages").path(0).path("role").asString()).isEqualTo("system");
        assertThat(body.path("messages").path(0).path("content").asString()).isEqualTo("system words");
        assertThat(body.path("messages").path(1).path("role").asString()).isEqualTo("user");
        assertThat(body.path("messages").path(1).path("content").asString()).isEqualTo("why?");
    }

    @Test
    void thePartOfThePromptOpenAiHadCachedIsRead() {
        // K-1482: Chat Completions reports it as usage.prompt_tokens_details.cached_tokens (reference, read 4 Dec 2026); it is billed at the
        // cached input price. An answer without it had none cached.
        String cached = "{\"choices\":[{\"message\":{\"content\":\"{}\"},\"finish_reason\":\"stop\"}],"
                + "\"usage\":{\"prompt_tokens\":3100,\"completion_tokens\":80,\"prompt_tokens_details\":{\"cached_tokens\":2816,\"audio_tokens\":0}}}";
        Channel channel = new Channel().then(new AiResponse(200, cached)).then(new AiResponse(200, OK));

        ModelReply reply = model(null, "minimal").complete(request(channel, SCHEMA));
        assertThat(reply.inputTokens()).isEqualTo(3100);
        assertThat(reply.cachedInputTokens()).isEqualTo(2816);
        assertThat(reply.outputTokens()).isEqualTo(80);
        assertThat(model(null, "minimal").complete(request(channel, SCHEMA)).cachedInputTokens()).isZero();
    }

    private static final ModelRequest.Tool WEEK_CALL = new ModelRequest.Tool("get_week_call", "This week's call.",
            Map.of("type", "object", "additionalProperties", false, "properties", Map.of(), "required", List.of()));

    /** As OpenAI answered a synthetic tool call on 4 Dec 2026 (K-1478 live check): no content, one call, finish_reason tool_calls. */
    private static final String CALLING = "{\"choices\":[{\"message\":{\"role\":\"assistant\",\"content\":null,\"tool_calls\":[{\"id\":\"call_1\","
            + "\"type\":\"function\",\"function\":{\"name\":\"get_week_call\",\"arguments\":\"{}\"}}],\"refusal\":null},\"finish_reason\":\"tool_calls\"}],"
            + "\"usage\":{\"prompt_tokens\":226,\"completion_tokens\":20}}";

    @Test
    void theToolsGoAsStrictFunctionsOneCallAtATimeWithTheReplySchemaStillBound() {
        // ADR-277 #5: function tools, strict, no parallel calls; the reply schema stays for the last answer (checked live, K-1478).
        Channel channel = new Channel().then(new AiResponse(200, OK));

        model(null, "minimal").complete(new ModelRequest(Purpose.EXPLAIN, "m", 600, "s", List.of(Turn.user("why?")), SCHEMA, channel, List.of(WEEK_CALL)));

        JsonNode body = JSON.readTree(channel.bodies.getFirst());
        assertThat(body.path("tools")).hasSize(1);
        JsonNode tool = body.path("tools").path(0);
        assertThat(tool.path("type").asString()).isEqualTo("function");
        assertThat(tool.path("function").path("name").asString()).isEqualTo("get_week_call");
        assertThat(tool.path("function").path("description").asString()).isEqualTo("This week's call.");
        assertThat(tool.path("function").path("strict").asBoolean()).isTrue();
        assertThat(tool.path("function").path("parameters").path("additionalProperties").asBoolean(true)).isFalse();
        assertThat(body.path("parallel_tool_calls").isBoolean()).isTrue();
        assertThat(body.path("parallel_tool_calls").asBoolean(true)).isFalse();
        assertThat(body.path("response_format").path("json_schema").path("name").asString()).isEqualTo("coach_reply");
        assertThat(body.path("reasoning_effort").asString()).isEqualTo("minimal");
    }

    @Test
    void aStepCanForceOneToolOrNoneAndLeftAloneTheModelChooses() {
        // K-1484 (ADR-277 Ek 5): tool_choice as the Chat Completions reference has it (developers.openai.com, 4 Dec 2026) —
        // {"type":"function","function":{"name":...}} forces that tool, "none" forbids any; absent, OpenAI's default with tools is "auto".
        Channel channel = new Channel().then(new AiResponse(200, OK)).then(new AiResponse(200, OK)).then(new AiResponse(200, OK));
        OpenAiLanguageModel model = model(null, "minimal");

        model.complete(new ModelRequest(Purpose.EXPLAIN, "m", 600, "s", List.of(Turn.user("pide")), SCHEMA, channel, List.of(WEEK_CALL),
                ModelRequest.ToolChoice.force("get_week_call")));
        model.complete(new ModelRequest(Purpose.EXPLAIN, "m", 600, "s", List.of(Turn.user("pide")), SCHEMA, channel, List.of(WEEK_CALL),
                ModelRequest.ToolChoice.NONE));
        model.complete(new ModelRequest(Purpose.EXPLAIN, "m", 600, "s", List.of(Turn.user("pide")), SCHEMA, channel, List.of(WEEK_CALL)));

        JsonNode forced = JSON.readTree(channel.bodies.get(0)).path("tool_choice");
        assertThat(forced.path("type").asString()).isEqualTo("function");
        assertThat(forced.path("function").path("name").asString()).isEqualTo("get_week_call");
        assertThat(JSON.readTree(channel.bodies.get(1)).path("tool_choice").asString()).isEqualTo("none");
        assertThat(JSON.readTree(channel.bodies.get(2)).has("tool_choice")).isFalse();
        assertThat(JSON.readTree(channel.bodies.get(0)).path("reasoning_effort").asString()).as("the effort stays minimal").isEqualTo("minimal");
    }

    @Test
    void aStepCanRequireOneOrMoreOfItsTools() {
        // K-1481: "required" — the model must call one or more of the step's tools (Chat Completions reference, 4 Dec 2026).
        Channel channel = new Channel().then(new AiResponse(200, OK));

        model(null, "minimal").complete(new ModelRequest(Purpose.EXPLAIN, "m", 600, "s", List.of(Turn.user("82 kg")), SCHEMA, channel, List.of(WEEK_CALL),
                ModelRequest.ToolChoice.REQUIRED));

        assertThat(JSON.readTree(channel.bodies.get(0)).path("tool_choice").asString()).isEqualTo("required");
    }

    @Test
    void aToolForcedThatIsNotOfferedIsAMistakeOfOurs() {
        assertThatThrownBy(() -> new ModelRequest(Purpose.EXPLAIN, "m", 600, "s", List.of(Turn.user("pide")), SCHEMA, null, List.of(WEEK_CALL),
                ModelRequest.ToolChoice.force("draft_meal"))).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void withoutToolsNeitherToolsNorParallelCallsAreSent() {
        Channel channel = new Channel().then(new AiResponse(200, OK));

        model(null, null).complete(request(channel, SCHEMA));

        JsonNode body = JSON.readTree(channel.bodies.getFirst());
        assertThat(body.has("tools")).isFalse();
        assertThat(body.has("parallel_tool_calls")).isFalse();
    }

    @Test
    void aToolCallIsReadWithItsIdNameAndArgumentsAndNoText() {
        ModelReply reply = model(null, null).complete(request(new Channel().then(new AiResponse(200, CALLING)), SCHEMA));

        assertThat(reply.toolCalls()).containsExactly(new ToolCall("call_1", "get_week_call", "{}"));
        assertThat(reply.text()).isEmpty();
        assertThat(reply.inputTokens()).isEqualTo(226);
        assertThat(reply.outputTokens()).isEqualTo(20);
        assertThat(model(null, null).complete(request(new Channel().then(new AiResponse(200, OK)), SCHEMA)).toolCalls()).isEmpty();
    }

    @Test
    void theModelsCallAndTheToolsResultGoBackAsTheirOwnMessages() {
        Channel channel = new Channel().then(new AiResponse(200, OK));
        List<Turn> turns = List.of(Turn.user("why?"), Turn.calling(List.of(new ToolCall("call_1", "get_week_call", "{}"))),
                Turn.toolResult("call_1", "{\"action\":\"CONTINUE\"}"));

        model(null, null).complete(new ModelRequest(Purpose.EXPLAIN, "m", 600, "s", turns, SCHEMA, channel, List.of(WEEK_CALL)));

        JsonNode messages = JSON.readTree(channel.bodies.getFirst()).path("messages");
        JsonNode calling = messages.path(2);
        assertThat(calling.path("role").asString()).isEqualTo("assistant");
        assertThat(calling.has("content")).as("a call carries no words").isFalse();
        assertThat(calling.path("tool_calls").path(0).path("id").asString()).isEqualTo("call_1");
        assertThat(calling.path("tool_calls").path(0).path("type").asString()).isEqualTo("function");
        assertThat(calling.path("tool_calls").path(0).path("function").path("name").asString()).isEqualTo("get_week_call");
        assertThat(calling.path("tool_calls").path(0).path("function").path("arguments").asString()).isEqualTo("{}");
        JsonNode result = messages.path(3);
        assertThat(result.path("role").asString()).isEqualTo("tool");
        assertThat(result.path("tool_call_id").asString()).isEqualTo("call_1");
        assertThat(result.path("content").asString()).isEqualTo("{\"action\":\"CONTINUE\"}");
    }

    @Test
    void aModelWithATemperatureAndNoEffortGetsOnlyThat() {
        Channel channel = new Channel().then(new AiResponse(200, OK));

        model(0.2, null).complete(request(channel, null));

        JsonNode body = JSON.readTree(channel.bodies.getFirst());
        assertThat(body.path("temperature").asDouble()).isEqualTo(0.2);
        assertThat(body.has("reasoning_effort")).isFalse();
        assertThat(body.path("response_format").path("type").asString()).as("no schema: a JSON object").isEqualTo("json_object");
    }

    @Test
    void aPictureGoesAsADataUrlInTheUsersTurn() {
        Channel channel = new Channel().then(new AiResponse(200, OK));
        Turn turn = Turn.userWithPicture("what is this", new Picture("image/jpeg", new byte[] {1, 2, 3}));

        model(null, null).complete(new ModelRequest(Purpose.PHOTO_MEAL, "m", 100, "s", List.of(turn), null, channel));

        JsonNode content = JSON.readTree(channel.bodies.getFirst()).path("messages").path(1).path("content");
        assertThat(content.path(0).path("text").asString()).isEqualTo("what is this");
        assertThat(content.path(1).path("image_url").path("url").asString()).isEqualTo("data:image/jpeg;base64,AQID");
    }

    @Test
    void theTextAndTheTokensComeBack() {
        ModelReply reply = model(null, null).complete(request(new Channel().then(new AiResponse(200, OK)), SCHEMA));

        assertThat(reply.text()).isEqualTo("{\"reply\":\"x\"}");
        assertThat(reply.inputTokens()).isEqualTo(288);
        assertThat(reply.outputTokens()).isEqualTo(65);
    }

    @Test
    void aRefusalOrAnEmptyAnswerIsEmptyTextWhichNoSchemaReads() {
        String refusal = "{\"choices\":[{\"message\":{\"content\":null,\"refusal\":\"I can't help with that\"}}],\"usage\":{\"prompt_tokens\":10,\"completion_tokens\":3}}";

        ModelReply reply = model(null, null).complete(request(new Channel().then(new AiResponse(200, refusal)), SCHEMA));

        assertThat(reply.text()).isEmpty();
        assertThat(reply.inputTokens()).isEqualTo(10);
    }

    @Test
    void aRateLimitOrAServerErrorIsTriedOnceMore() {
        Channel limited = new Channel().then(new AiResponse(429, "{\"error\":{}}")).then(new AiResponse(200, OK));
        Channel broken = new Channel().then(new AiResponse(503, "")).then(new AiResponse(200, OK));
        Channel silent = new Channel().thenFail(new ApiException(ErrorCode.SERVICE_UNAVAILABLE)).then(new AiResponse(200, OK));

        for (Channel channel : List.of(limited, broken, silent)) {
            assertThat(model(null, null).complete(request(channel, SCHEMA)).text()).isNotEmpty();
            assertThat(channel.bodies).hasSize(2);
        }
    }

    @Test
    void afterTheSecondFailureTheModelIsUnavailableAndNothingIsTriedAgain() {
        Channel channel = new Channel().then(new AiResponse(500, "oops")).then(new AiResponse(429, "slow down"));

        assertThatThrownBy(() -> model(null, null).complete(request(channel, SCHEMA))).isInstanceOf(ModelUnavailable.class)
                .hasMessageNotContaining("oops").hasMessageNotContaining("slow down");
        assertThat(channel.bodies).hasSize(2);
    }

    @Test
    void aRefusedKeyOrRequestIsNotRetried() {
        for (int status : new int[] {400, 401, 403, 404}) {
            Channel channel = new Channel().then(new AiResponse(status, "{\"error\":\"bad key " + KEY + "\"}"));

            assertThatThrownBy(() -> model(null, null).complete(request(channel, SCHEMA))).isInstanceOf(ModelUnavailable.class)
                    .hasMessageNotContaining(KEY).hasMessageContaining(String.valueOf(status));
            assertThat(channel.bodies).as("status " + status).hasSize(1);
        }
    }

    @Test
    void noConsentIsNotAProviderFailureAndIsNeverRetried() {
        Channel channel = new Channel().thenFail(new ApiException(ErrorCode.CONSENT_REQUIRED));

        assertThatThrownBy(() -> model(null, null).complete(request(channel, SCHEMA))).isInstanceOfSatisfying(ApiException.class,
                refused -> assertThat(refused.code()).isEqualTo(ErrorCode.CONSENT_REQUIRED));
        assertThat(channel.bodies).hasSize(1);
    }

    @Test
    void anAnswerThatIsNotJsonIsUnavailable() {
        assertThatThrownBy(() -> model(null, null).complete(request(new Channel().then(new AiResponse(200, "<html>")), SCHEMA)))
                .isInstanceOf(ModelUnavailable.class);
    }

    @Test
    void withoutTheChannelOfThePrivacyModuleItDoesNotRun() {
        assertThatIllegalStateException().isThrownBy(() -> model(null, null).complete(new ModelRequest(Purpose.EXPLAIN, "m", 1, "s", List.of())))
                .withMessageContaining("channel");
    }

    @Test
    void itDoesNotStartWithoutAKeyAndTheKeyIsInNoPrintedForm() {
        assertThatIllegalStateException().isThrownBy(() -> new OpenAiLanguageModel(new OpenAiProperties(" ", null, null, null, null)))
                .withMessageContaining("KEEL_OPENAI_API_KEY");
        assertThatIllegalStateException().isThrownBy(() -> new OpenAiLanguageModel(new OpenAiProperties(null, null, null, null, null)));
        assertThat(new OpenAiProperties(KEY, null, null, null, null).toString()).doesNotContain(KEY).contains("set");
        assertThatIllegalStateException().isThrownBy(() -> new OpenAiProperties(KEY, null, Duration.ZERO, null, null));
        assertThatIllegalStateException().isThrownBy(() -> new OpenAiProperties(KEY, null, null, 3.0, null));
    }
}
