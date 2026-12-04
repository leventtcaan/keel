package app.keel.coach;

import app.keel.shared.AccountId;

/**
 * A tool the coach's model may call in a turn (ADR-277 #4): it reads, for the account, through a module's open reader, or
 * prepares a draft — it never writes (#3). Its name is its definition's in data/coach/tools.json, which says to the model what it
 * is for (K2); tier 2 (the call, targets, check-ins, program changes, deletions, subscription, consents, account) has none.
 */
interface CoachTool {

    /** What a call gave: the JSON text the model is given and, for a draft tool, the draft the person may save (ADR-277 #3, #8). */
    record Ran(String result, java.util.Optional<CoachDraft> draft) {
    }

    String name();

    /** What the tool read, as the JSON text the model is given; the arguments are the model's JSON text, for the tool to check. */
    String run(AccountId account, String arguments);

    /**
     * As {@link #run(AccountId, String)}, in a turn where the person said {@code said}: a draft tool checks its numbers against those
     * words (ADR-277 #6) and prepares a draft; a read prepares none.
     */
    default Ran run(AccountId account, String arguments, String said) {
        return new Ran(run(account, arguments), java.util.Optional.empty());
    }

    /** The arguments when they are a JSON object of exactly these fields (a draft's, strict: K-1481); none otherwise. */
    static java.util.Optional<tools.jackson.databind.JsonNode> exactly(String arguments, java.util.Set<String> fields) {
        try {
            tools.jackson.databind.JsonNode read = tools.jackson.databind.json.JsonMapper.builder().build().readTree(arguments);
            return read != null && read.isObject() && java.util.Set.copyOf(read.propertyNames()).equals(fields) ? java.util.Optional.of(read)
                    : java.util.Optional.empty();
        } catch (tools.jackson.core.JacksonException notJson) {
            return java.util.Optional.empty();
        }
    }

    /**
     * A whole number the model gave, within {@code min} and {@code max}; none otherwise — never wrapped or cut into a number it did not give
     * (K-1481 security review: a count past an int's range).
     */
    static java.util.Optional<Integer> whole(tools.jackson.databind.JsonNode node, int min, int max) {
        return node != null && node.isIntegralNumber() && node.canConvertToInt() && node.asInt() >= min && node.asInt() <= max
                ? java.util.Optional.of(node.asInt()) : java.util.Optional.empty();
    }

    /** A finite number the model gave, exactly as written; none for anything else (an overflowing 1e400 reads as infinity). */
    static java.util.Optional<java.math.BigDecimal> decimal(tools.jackson.databind.JsonNode node) {
        return node != null && node.isNumber() && (!node.isFloatingPointNumber() || node.isBigDecimal() || Double.isFinite(node.asDouble()))
                ? java.util.Optional.of(node.decimalValue()) : java.util.Optional.empty();
    }

    /** A text argument the model gave, stripped; none when the arguments are not JSON, lack it or it is blank. */
    static java.util.Optional<String> text(String arguments, String field) {
        try {
            return java.util.Optional.ofNullable(tools.jackson.databind.json.JsonMapper.builder().build().readTree(arguments).get(field))
                    .filter(tools.jackson.databind.JsonNode::isString).map(node -> node.asString().strip()).filter(value -> !value.isEmpty());
        } catch (tools.jackson.core.JacksonException notJson) {
            return java.util.Optional.empty();
        }
    }
}
