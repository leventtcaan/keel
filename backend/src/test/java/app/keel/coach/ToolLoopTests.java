package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalStateException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.keel.shared.AccountId;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/**
 * The coach's tool loop (ADR-277 #5): the model may call the tools it was offered, one step at a time, at most
 * keel.coach.max-tool-steps steps and within keel.coach.turn-timeout; past either, or when it names a tool it was not offered
 * (tier 2 has none), nothing more runs and the turn has no answer — the coach then says what the engine wrote. Every step is a
 * call of its own (here the fake, through the step the coach gives: CoachModel.ask in the server).
 */
class ToolLoopTests {

    private static final AccountId ME = new AccountId(UUID.fromString("00000000-0000-4000-8000-000000000001"));
    private static final Map<String, Object> NO_ARGUMENTS = Map.of("type", "object", "additionalProperties", false, "properties", Map.of(),
            "required", List.of());

    /** A clock that moves only when told: a tool that takes long moves it. */
    private static final class Ticking extends Clock {
        Instant now = Instant.parse("2026-12-04T10:00:00Z");

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    /** A read tool that says what it was asked and counts its runs; it may take time. */
    private static final class Echo implements CoachTool {
        final List<String> arguments = new ArrayList<>();
        final Ticking clock;
        final Duration takes;

        Echo(Ticking clock, Duration takes) {
            this.clock = clock;
            this.takes = takes;
        }

        @Override
        public String name() {
            return "get_week_call";
        }

        @Override
        public String run(AccountId account, String arguments) {
            this.arguments.add(arguments);
            clock.now = clock.now.plus(takes);
            return "{\"read\":" + this.arguments.size() + "}";
        }
    }

    private final FakeLanguageModel fake = new FakeLanguageModel();
    private final Ticking clock = new Ticking();
    private final Echo echo = new Echo(clock, Duration.ofSeconds(1));
    private final List<CoachTools.Offered> offered = List.of(new CoachTools.Offered(new ModelRequest.Tool("get_week_call", "The call.", NO_ARGUMENTS), echo));

    private ToolLoop loop(int maxSteps, Duration timeout) {
        return new ToolLoop(new ToolLoopProperties(maxSteps, timeout), clock);
    }

    private ToolLoop.Outcome run(ToolLoop loop) {
        return loop.run(ME, List.of(Turn.user("why?")), offered,
                (turns, tools) -> fake.complete(new ModelRequest(Purpose.EXPLAIN, "m", 100, "s", turns, null, null, tools)));
    }

    private static ToolCall call(String id, String name) {
        return new ToolCall(id, name, "{}");
    }

    @Test
    void anAnswerWithoutAToolCallIsTheAnswerInOneStep() {
        fake.answer("{\"reply\":\"r\"}");

        ToolLoop.Outcome outcome = run(loop(4, Duration.ofSeconds(30)));

        assertThat(outcome.end()).isEqualTo(ToolLoop.End.ANSWERED);
        assertThat(outcome.answered()).hasValueSatisfying(reply -> assertThat(reply.text()).isEqualTo("{\"reply\":\"r\"}"));
        assertThat(fake.requests()).singleElement().satisfies(request -> {
            assertThat(request.tools()).extracting(ModelRequest.Tool::name).containsExactly("get_week_call");
            assertThat(request.turns()).containsExactly(Turn.user("why?"));
        });
        assertThat(echo.arguments).isEmpty();
    }

    /** A drafting tool (ADR-277 #3): it is given the person's words of the turn, and its draft goes with the answer. */
    private static final class Drafting implements CoachTool {
        final List<String> said = new ArrayList<>();
        /** No food in the words (a workout, K-1484): the call drafts nothing. */
        boolean noFood;
        static final CoachDraft DRAFT = new CoachDraft.Meal("LUNCH", List.of(new CoachDraft.Item("tr:pide", "Pide",
                new CoachDraft.Amount(java.math.BigDecimal.TWO, "1 slice"))), new CoachDraft.Range(400, 520), new CoachDraft.Range(14, 20));

