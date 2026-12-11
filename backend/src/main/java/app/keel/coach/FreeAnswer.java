package app.keel.coach;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The rule-based coach's answer, without a subscription (ADR-279; contract CoachFreeAnswer): what the message was about, the app's own
 * sentences with what fills them — every number one the engine or a reader holds (U1) — the call when the answer is why the call, and
 * now and then a card that says what the subscription adds.
 */
record FreeAnswer(FreeTopic topic, List<Line> lines, Offer offer, Explanation.Call call) {

    /** Contract CoachOffer.reason (ADR-279 #5). */
    enum Offer { UNKNOWN, LOG, WHAT_IF, THIRD_ANSWER, DAILY_LIMIT, HELD_CALL }

    FreeAnswer {
        lines = List.copyOf(lines);
    }

    FreeAnswer withOffer(Offer another) {
        return new FreeAnswer(topic, lines, another, call);
    }

    /**
     * One sentence of the app's (contract CoachLine): its key, numbers said as numbers, weights in kg the app says in the person's unit,
     * and the day {date} names.
     */
    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    record Line(String key, Map<String, BigDecimal> numbers, Map<String, BigDecimal> weights, LocalDate date) {

        Line {
            numbers = numbers == null ? Map.of() : java.util.Collections.unmodifiableMap(new LinkedHashMap<>(numbers));
            weights = weights == null ? Map.of() : java.util.Collections.unmodifiableMap(new LinkedHashMap<>(weights));
        }

        static Line of(String key) {
            return new Line(key, Map.of(), Map.of(), null);
        }

        static Line on(String key, LocalDate date) {
            return new Line(key, Map.of(), Map.of(), date);
        }

        /** Its numbers, name after value: {@code counted("done", 3, "planned", 4)}. */
        static Line counted(String key, Object... named) {
            return new Line(key, named(named), Map.of(), null);
        }

        static Line weighed(String key, Object... named) {
            return new Line(key, Map.of(), named(named), null);
        }

        private static Map<String, BigDecimal> named(Object... named) {
            Map<String, BigDecimal> values = new LinkedHashMap<>();
            for (int at = 0; at < named.length; at += 2) {
                values.put((String) named[at], new BigDecimal(named[at + 1].toString()));
            }
            return values;
        }
    }
}
