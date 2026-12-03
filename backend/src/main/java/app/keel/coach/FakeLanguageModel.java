package app.keel.coach;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;

/**
 * The only provider until one is chosen (K-503, ADR-041): no network, no data out. It answers what it was told to, in
 * order — words, calls for tools or a failure, as a turn of several steps would go (ADR-277 #5) — and remembers what it was
 * asked — for tests and the evaluation sets (K-506). Told nothing, it answers an empty object, which no reply schema accepts:
 * the coach then says what the engine wrote (the deterministic mode).
 */
final class FakeLanguageModel implements LanguageModel {

    private static final int REMEMBERED = 100;

    /** What it was told, in order: a {@link ModelReply} or the {@link RuntimeException} that step fails with. */
    private final Deque<Object> answers = new ArrayDeque<>();
    private RuntimeException failure;
    private final List<ModelRequest> requests = new ArrayList<>();

    @Override
    public synchronized ModelReply complete(ModelRequest request) {
        // The last few only: a bean that lives as long as the server keeps no growing record of anyone's words.
        if (requests.size() == REMEMBERED) {
            requests.removeFirst();
        }
        requests.add(request);
        if (failure != null) {
            RuntimeException thrown = failure;
            failure = null;
            throw thrown;
        }
        Object next = answers.isEmpty() ? new ModelReply("{}", 0, 0) : answers.removeFirst();
        if (next instanceof RuntimeException failed) {
            throw failed;
        }
        return (ModelReply) next;
    }

    /** The next answer, after the ones already told. */
    synchronized void answer(String text) {
        answer(text, 0, 0);
    }

    /** The next answer, with the tokens it cost (what the spend counts). */
    synchronized void answer(String text, int inputTokens, int outputTokens) {
        answer(new ModelReply(text, inputTokens, outputTokens));
    }

    /** The next answer as it is: words or calls, and the tokens. */
    synchronized void answer(ModelReply reply) {
        answers.addLast(reply);
    }

    /** The next answer is a call for these tools, no words. */
    synchronized void callTools(ToolCall... calls) {
        answer(new ModelReply("", 0, 0, List.of(calls)));
    }

    /** The step after the ones already told fails with this, as a provider that goes down mid-turn would. */
    synchronized void thenFail(RuntimeException failed) {
        answers.addLast(failed);
    }

    synchronized List<ModelRequest> requests() {
        return List.copyOf(requests);
    }

    /** The next call fails with this, as a provider that is down would. */
    synchronized void fail(RuntimeException next) {
        failure = next;
    }

    /** Nothing told, nothing asked. */
    synchronized void forget() {
        answers.clear();
        requests.clear();
        failure = null;
    }
}