        @Override
        public String name() {
            return "draft_meal";
        }

        @Override
        public String run(AccountId account, String arguments) {
            throw new AssertionError("a draft is made with the person's words");
        }

        @Override
        public Ran run(AccountId account, String arguments, String said) {
            this.said.add(said);
            return noFood ? new Ran("{\"draft\":\"no food\"}", java.util.Optional.empty()) : new Ran("{\"draft\":\"ready\"}", java.util.Optional.of(DRAFT));
        }
    }

    @Test
    void aDraftingToolIsGivenThePersonsWordsAndItsDraftGoesWithTheAnswerOnly() {
        // K-1480: the draft is the server's (ADR-277 #3, #6), checked against what the person said in this turn; none without an answer.
        Drafting drafting = new Drafting();
        List<CoachTools.Offered> both = List.of(offered.getFirst(), new CoachTools.Offered(new ModelRequest.Tool("draft_meal", "A meal.", NO_ARGUMENTS), drafting));
        ToolLoop loop = loop(4, Duration.ofSeconds(30));
        fake.callTools(new ToolCall("c1", "draft_meal", "{}"));
        fake.answer("{\"reply\":\"r\"}");

        ToolLoop.Outcome outcome = loop.run(ME, List.of(Turn.user("earlier"), Turn.assistant("ok"), Turn.user("öğlen iki dilim pide yedim")), both,
                (turns, tools) -> fake.complete(new ModelRequest(Purpose.EXPLAIN, "m", 100, "s", turns, null, null, tools)));

        assertThat(outcome.drafts()).containsExactly(Drafting.DRAFT);
        assertThat(drafting.said).containsExactly("öğlen iki dilim pide yedim");
        assertThat(outcome.results()).containsExactly("{\"draft\":\"ready\"}");

        fake.forget();
        for (int step = 1; step <= 5; step++) {
            fake.callTools(new ToolCall("c" + step, "draft_meal", "{}"));
        }
        assertThat(loop.run(ME, List.of(Turn.user("pide")), both,
                (turns, tools) -> fake.complete(new ModelRequest(Purpose.EXPLAIN, "m", 100, "s", turns, null, null, tools))).drafts())
                .as("past the step limit, no answer and no draft").isEmpty();
    }

    // K-1484 (ADR-277 Ek 5): an answer on a topic a tool must be called for, without that call, is not taken: the step is asked again with
    // the tool forced (tool_choice), then once more with no tool, for the words. Not the model's whim: its own topic routes the turn.
    private final Drafting routed = new Drafting();
    private final List<CoachTools.Offered> routedTools = List.of(offered.getFirst(),
            new CoachTools.Offered(new ModelRequest.Tool("draft_meal", "A meal.", NO_ARGUMENTS), routed, java.util.Optional.of(Topic.LOG)));
    private static final String LOGGED = "{\"reply\":\"Meal logged.\",\"topic\":\"LOG\",\"numbersUsed\":[]}";
    private static final String READY = "{\"reply\":\"Your lunch is ready to save below.\",\"topic\":\"LOG\",\"numbersUsed\":[]}";

    private ToolLoop.Outcome routedRun(ToolLoop loop, String said) {
        return loop.run(ME, List.of(Turn.user(said)), routedTools,
                (turns, tools, choice) -> fake.complete(new ModelRequest(Purpose.EXPLAIN, "m", 100, "s", turns, null, null, tools, choice)),
                reply -> ReplyValidator.topicOf(reply.text()));
    }

