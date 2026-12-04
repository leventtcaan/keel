package app.keel.coach;

import app.keel.shared.AccountId;
import app.keel.shared.ApiException;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Predicate;
import java.util.function.UnaryOperator;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * draft_memory (ADR-277 #3, #4; ADR-092 Ek 1; K-1481): something the person asked the coach to remember, as a draft they save with one
 * tap (POST /v1/coach/memory). The model gives the words; the server takes them only when they are a piece of the person's own message
 * of this turn, word for word (the model never words a memory), and only when CoachMemory would keep them — the same check as the
 * person's own "remember this": nothing that changes the call or concedes it, no forbidden, health or order-giving word. A full list is no
 * draft either. Nothing is written.
 */
@Component
class DraftMemoryTool implements CoachTool {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String NONE = JSON.writeValueAsString(Map.of("draft", "none"));
    private static final String FULL = JSON.writeValueAsString(Map.of("draft", "full"));
    private static final String READY = JSON.writeValueAsString(Map.of("draft", "ready"));
    private static final Pattern SPACES = Pattern.compile("\\s+");
    // A sentence's end the model may leave on or off: "I train fasted." of "remember I train fasted."
    private static final Pattern END = Pattern.compile("[\\s.!,;:]+$");

    private final UnaryOperator<String> kept;
    private final Predicate<AccountId> full;

    @Autowired
    DraftMemoryTool(CoachMemory memory) {
        this(memory::checked, account -> memory.list(account).size() >= memory.maxItems());
    }

    /** {@code kept}: the sentence as CoachMemory keeps it, or ApiException when it would not; {@code full}: no room for one more. */
    DraftMemoryTool(UnaryOperator<String> kept, Predicate<AccountId> full) {
        this(DraftWords.fromClasspath(), kept, full);
    }

    DraftMemoryTool(DraftWords words, UnaryOperator<String> kept, Predicate<AccountId> full) {
        this.words = words;
        this.kept = kept;
        this.full = full;
    }

    private final DraftWords words;

    @Override
    public String name() {
        return "draft_memory";
    }

    /** Without the person's words nothing is theirs: no draft. */
    @Override
    public String run(AccountId account, String arguments) {
        return NONE;
    }

    @Override
    public Ran run(AccountId account, String arguments, String said) {
        Optional<String> asked = CoachTool.exactly(arguments, Set.of("text")).map(json -> json.get("text")).filter(JsonNode::isString)
                .map(node -> END.matcher(node.asString().strip()).replaceAll(""));
        Optional<String> text = asked.filter(words -> !words.isEmpty()).filter(given -> plain(said).contains(plain(given)))
                // K-1481 live: "remember I'm vegetarian" came back whole; the words of asking are not the memory.
                .map(given -> END.matcher(words.withoutLead(given)).replaceAll(""))
                // K-1481 live: at minimal effort the model reworded ("I train in the evening" for "I prefer training in the evening"). A
                // message that asks to be remembered in its first words is the memory itself, after them, word for word.
                .or(() -> asked.map(given -> plain(said)).filter(message -> !words.withoutLead(message).equals(message))
                        .map(message -> END.matcher(words.withoutLead(message)).replaceAll("")));
        if (text.isEmpty()) {
            return new Ran(NONE, Optional.empty());
        }
        String sentence;
        try {
            sentence = kept.apply(text.get());
        } catch (ApiException refused) {
            return new Ran(NONE, Optional.empty());
        }
        if (full.test(account)) {
            return new Ran(FULL, Optional.empty());
        }
        return new Ran(READY, Optional.of(new CoachDraft.Memory(sentence)));
    }

    /** The words as written, every run of spaces one space: a line break is no change of the person's words. */
    private static String plain(String words) {
        return SPACES.matcher(Words.normalize(words)).replaceAll(" ").strip();
    }
}
