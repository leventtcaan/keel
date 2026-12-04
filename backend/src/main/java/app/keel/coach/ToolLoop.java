package app.keel.coach;

import app.keel.shared.AccountId;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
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

    /** One step that may have to call a tool, or none (K-1484): the model asked with these turns, these tools and this choice. */
    @FunctionalInterface
    interface ChoosingStep {
        ModelReply ask(List<Turn> turns, List<ModelRequest.Tool> tools, ModelRequest.ToolChoice choice);
    }

    private final ToolLoopProperties properties;
    private final Clock clock;

    ToolLoop(ToolLoopProperties properties, Clock clock) {
        this.properties = properties;
        this.clock = clock;
    }

    /** The turn with the model choosing its tools at every step: nothing is forced. */
    Outcome run(AccountId account, List<Turn> turns, List<CoachTools.Offered> offered, Step step) {
        return run(account, turns, offered, (sent, tools, choice) -> step.ask(sent, tools), reply -> Optional.empty());
    }

    /**
     * The turn, routed by the answer's own topic (K-1484, ADR-277 Ek 5): an answer on a topic an offered tool is forced on
     * ({@code forcedOn}), when that tool was not called in the turn, is not taken — the step is asked again without it, the tool forced.
     * A forced call that drafted ends the turn with the answer it was forced for (its words are not shown with a draft: the app says its
     * own, Explanation); one that drafted nothing is followed by one more step with no tool, for the words. Once a turn, and only while
     * the forced call and the words still fit within max-tool-steps (the same limit, the same calls at most); otherwise the answer is
     * taken as it is.
     */
    Outcome run(AccountId account, List<Turn> turns, List<CoachTools.Offered> offered, ChoosingStep step, Function<ModelReply, Optional<Topic>> topicOf) {
        Instant deadline = clock.instant().plus(properties.turnTimeout());
        Map<String, CoachTool> runnable = offered.stream().collect(Collectors.toMap(tool -> tool.definition().name(), CoachTools.Offered::tool));
        List<ModelRequest.Tool> definitions = offered.stream().map(CoachTools.Offered::definition).toList();
        List<Turn> sent = new ArrayList<>(turns);
        List<String> results = new ArrayList<>();
        List<CoachDraft> drafts = new ArrayList<>();
        // What the person said in this turn (its last turn, theirs): what a draft's numbers are checked against (ADR-277 #6).
        String said = !turns.isEmpty() && turns.getLast().role() == Turn.Role.USER ? turns.getLast().text() : "";
        Set<String> called = new HashSet<>();
        ModelRequest.ToolChoice choice = ModelRequest.ToolChoice.AUTO;
        boolean forced = false;
        ModelReply forcedFor = null;
        List<ModelRequest.Tool> stepTools = definitions;
        for (int steps = 0; ; steps++) {
            ModelReply reply = step.ask(List.copyOf(sent), stepTools, choice);
            if (reply.toolCalls().isEmpty()) {
                // The tools forced on the answer's topic, when none of them was called in the turn (K-1481: logging talk has four).
                List<String> skipped = forced || steps + 1 >= properties.maxToolSteps() || !clock.instant().isBefore(deadline) ? List.of()
                        : topicOf.apply(reply).map(topic -> offered.stream().filter(tool -> tool.forcedOn().equals(Optional.of(topic)))
                                .map(tool -> tool.definition().name()).toList()).filter(names -> names.stream().noneMatch(called::contains)).orElse(List.of());
                if (skipped.isEmpty()) {
                    return new Outcome(End.ANSWERED, reply, results, drafts);
                }
                // Not taken: asked again from where it stood, the skipped tool forced (the answer is not sent on). Several (K-1481): that step
                // is offered those alone and must call one or more of them ("required"); the model picks which fits.
                forced = true;
                forcedFor = reply;
                choice = skipped.size() == 1 ? ModelRequest.ToolChoice.force(skipped.getFirst()) : ModelRequest.ToolChoice.REQUIRED;
                stepTools = skipped.size() == 1 ? definitions : definitions.stream().filter(tool -> skipped.contains(tool.name())).toList();
                continue;
            }
            boolean forcedStep = choice.tool() != null || choice.equals(ModelRequest.ToolChoice.REQUIRED);
            stepTools = definitions;
            int drafted = drafts.size();
            if (steps == properties.maxToolSteps()) {
                return Outcome.none(End.STEP_LIMIT);
            }
            if (!reply.toolCalls().stream().allMatch(call -> runnable.containsKey(call.name()))) {
                return Outcome.none(End.NOT_OFFERED);
            }
            // After the forced call, the words: no tool more (K-1484).
            choice = forcedStep ? ModelRequest.ToolChoice.NONE : choice;
            sent.add(Turn.calling(reply.toolCalls()));
            boolean draftedNow = false;
            for (ToolCall call : reply.toolCalls()) {
                called.add(call.name());
                CoachTool.Ran ran = read(runnable.get(call.name()), account, call.arguments(), said);
                results.add(ran.result());
                draftedNow |= ran.draft().isPresent();
                // The same draft twice in a turn is one card (K-1481 live: the model called draft_sets twice with the same sets).
                ran.draft().filter(draft -> drafts.stream().noneMatch(kept -> same(kept, draft))).ifPresent(drafts::add);
                sent.add(Turn.toolResult(call.id(), ran.result()));
            }
            if (forcedStep && (drafts.size() > drafted || draftedNow)) {
                return new Outcome(End.ANSWERED, forcedFor, results, drafts);
            }
            if (!clock.instant().isBefore(deadline)) {
                return Outcome.none(End.TIMEOUT);
            }
        }
    }

    /** Two drafts that would save the same: every field the same but the id, which only tells the cards of one answer apart. */
    private static boolean same(CoachDraft one, CoachDraft other) {
        tools.jackson.databind.node.ObjectNode a = JSON.valueToTree(one);
        tools.jackson.databind.node.ObjectNode b = JSON.valueToTree(other);
        a.remove("id");
        b.remove("id");
        return a.equals(b);
    }

    private static final tools.jackson.databind.json.JsonMapper JSON = tools.jackson.databind.json.JsonMapper.builder().build();

    /** What the tool read; a tool that fails ends the turn as a failure of ours (ToolFailed), with nothing it was asked or read. */
    private static CoachTool.Ran read(CoachTool tool, AccountId account, String arguments, String said) {
        try {
            return tool.run(account, arguments, said);
        } catch (RuntimeException failed) {
            throw new ToolFailed(failed);
        }
    }
}