    @Test
    void aLogAnswerThatSkippedTheDraftToolIsAskedAgainWithTheToolForcedAndItsDraftEndsTheTurn() {
        fake.answer(LOGGED);
        fake.callTools(new ToolCall("c1", "draft_meal", "{}"));

        ToolLoop.Outcome outcome = routedRun(loop(4, Duration.ofSeconds(30)), "öğlen iki dilim pide yedim");

        assertThat(outcome.end()).isEqualTo(ToolLoop.End.ANSWERED);
        assertThat(outcome.answered()).as("the answer it was forced for: its words are not shown with a draft (Explanation)")
                .hasValueSatisfying(reply -> assertThat(reply.text()).isEqualTo(LOGGED));
        assertThat(outcome.drafts()).containsExactly(Drafting.DRAFT);
        assertThat(routed.said).containsExactly("öğlen iki dilim pide yedim");
        assertThat(fake.requests()).hasSize(2);
        assertThat(fake.requests().get(0).toolChoice()).isEqualTo(ModelRequest.ToolChoice.AUTO);
        assertThat(fake.requests().get(1).toolChoice()).isEqualTo(ModelRequest.ToolChoice.force("draft_meal"));
        assertThat(fake.requests().get(1).turns()).as("the skipped answer is not sent on").containsExactly(Turn.user("öğlen iki dilim pide yedim"));
    }

    @Test
    void aForcedCallThatDraftsNothingIsFollowedByTheWordsWithNoTool() {
        // Logging talk with no food in it (a workout): no card, so the model's words are asked for, and checked as ever.
        routed.noFood = true;
        fake.answer(LOGGED);
        fake.callTools(new ToolCall("c1", "draft_meal", "{}"));
        fake.answer(READY);

        ToolLoop.Outcome outcome = routedRun(loop(4, Duration.ofSeconds(30)), "bench 80x8, 3 sets");

        assertThat(outcome.answered()).hasValueSatisfying(reply -> assertThat(reply.text()).isEqualTo(READY));
        assertThat(outcome.drafts()).isEmpty();
        assertThat(fake.requests()).extracting(ModelRequest::toolChoice).containsExactly(ModelRequest.ToolChoice.AUTO,
                ModelRequest.ToolChoice.force("draft_meal"), ModelRequest.ToolChoice.NONE);
    }

    @Test
    void aLogAnswerAfterTheDraftToolRanOrOnAnotherTopicIsTakenAsItIs() {
        fake.callTools(new ToolCall("c1", "draft_meal", "{}"));
        fake.answer(READY);
        assertThat(routedRun(loop(4, Duration.ofSeconds(30)), "pide").end()).isEqualTo(ToolLoop.End.ANSWERED);
        assertThat(fake.requests()).as("called already: no second ask").hasSize(2);

        fake.forget();
        fake.answer("{\"reply\":\"The call stands.\",\"topic\":\"WHY\",\"numbersUsed\":[]}");
        assertThat(routedRun(loop(4, Duration.ofSeconds(30)), "why is pide in my week?").drafts()).isEmpty();
        assertThat(fake.requests()).as("not logging talk: one step").hasSize(1);
        assertThat(routed.said).hasSize(1);

        fake.forget();
        fake.answer("not json");
        assertThat(routedRun(loop(4, Duration.ofSeconds(30)), "pide").answered()).as("no topic read: taken as it is (the validator drops it)").isPresent();
        assertThat(fake.requests()).hasSize(1);
    }

    /** A second tool forced on logging talk (K-1481): a weigh-in. */
    private static final class Weighing implements CoachTool {
        static final CoachDraft DRAFT = new CoachDraft.WeighIn(new java.math.BigDecimal("82.4"), null);

        @Override
        public String name() {
            return "draft_weighin";
        }

        @Override
        public String run(AccountId account, String arguments) {
            throw new AssertionError("a draft is made with the person's words");
        }

        @Override
        public Ran run(AccountId account, String arguments, String said) {
            return new Ran("{\"draft\":\"ready\"}", java.util.Optional.of(DRAFT));
        }
    }

    private final List<CoachTools.Offered> twoForced = List.of(offered.getFirst(),
            new CoachTools.Offered(new ModelRequest.Tool("draft_meal", "A meal.", NO_ARGUMENTS), routed, java.util.Optional.of(Topic.LOG)),
            new CoachTools.Offered(new ModelRequest.Tool("draft_weighin", "A weigh-in.", NO_ARGUMENTS), new Weighing(), java.util.Optional.of(Topic.LOG)));

