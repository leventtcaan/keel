package app.keel.coach;

import app.keel.shared.AccountId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * The tools the server has for the coach's model (ADR-277 #4): each one the server runs, with its definition from
 * data/coach/tools.json. A tool without a definition, or a name twice, stops the start; a definition without a tool offers nothing.
 */
@Component
class CoachTools {

    /** A tool as offered in a turn: what the model is told, and what runs when it calls it. */
    record Offered(ModelRequest.Tool definition, CoachTool tool) {
    }

    private final List<Offered> tools;

    /** The server's tools, none or many (K-1478 has none; the read tools come in K-1479). */
    @Autowired
    CoachTools(ObjectProvider<CoachTool> tools) {
        this(tools.orderedStream().toList(), ToolDefinitions.fromClasspath());
    }

    CoachTools(List<CoachTool> tools, Map<String, ModelRequest.Tool> definitions) {
        Map<String, Offered> named = new LinkedHashMap<>();
        for (CoachTool tool : tools) {
            ModelRequest.Tool definition = definitions.get(tool.name());
            if (definition == null || named.putIfAbsent(tool.name(), new Offered(definition, tool)) != null) {
                throw new IllegalStateException("the coach's tool " + tool.name() + " has one definition in data/coach/tools.json and one name of its own");
            }
        }
        this.tools = List.copyOf(named.values());
    }

    /** The tools the model may call in this account's turn (K-1479 narrows them to what the account's consents name, ADR-277 #9). */
    List<Offered> offered(AccountId account) {
        return tools;
    }
}
