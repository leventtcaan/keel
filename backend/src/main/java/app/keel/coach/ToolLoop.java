package app.keel.coach;

import app.keel.shared.AccountId;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * One message of the coach's, with tools (ADR-277 #5): the model is asked with the tools offered; when it calls one, the tool runs
 * and the model is asked again with the call and what the tool read — a step each time, every step a call of its own (the step the
 * coach gives: CoachModel.ask, so gated and counted). The loop ends with the model's answer, or with none — the coach then says what
 * the engine wrote — past keel.coach.max-tool-steps, past keel.coach.turn-timeout (looked at before each further step), or when the
 * model names a tool it was not offered: then nothing of its calls runs (tier 2 has no tool at all). A provider that fails fails the
 * turn as it would without tools; so does a tool that fails (ToolFailed, K-1479). What the tools read is never logged (V3). A draft
 * tool is given what the person said in the turn (its last turn) and its draft goes with the answer, none without one (K-1480).
 */
@Component
@EnableConfigurationProperties(ToolLoopProperties.class)
class ToolLoop {

    enum End { ANSWERED, STEP_LIMIT, TIMEOUT, NOT_OFFERED }

    /**
     * How the turn ended, the model's answer when it gave one, what the tools read in it (facts the answer may say, ADR-277 #6) and the
     * drafts they prepared (#3; none without an answer).
     */
    record Outcome(End end, ModelReply reply, List<String> results, List<CoachDraft> drafts) {

        Outcome {
            results = List.copyOf(results);
            drafts = List.copyOf(drafts);
        }

        static Outcome none(End end) {
            return new Outcome(end, null, List.of(), List.of());
        }

        Optional<ModelReply> answered() {
            return end == End.ANSWERED ? Optional.of(reply) : Optional.empty();
        }
    }

    /** One step: the model asked with these turns and these tools. */
    @FunctionalInterface
    interface Step {
        ModelReply ask(List<Turn> turns, List<ModelRequest.Tool> tools);
    }

    private final ToolLoopProperties properties;
    private final Clock clock;

    ToolLoop(ToolLoopProperties properties, Clock clock) {
        this.properties = properties;
        this.clock = clock;
    }

    Outcome run(AccountId account, List<Turn> turns, List<CoachTools.Offered> offered, Step step) {
        Instant deadline = clock.instant().plus(properties.turnTimeout());
        Map<String, CoachTool> runnable = offered.stream().collect(Collectors.toMap(tool -> tool.definition().name(), CoachTools.Offered::tool));
        List<ModelRequest.Tool> definitions = offered.stream().map(CoachTools.Offered::definition).toList();
        List<Turn> sent = new ArrayList<>(turns);
        List<String> results = new ArrayList<>();
        List<CoachDraft> drafts = new ArrayList<>();
        // What the person said in this turn (its last turn, theirs): what a draft's numbers are checked against (ADR-277 #6).
        String said = !turns.isEmpty() && turns.getLast().role() == Turn.Role.USER ? turns.getLast().text() : "";
        for (int steps = 0; ; steps++) {
            ModelReply reply = step.ask(List.copyOf(sent), definitions);
            if (reply.toolCalls().isEmpty()) {
                return new Outcome(End.ANSWERED, reply, results, drafts);
            }
            if (steps == properties.maxToolSteps()) {
                return Outcome.none(End.STEP_LIMIT);
            }
            if (!reply.toolCalls().stream().allMatch(call -> runnable.containsKey(call.name()))) {
                return Outcome.none(End.NOT_OFFERED);
            }
            sent.add(Turn.calling(reply.toolCalls()));
            for (ToolCall call : reply.toolCalls()) {
                CoachTool.Ran ran = read(runnable.get(call.name()), account, call.arguments(), said);
                results.add(ran.result());
                ran.draft().ifPresent(drafts::add);
                sent.add(Turn.toolResult(call.id(), ran.result()));
            }
            if (!clock.instant().isBefore(deadline)) {
                return Outcome.none(End.TIMEOUT);
            }
        }
    }

    /** What the tool read; a tool that fails ends the turn as a failure of ours (ToolFailed), with nothing it was asked or read. */
    private static CoachTool.Ran read(CoachTool tool, AccountId account, String arguments, String said) {
        try {
            return tool.run(account, arguments, said);
        } catch (RuntimeException failed) {
            throw new ToolFailed(failed);
        }
    }
}