    private ToolLoop.Outcome twoForcedRun(String said) {
        return loop(4, Duration.ofSeconds(30)).run(ME, List.of(Turn.user(said)), twoForced,
                (turns, tools, choice) -> fake.complete(new ModelRequest(Purpose.EXPLAIN, "m", 100, "s", turns, null, null, tools, choice)),
                reply -> ReplyValidator.topicOf(reply.text()));
    }

    @Test
    void severalToolsForcedOnTheTopicAreOfferedAloneAndOneOfThemIsRequired() {
        // K-1481: logging talk has four draft tools; the step that must call one is offered those alone ("required") and the model picks.
        fake.answer(LOGGED);
        fake.callTools(new ToolCall("c1", "draft_weighin", "{}"));

        ToolLoop.Outcome outcome = twoForcedRun("bu sabah 82.4 tarttım");

        assertThat(outcome.drafts()).containsExactly(Weighing.DRAFT);
        assertThat(fake.requests()).hasSize(2);
        assertThat(fake.requests().get(0).tools()).extracting(ModelRequest.Tool::name).containsExactly("get_week_call", "draft_meal", "draft_weighin");
        assertThat(fake.requests().get(1).toolChoice()).isEqualTo(ModelRequest.ToolChoice.REQUIRED);
        assertThat(fake.requests().get(1).tools()).extracting(ModelRequest.Tool::name).containsExactly("draft_meal", "draft_weighin");
    }

    @Test
    void aRequiredCallThatDraftsNothingIsFollowedByTheWordsWithEveryToolAndNone() {
        routed.noFood = true;
        fake.answer(LOGGED);
        fake.callTools(new ToolCall("c1", "draft_meal", "{}"));
        fake.answer(READY);

        assertThat(twoForcedRun("delete my last weigh-in").drafts()).isEmpty();
        assertThat(fake.requests()).extracting(ModelRequest::toolChoice).containsExactly(ModelRequest.ToolChoice.AUTO, ModelRequest.ToolChoice.REQUIRED,
                ModelRequest.ToolChoice.NONE);
        assertThat(fake.requests().get(2).tools()).hasSize(3);
    }

    @Test
    void theSameDraftTwiceInATurnIsOneCardAnotherIsItsOwn() {
        // K-1481 live: the model called draft_sets twice with the same sets; each run makes a draft with its own id.
        CoachTool weighing = new CoachTool() {
            @Override
            public String name() {
                return "draft_weighin";
            }

            @Override
            public String run(AccountId account, String arguments) {
                throw new AssertionError("a draft is made with the person's words");
            }

            @Override
            public Ran run(AccountId account, String arguments, String said) {
                return new Ran("{\"draft\":\"ready\"}", java.util.Optional.of(new CoachDraft.WeighIn(new java.math.BigDecimal(arguments), null)));
            }
        };
        List<CoachTools.Offered> tools = List.of(new CoachTools.Offered(new ModelRequest.Tool("draft_weighin", "A weigh-in.", NO_ARGUMENTS), weighing,
                java.util.Optional.of(Topic.LOG)));
        fake.callTools(new ToolCall("c1", "draft_weighin", "82.4"));
        fake.callTools(new ToolCall("c2", "draft_weighin", "82.4"), new ToolCall("c3", "draft_weighin", "83"));
        fake.answer(READY);

        ToolLoop.Outcome outcome = loop(4, Duration.ofSeconds(30)).run(ME, List.of(Turn.user("82.4 tarttım, sonra 83")), tools,
                (turns, offered, choice) -> fake.complete(new ModelRequest(Purpose.EXPLAIN, "m", 100, "s", turns, null, null, offered, choice)),
                reply -> ReplyValidator.topicOf(reply.text()));

        assertThat(outcome.drafts()).extracting(draft -> ((CoachDraft.WeighIn) draft).weight().toPlainString()).containsExactly("82.4", "83");
    }

