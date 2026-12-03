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
            return new Ran("{\"draft\":\"ready\"}", java.util.Optional.of(DRAFT));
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
