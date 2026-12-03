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
 * turn as it would without tools; so does a tool that fails (ToolFailed, K-1479). What the tools read is never logged (V3).
 */
@Component
@EnableConfigurationProperties(ToolLoopProperties.class)
class ToolLoop {

    enum End { ANSWERED, STEP_LIMIT, TIMEOUT, NOT_OFFERED }

    /** How the turn ended, the model's answer when it gave one, and what the tools read in it (facts the answer may say, ADR-277 #6). */
    record Outcome(End end, ModelReply reply, List<String> results) {

        Outcome {
            results = List.copyOf(results);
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
        for (int steps = 0; ; steps++) {
            ModelReply reply = step.ask(List.copyOf(sent), definitions);
            if (reply.toolCalls().isEmpty()) {
                return new Outcome(End.ANSWERED, reply, results);
            }
            if (steps == properties.maxToolSteps()) {
                return new Outcome(End.STEP_LIMIT, null, List.of());
            }
            if (!reply.toolCalls().stream().allMatch(call -> runnable.containsKey(call.name()))) {
                return new Outcome(End.NOT_OFFERED, null, List.of());
            }
            sent.add(Turn.calling(reply.toolCalls()));
            for (ToolCall call : reply.toolCalls()) {
                String result = read(runnable.get(call.name()), account, call.arguments());
                results.add(result);
                sent.add(Turn.toolResult(call.id(), result));
            }
            if (!clock.instant().isBefore(deadline)) {
                return new Outcome(End.TIMEOUT, null, List.of());
            }
        }
    }

    /** What the tool read; a tool that fails ends the turn as a failure of ours (ToolFailed), with nothing it was asked or read. */
    private static String read(CoachTool tool, AccountId account, String arguments) {
        try {
            return tool.run(account, arguments);
        } catch (RuntimeException failed) {
            throw new ToolFailed(failed);
        }
    }
}