    @Test
    void oneOfTheToolsForcedOnTheTopicCalledAlreadyForcesNoOther() {
        // The model drafted the meal itself: logging talk is answered, no weigh-in is forced on it.
        fake.callTools(new ToolCall("c1", "draft_meal", "{}"));
        fake.answer(LOGGED);

        assertThat(twoForcedRun("öğlen iki dilim pide yedim").drafts()).containsExactly(Drafting.DRAFT);
        assertThat(fake.requests()).hasSize(2);
        assertThat(fake.requests()).extracting(ModelRequest::toolChoice).containsOnly(ModelRequest.ToolChoice.AUTO);
    }

    @Test
    void aToolNotOfferedIsNeverForced() {
        // An introductory question or a consent that does not name the meal log: draft_meal is not offered, so nothing forces it (ADR-277 #2, #9).
        fake.answer(LOGGED);

        ToolLoop.Outcome outcome = loop(4, Duration.ofSeconds(30)).run(ME, List.of(Turn.user("pide")), offered,
                (turns, tools, choice) -> fake.complete(new ModelRequest(Purpose.EXPLAIN, "m", 100, "s", turns, null, null, tools, choice)),
                reply -> ReplyValidator.topicOf(reply.text()));

        assertThat(outcome.answered()).isPresent();
        assertThat(fake.requests()).singleElement().satisfies(request -> assertThat(request.toolChoice()).isEqualTo(ModelRequest.ToolChoice.AUTO));
    }

    @Test
    void theForcedStepsCountAgainstTheSameLimitAndAreForcedOnceATurn() {
        // ADR-277 #5 unchanged: at most max-tool-steps tool steps, one call more for the words. A forced step that would not leave room for
        // the words is not asked; a model that skips the tool again after it ran is not forced again.
        for (int step = 1; step <= 3; step++) {
            fake.callTools(call("c" + step, "get_week_call"));
        }
        fake.answer(LOGGED);
        assertThat(routedRun(loop(4, Duration.ofSeconds(30)), "pide").answered()).isPresent();
        assertThat(fake.requests()).as("three reads and the answer, no room to force").hasSize(4);

        fake.forget();
        routed.noFood = true;
        fake.answer(LOGGED);
        fake.callTools(new ToolCall("c1", "draft_meal", "{}"));
        fake.callTools(new ToolCall("c2", "draft_meal", "{}"));
        fake.answer(LOGGED);
        ToolLoop.Outcome again = routedRun(loop(4, Duration.ofSeconds(30)), "pide");
        assertThat(again.answered()).hasValueSatisfying(reply -> assertThat(reply.text()).isEqualTo(LOGGED));
        assertThat(fake.requests()).hasSizeLessThanOrEqualTo(5);
        assertThat(fake.requests().stream().filter(request -> request.toolChoice().equals(ModelRequest.ToolChoice.force("draft_meal")))).hasSize(1);
    }

    @Test
    void aToolCallRunsTheToolAndTheNextStepCarriesTheCallAndItsResult() {
        fake.callTools(new ToolCall("c1", "get_week_call", "{\"week\":0}"));
        fake.answer("{\"reply\":\"r\"}");

        ToolLoop.Outcome outcome = run(loop(4, Duration.ofSeconds(30)));

        assertThat(outcome.end()).isEqualTo(ToolLoop.End.ANSWERED);
        assertThat(echo.arguments).containsExactly("{\"week\":0}");
        assertThat(fake.requests()).hasSize(2);
        assertThat(fake.requests().get(1).turns()).containsExactly(Turn.user("why?"),
                Turn.calling(List.of(new ToolCall("c1", "get_week_call", "{\"week\":0}"))), Turn.toolResult("c1", "{\"read\":1}"));
        assertThat(fake.requests().get(1).tools()).extracting(ModelRequest.Tool::name).containsExactly("get_week_call");
    }

