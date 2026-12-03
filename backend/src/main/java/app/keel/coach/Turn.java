package app.keel.coach;

import java.util.List;
import java.util.Objects;

/**
 * One turn of a conversation with the model: the user's words or the model's; the user's may carry a picture (K-514). In a
 * tool loop (ADR-277 #5) the model's turn may be its calls for tools instead of words, and a tool's turn is what one call read.
 */
record Turn(Role role, String text, Picture picture, List<ToolCall> toolCalls, String toolCallId) {

    enum Role { USER, ASSISTANT, TOOL }

    Turn {
        Objects.requireNonNull(role, "role");
        Objects.requireNonNull(text, "text");
        toolCalls = toolCalls == null ? List.of() : List.copyOf(toolCalls);
        if (picture != null && role != Role.USER) {
            throw new IllegalArgumentException("only the user's turn carries a picture");
        }
        if (!toolCalls.isEmpty() && role != Role.ASSISTANT) {
            throw new IllegalArgumentException("only the model's turn calls tools");
        }
        if ((toolCallId != null) != (role == Role.TOOL)) {
            throw new IllegalArgumentException("a tool's turn, and only it, answers a call");
        }
    }

    Turn(Role role, String text, Picture picture) {
        this(role, text, picture, List.of(), null);
    }

    static Turn user(String text) {
        return new Turn(Role.USER, text, null);
    }

    /** The user's turn with a picture (K-514): a meal photo the server cleaned. */
    static Turn userWithPicture(String text, Picture picture) {
        return new Turn(Role.USER, text, Objects.requireNonNull(picture, "picture"));
    }

    static Turn assistant(String text) {
        return new Turn(Role.ASSISTANT, text, null);
    }

    /** The model's turn that called tools: no words. */
    static Turn calling(List<ToolCall> calls) {
        return new Turn(Role.ASSISTANT, "", null, calls, null);
    }

    /** What a tool read for the call of this id, as the JSON text the model is given. */
    static Turn toolResult(String callId, String result) {
        return new Turn(Role.TOOL, result, null, List.of(), Objects.requireNonNull(callId, "callId"));
    }

    @Override
    public String toString() {
        return "Turn[" + role + "]"; // the person's words and what a tool read are health data: never in a log line (V3)
    }
}
