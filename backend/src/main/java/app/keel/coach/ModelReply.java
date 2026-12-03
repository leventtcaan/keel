package app.keel.coach;

import java.util.List;
import java.util.Objects;

/**
 * What the model answered — raw text, to be read against a schema before anything uses it (ADR-004), or its calls for tools
 * (ADR-277 #5) — and the tokens it cost.
 */
record ModelReply(String text, int inputTokens, int outputTokens, List<ToolCall> toolCalls) {

    ModelReply {
        Objects.requireNonNull(text, "text");
        if (inputTokens < 0 || outputTokens < 0) {
            throw new IllegalArgumentException("tokens are counted from 0");
        }
        toolCalls = toolCalls == null ? List.of() : List.copyOf(toolCalls);
    }

    ModelReply(String text, int inputTokens, int outputTokens) {
        this(text, inputTokens, outputTokens, List.of());
    }
}