    @Test
    void theLastToolStepAllowedIsAnsweredAndOneMoreIsTheEnginesWords() {
        for (int step = 1; step <= 4; step++) {
            fake.callTools(call("c" + step, "get_week_call"));
        }
        fake.answer("{\"reply\":\"r\"}");
        assertThat(run(loop(4, Duration.ofSeconds(30))).end()).isEqualTo(ToolLoop.End.ANSWERED);
        assertThat(fake.requests()).hasSize(5);
        assertThat(echo.arguments).hasSize(4);

        fake.forget();
        echo.arguments.clear();
        for (int step = 1; step <= 5; step++) {
            fake.callTools(call("c" + step, "get_week_call"));
        }
        ToolLoop.Outcome past = run(loop(4, Duration.ofSeconds(30)));

        assertThat(past.end()).isEqualTo(ToolLoop.End.STEP_LIMIT);
        assertThat(past.answered()).isEmpty();
        assertThat(fake.requests()).as("four tool steps and the call that asked for a fifth").hasSize(5);
        assertThat(echo.arguments).as("the fifth tool never runs").hasSize(4);
    }

    @Test
    void pastTheTurnsTimeNoFurtherStepIsAsked() {
        fake.callTools(call("c1", "get_week_call"));
        fake.callTools(call("c2", "get_week_call"));
        fake.answer("{\"reply\":\"r\"}");

        // Each run of the tool takes a second; the turn has a second and a half.
        ToolLoop.Outcome outcome = run(loop(4, Duration.ofMillis(1500)));

        assertThat(outcome.end()).isEqualTo(ToolLoop.End.TIMEOUT);
        assertThat(outcome.answered()).isEmpty();
        assertThat(fake.requests()).hasSize(2);
        assertThat(echo.arguments).hasSize(2);
    }

    @ParameterizedTest
    @ValueSource(strings = {"apply_call", "dismiss_call", "set_targets", "set_direction", "answer_check_in", "delete_meal", "change_program",
            "subscribe", "withdraw_consent", "delete_account", "draft_reminder", "get_week_cal", ""})
    void aToolThatWasNotOfferedRunsNothingAndTheTurnHasNoAnswer(String name) {
        // ADR-277 #4: tier 2 (the call, targets, check-ins, program changes, deletions, subscription, consents, account) has no tool;
        // a name the model makes up is the same — nothing runs, and the coach says what the engine wrote.
        fake.callTools(new ToolCall("c1", name, "{}"));
        fake.answer("{\"reply\":\"r\"}");

        ToolLoop.Outcome outcome = run(loop(4, Duration.ofSeconds(30)));

        assertThat(outcome.end()).isEqualTo(ToolLoop.End.NOT_OFFERED);
        assertThat(outcome.answered()).isEmpty();
        assertThat(echo.arguments).isEmpty();
        assertThat(fake.requests()).hasSize(1);
    }

    @Test
    void oneCallOfAFewThatWasNotOfferedRunsNoneOfThem() {
        fake.callTools(call("c1", "get_week_call"), call("c2", "apply_call"));

        assertThat(run(loop(4, Duration.ofSeconds(30))).end()).isEqualTo(ToolLoop.End.NOT_OFFERED);
        assertThat(echo.arguments).isEmpty();
    }

    @Test
    void withNoToolOfferedTheModelIsAskedWithNoneAndAnyCallIsNotOffered() {
        fake.callTools(call("c1", "get_week_call"));

        ToolLoop.Outcome outcome = new ToolLoop(new ToolLoopProperties(4, Duration.ofSeconds(30)), clock).run(ME, List.of(Turn.user("why?")), List.of(),
                (turns, tools) -> fake.complete(new ModelRequest(Purpose.EXPLAIN, "m", 100, "s", turns, null, null, tools)));

        assertThat(outcome.end()).isEqualTo(ToolLoop.End.NOT_OFFERED);
        assertThat(fake.requests()).singleElement().satisfies(request -> assertThat(request.tools()).isEmpty());
    }

    @Test
    void aProviderThatFailsMidTurnFailsTheTurnAsItWould() {
        fake.callTools(call("c1", "get_week_call"));
        fake.thenFail(new ModelUnavailable("OpenAI answered 503"));

        assertThatThrownBy(() -> run(loop(4, Duration.ofSeconds(30)))).isInstanceOf(ModelUnavailable.class);
        assertThat(echo.arguments).hasSize(1);
    }

