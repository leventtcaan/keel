package app.keel.coach;

import app.keel.privacy.AiChannel;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * One call to a language model: what it is for (a label for the counts, never sent), the model and the output limit
 * from keel.coach (K2), the instructions and the turns; the schema its answer must follow (none: any JSON object) and the
 * channel a provider's adapter posts through — the privacy module's, bound to the account and the data (none for the fake); the
 * tools the model may call this step (ADR-277 #5; none: it can only answer) and whether one must be called (K-1484).
 */
record ModelRequest(Purpose purpose, String model, int maxOutputTokens, String system, List<Turn> turns, Schema schema, AiChannel channel,
        List<Tool> tools, ToolChoice toolChoice) {

    /**
     * Whether the step must call a tool (K-1484, ADR-277 Ek 5): the model chooses (AUTO), it must call this one ({@link #force}), or it
     * may call none (NONE) — OpenAI's tool_choice: left out ("auto" with tools), {"type":"function","function":{"name":...}}, "none".
     */
    record ToolChoice(String mode, String tool) {

        static final ToolChoice AUTO = new ToolChoice("auto", null);
        static final ToolChoice NONE = new ToolChoice("none", null);
        /** One or more of the step's tools must be called (K-1481: "required" in the Chat Completions reference, 4 Dec 2026). */
        static final ToolChoice REQUIRED = new ToolChoice("required", null);

        static ToolChoice force(String tool) {
            return new ToolChoice("function", Objects.requireNonNull(tool, "tool"));
        }
    }

    /** A tool the model may call: its name, what it is for, and the JSON schema of its arguments (strict, data/coach/tools.json). */
    record Tool(String name, String description, Map<String, Object> parameters) {

        Tool {
            Objects.requireNonNull(name, "name");
            Objects.requireNonNull(description, "description");
            parameters = Map.copyOf(parameters);
        }
    }

    /** A JSON schema the reply must follow (strict: nothing the schema does not name). */
    record Schema(String name, Map<String, Object> definition) {

        Schema {
            Objects.requireNonNull(name, "name");
            definition = Map.copyOf(definition);
        }
    }

    ModelRequest {
        Objects.requireNonNull(purpose, "purpose");
        Objects.requireNonNull(model, "model");
        Objects.requireNonNull(system, "system");
        turns = List.copyOf(turns);
        tools = tools == null ? List.of() : List.copyOf(tools);
        toolChoice = toolChoice == null ? ToolChoice.AUTO : toolChoice;
        String forced = toolChoice.tool();
        if (forced != null && tools.stream().noneMatch(tool -> tool.name().equals(forced))) {
            throw new IllegalArgumentException("a tool is forced only when it is offered");
        }
    }

    /** A step where the model chooses whether to call a tool. */
    ModelRequest(Purpose purpose, String model, int maxOutputTokens, String system, List<Turn> turns, Schema schema, AiChannel channel,
            List<Tool> tools) {
        this(purpose, model, maxOutputTokens, system, turns, schema, channel, tools, ToolChoice.AUTO);
    }

    /** A call with no tools. */
    ModelRequest(Purpose purpose, String model, int maxOutputTokens, String system, List<Turn> turns, Schema schema, AiChannel channel) {
        this(purpose, model, maxOutputTokens, system, turns, schema, channel, List.of());
    }

    /** A call with no schema and no channel: what the fake and the tests ask. */
    ModelRequest(Purpose purpose, String model, int maxOutputTokens, String system, List<Turn> turns) {
        this(purpose, model, maxOutputTokens, system, turns, null, null);
    }

    @Override
    public String toString() {
        return "ModelRequest[" + purpose + ", " + model + "]"; // what was asked is health data: never in a log line (V3)
    }
}
