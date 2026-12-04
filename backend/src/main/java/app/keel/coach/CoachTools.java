package app.keel.coach;

import app.keel.consent.ConsentGate;
import app.keel.consent.ConsentKind;
import app.keel.shared.AccountId;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * The tools the server has for the coach's model (ADR-277 #4): each one the server runs, with its definition and what it declares
 * from data/coach/tools.json. A tool without either, or a name twice, stops the start; a definition without a tool offers nothing.
 * A turn is offered a tool only with the HEALTH_DATA consent and an AI consent that names the data the tool carries (#9, V2): one it
 * does not name is never told of. An introductory question is offered the reads only (#2).
 */
@Component
class CoachTools {

    /**
     * A tool as offered in a turn: what the model is told, what runs when it calls it, and the topic whose answer must have called it
     * (K-1484; tools.json "forcedOn").
     */
    record Offered(ModelRequest.Tool definition, CoachTool tool, java.util.Optional<Topic> forcedOn) {

        Offered(ModelRequest.Tool definition, CoachTool tool) {
            this(definition, tool, java.util.Optional.empty());
        }
    }

    /** The account's consents, as a turn's tools are offered by them. */
    interface Consents {

        boolean health(AccountId account);

        /** Whether the AI consent names this data, to the provider the coach sends to. */
        boolean carries(AccountId account, String dataType);
    }

    private record Held(Offered offered, ToolDefinitions.Declared declared) {
    }

    private final List<Held> tools;
    private final Consents consents;

    @Autowired
    CoachTools(ObjectProvider<CoachTool> tools, CoachModel model, ConsentGate consent) {
        this(tools.orderedStream().toList(), ToolDefinitions.fromClasspath(), ToolDefinitions.declaredFromClasspath(), new Consents() {
            @Override
            public boolean health(AccountId account) {
                return consent.granted(account, ConsentKind.HEALTH_DATA);
            }

            @Override
            public boolean carries(AccountId account, String dataType) {
                return model.mayCarry(account, dataType);
            }
        });
    }

    CoachTools(List<CoachTool> tools, Map<String, ModelRequest.Tool> definitions, Map<String, ToolDefinitions.Declared> declared, Consents consents) {
        Map<String, Held> named = new LinkedHashMap<>();
        for (CoachTool tool : tools) {
            ModelRequest.Tool definition = definitions.get(tool.name());
            if (definition == null || !declared.containsKey(tool.name())
                    || named.putIfAbsent(tool.name(), new Held(new Offered(definition, tool, declared.get(tool.name()).forcedOn()), declared.get(tool.name()))) != null) {
                throw new IllegalStateException("the coach's tool " + tool.name() + " has one definition in data/coach/tools.json and one name of its own");
            }
        }
        this.tools = List.copyOf(named.values());
        this.consents = consents;
    }

    /** The tools the model may call in this account's turn: what its consents cover, and on an introductory question the reads only. */
    List<Offered> offered(AccountId account, boolean onTrial) {
        if (tools.isEmpty() || !consents.health(account)) {
            return List.of();
        }
        Map<String, Boolean> carried = new HashMap<>();
        return tools.stream().filter(tool -> !(onTrial && tool.declared().drafts()))
                .filter(tool -> carried.computeIfAbsent(tool.declared().dataType(), type -> consents.carries(account, type))).map(Held::offered).toList();
    }
}
