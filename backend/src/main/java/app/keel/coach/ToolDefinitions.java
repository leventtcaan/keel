package app.keel.coach;

import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/**
 * The coach's tools as the model is told of them (data/coach/tools.json, K2; ADR-277 #4): a name, what it is for, and the JSON
 * schema of its arguments in the shape strict function calling takes — every object closed (additionalProperties false) and every
 * field required. A definition that is not stops the start.
 */
final class ToolDefinitions {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final Pattern NAME = Pattern.compile("[a-z][a-z0-9_]{0,63}");

    private ToolDefinitions() {
    }

    static Map<String, ModelRequest.Tool> fromClasspath() {
        return read(CoachInstructions.read("tools.json"));
    }

    @SuppressWarnings("unchecked")
    static Map<String, ModelRequest.Tool> read(String json) {
        Object tools;
        try {
            tools = JSON.readValue(json, Map.class).get("tools");
        } catch (JacksonException notJson) {
            throw new IllegalStateException("data/coach/tools.json is not JSON");
        }
        if (!(tools instanceof List<?> list)) {
            throw new IllegalStateException("data/coach/tools.json holds a list of tools");
        }
        Map<String, ModelRequest.Tool> read = new LinkedHashMap<>();
        for (Object entry : list) {
            Map<String, Object> tool = entry instanceof Map<?, ?> map ? (Map<String, Object>) map : Map.of();
            String name = tool.get("name") instanceof String text && NAME.matcher(text).matches() ? text : null;
            if (name == null || !(tool.get("description") instanceof String description) || description.isBlank()
                    || !(tool.get("parameters") instanceof Map<?, ?> parameters) || !strict(parameters) || read.containsKey(name)) {
                throw new IllegalStateException("data/coach/tools.json: every tool has a name of its own, a description and strict parameters ("
                        + tool.get("name") + ")");
            }
            read.put(name, new ModelRequest.Tool(name, description, (Map<String, Object>) parameters));
        }
        return Map.copyOf(read);
    }

    /** An object closed and all its fields required, and so every object within it. */
    private static boolean strict(Object schema) {
        if (!(schema instanceof Map<?, ?> node)) {
            return true;
        }
        if ("object".equals(node.get("type"))) {
            if (!Boolean.FALSE.equals(node.get("additionalProperties")) || !(node.get("properties") instanceof Map<?, ?> properties)
                    || !(node.get("required") instanceof List<?> required) || !Set.copyOf(required).equals(new HashSet<>(properties.keySet()))) {
                return false;
            }
        }
        return node.values().stream().allMatch(value -> value instanceof List<?> items ? items.stream().allMatch(ToolDefinitions::strict) : strict(value));
    }
}