    @Test
    void theAnswerComesWithWhatTheToolsReadForTheNumbersCheck() {
        // ADR-277 #6: what a tool read is a fact the reply may say; the loop hands it on with the answer.
        fake.callTools(call("c1", "get_week_call"));
        fake.callTools(call("c2", "get_week_call"));
        fake.answer("{\"reply\":\"r\"}");

        assertThat(run(loop(4, Duration.ofSeconds(30))).results()).containsExactly("{\"read\":1}", "{\"read\":2}");
    }

    @Test
    void aToolThatFailsEndsTheTurnAsAFailureOfOursAndNothingOfItIsInTheFailure() {
        // K-1479 (ADR-277 Ek 1 (f)): a reader that fails ends the turn; the coach then says the engine's words and gives the use back
        // (Explanation, as for a provider that is down). The failure names no argument and nothing read (V3).
        CoachTool failing = new CoachTool() {
            @Override
            public String name() {
                return "get_week_call";
            }

            @Override
            public String run(AccountId account, String arguments) {
                throw new IllegalStateException("weight 82.4 for " + arguments);
            }
        };
        fake.callTools(new ToolCall("c1", "get_week_call", "{\"secret\":\"82.4 kg\"}"));
        fake.answer("{\"reply\":\"r\"}");

        assertThatThrownBy(() -> new ToolLoop(new ToolLoopProperties(4, Duration.ofSeconds(30)), clock).run(ME, List.of(Turn.user("why?")),
                List.of(new CoachTools.Offered(new ModelRequest.Tool("get_week_call", "The call.", NO_ARGUMENTS), failing)),
                (turns, tools) -> fake.complete(new ModelRequest(Purpose.EXPLAIN, "m", 100, "s", turns, null, null, tools))))
                .isInstanceOf(ToolFailed.class).hasMessageNotContaining("82.4").hasCauseInstanceOf(IllegalStateException.class);
        assertThat(fake.requests()).as("no step after the failure").hasSize(1);
    }

    @Test
    void aToolsResultIsNeverInATurnsText() {
        // V3: what a tool read is health data; a turn printed (a failure's message, a debugger's line) shows its role only.
        assertThat(Turn.toolResult("c1", "{\"kg\":82.4}").toString()).doesNotContain("82.4");
        assertThat(Turn.user("I weigh 82.4").toString()).doesNotContain("82.4");
        assertThat(Turn.calling(List.of(new ToolCall("c1", "get_exercise", "{\"exerciseId\":\"bench_press\"}"))).toString()).doesNotContain("bench_press");
    }

    @Test
    @SuppressWarnings("unchecked")
    void theLimitsAreTheConfigurations() throws Exception {
        // K2: four tool steps and the turn's time are keel.coach's, not the code's (ADR-277 #5).
        Map<String, Object> keel = (Map<String, Object>) new org.yaml.snakeyaml.Yaml()
                .<Map<String, Object>>load(java.nio.file.Files.readString(java.nio.file.Path.of("src/main/resources/application.yml"))).get("keel");
        assertThat((Map<String, Object>) keel.get("coach")).containsEntry("max-tool-steps", 4).containsKey("turn-timeout");
    }

    @Test
    void theLimitsAreSetAndPossible() {
        assertThatIllegalStateException().isThrownBy(() -> new ToolLoopProperties(null, Duration.ofSeconds(30))).withMessageContaining("max-tool-steps");
        assertThatIllegalStateException().isThrownBy(() -> new ToolLoopProperties(-1, Duration.ofSeconds(30)));
        assertThatIllegalStateException().isThrownBy(() -> new ToolLoopProperties(4, null)).withMessageContaining("turn-timeout");
        assertThatIllegalStateException().isThrownBy(() -> new ToolLoopProperties(4, Duration.ZERO));
    }
}
