package app.keel.coach;

import app.keel.shared.AccountId;

/**
 * A tool the coach's model may call in a turn (ADR-277 #4): it reads, for the account, through a module's open reader, or
 * prepares a draft — it never writes (#3). Its name is its definition's in data/coach/tools.json, which says to the model what it
 * is for (K2); tier 2 (the call, targets, check-ins, program changes, deletions, subscription, consents, account) has none.
 */
interface CoachTool {

    String name();

    /** What the tool read, as the JSON text the model is given; the arguments are the model's JSON text, for the tool to check. */
    String run(AccountId account, String arguments);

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
