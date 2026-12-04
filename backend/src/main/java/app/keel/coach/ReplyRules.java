package app.keel.coach;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * What a reply of the conversational coach may never say, beyond the app's forbidden phrases (ADR-092 #2): data/coach/reply-rules.json
 * — a change of the call or a concession (U1, U2), medical words in Turkish (U6), blame and make-up (U7), the coach naming itself
 * or its provider (U10), links and markup. Words as data (K2), each rule with its examples and near-misses.
 */
final class ReplyRules {

    private final PatternList rules;

    private ReplyRules(PatternList rules) {
        this.rules = rules;
    }

    static ReplyRules fromClasspath() {
        return read(false);
    }

    /**
     * The rules a memory item is held to (CoachMemory): every rule but the ones about the coach's own reply only ({@code "memory": false}:
     * a claim that it saved something, its schema's words — K-1484); "I've added running to my week" is the person's, not a claim.
     */
    static ReplyRules forMemory() {
        return read(true);
    }

    @SuppressWarnings("unchecked")
    private static ReplyRules read(boolean memory) {
        Map<String, Object> file = PatternList.json("data/coach/reply-rules.json");
        List<PatternList.Entry> entries = new ArrayList<>(((List<Map<String, Object>>) file.get("rules")).stream()
                .filter(rule -> !memory || !Boolean.FALSE.equals(rule.get("memory")))
                .map(rule -> PatternList.entry(rule, (String) rule.get("id"), Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE | Pattern.UNICODE_CHARACTER_CLASS)).toList());
        return new ReplyRules(new PatternList(entries));
    }

    /** The ids of the rules the text breaks. */
    List<String> found(String text) {
        return rules.found(text);
    }

    List<String> selfCheck() {
        return rules.selfCheck();
    }

    int size() {
        return rules.size();
    }
}
