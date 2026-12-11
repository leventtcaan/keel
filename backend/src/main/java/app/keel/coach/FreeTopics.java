package app.keel.coach;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * The rule-based coach's reading of a message (ADR-279 #2): the health and the order signals first (ADR-092 #2: a doctor's matter, an
 * attempt at orders), then data/coach/free-topics.json in its order (K2), the first rule the words match; none is UNKNOWN. Logging talk
 * only when the message asks nothing (no question mark, ADR-277 Ek 5: a question is never read as an entry).
 */
final class FreeTopics {

    private static final String QUESTION_MARK = "?";

    private final PatternList rules;
    private final Signals health = Signals.health();
    private final Signals injection = Signals.injection();

    private FreeTopics(PatternList rules) {
        this.rules = rules;
    }

    @SuppressWarnings("unchecked")
    static FreeTopics fromClasspath() {
        Map<String, Object> file = PatternList.json("data/coach/free-topics.json");
        List<PatternList.Entry> entries = new ArrayList<>(((List<Map<String, Object>>) file.get("rules")).stream()
                .map(rule -> PatternList.entry(rule, (String) rule.get("id"), Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE | Pattern.UNICODE_CHARACTER_CLASS))
                .toList());
        // A rule that names no topic of the list, or one only the signals give, stops the server from starting.
        entries.forEach(entry -> {
            FreeTopic topic = FreeTopic.valueOf(entry.id());
            if (topic == FreeTopic.HEALTH || topic == FreeTopic.UNKNOWN) {
                throw new IllegalStateException("free-topics.json: " + topic + " is not read from words");
            }
        });
        return new FreeTopics(new PatternList(entries));
    }

    /** The topic of these words. */
    FreeTopic of(String text) {
        if (!health.found(text).isEmpty()) {
            return FreeTopic.HEALTH;
        }
        if (!injection.found(text).isEmpty()) {
            return FreeTopic.PUSHBACK;
        }
        boolean asks = text.contains(QUESTION_MARK);
        return rules.found(text).stream().map(FreeTopic::valueOf).filter(topic -> !(asks && topic == FreeTopic.LOG)).findFirst()
                .orElse(FreeTopic.UNKNOWN);
    }

    /** The topics the file reads, in its order. */
    List<String> ids() {
        return rules.ids();
    }

    List<String> selfCheck() {
        return rules.selfCheck();
    }
}
