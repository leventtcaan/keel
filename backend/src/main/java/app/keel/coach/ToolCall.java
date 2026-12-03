package app.keel.coach;

import java.util.Objects;

/**
 * The model asking for one of the tools it was offered (ADR-277 #5): the provider's id for the call, the tool's name and its
 * arguments as the JSON text the model wrote — for the tool to check, never trusted as they are.
 */
record ToolCall(String id, String name, String arguments) {

    ToolCall {
        Objects.requireNonNull(id, "id");
        Objects.requireNonNull(name, "name");
        Objects.requireNonNull(arguments, "arguments");
    }

    @Override
    public String toString() {
        return "ToolCall[" + name + "]"; // the arguments may hold the person's words: never in a log line (V3)
    }
}
