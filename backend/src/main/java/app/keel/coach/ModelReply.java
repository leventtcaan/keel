package app.keel.coach;

import java.util.List;
import java.util.Objects;

/**
 * What the model answered — raw text, to be read against a schema before anything uses it (ADR-004), or its calls for tools
 * (ADR-277 #5) — and the tokens it cost: of the input, those the provider had cached ({@code cachedInputTokens}, K-1482: billed at the
 * cached input price; never more than the input).
 */
record ModelReply(String text, int inputTokens, int outputTokens, List<ToolCall> toolCalls, int cachedInputTokens) {

    ModelReply {
        Objects.requireNonNull(text, "text");
        if (inputTokens < 0 || outputTokens < 0 || cachedInputTokens < 0 || cachedInputTokens > inputTokens) {
            throw new IllegalArgumentException("tokens are counted from 0, the cached ones within the input");
        }
        toolCalls = toolCalls == null ? List.of() : List.copyOf(toolCalls);
    }

    ModelReply(String text, int inputTokens, int outputTokens, List<ToolCall> toolCalls) {
        this(text, inputTokens, outputTokens, toolCalls, 0);
    }

    ModelReply(String text, int inputTokens, int outputTokens) {
        this(text, inputTokens, outputTokens, List.of());
    }
}
