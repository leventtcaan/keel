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
 * field required. A definition that is not stops the start. Each tool also declares what it carries (K-1479, ADR-277 #9): the data
 * type, as the AI consent names it, and its kind — a read, or a draft the person saves — neither of which the model is told.
 */
final class ToolDefinitions {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final Pattern NAME = Pattern.compile("[a-z][a-z0-9_]{0,63}");

    /**
     * What a tool carries, as the AI consent names it, whether it drafts (a trial's turn offers reads only, ADR-277 #2) and the topic
     * whose answer must have called it ({@code forcedOn}, K-1484: a draft tool only; the loop forces it when the answer skipped it).
     */
    record Declared(String dataType, boolean drafts, java.util.Optional<Topic> forcedOn) {

        Declared(String dataType, boolean drafts) {
            this(dataType, drafts, java.util.Optional.empty());
        }
    }

    private ToolDefinitions() {
    }

    static Map<String, ModelRequest.Tool> fromClasspath() {
        return read(CoachInstructions.read("tools.json"));
    }

    static Map<String, Declared> declaredFromClasspath() {
        return declared(CoachInstructions.read("tools.json"));
    }

    static Map<String, Declared> declared(String json) {
        Map<String, Declared> declared = new LinkedHashMap<>();
        for (Map<String, Object> tool : entries(json)) {
            Object kind = tool.get("kind");
            if (!(tool.get("dataType") instanceof String type) || type.isBlank() || !("read".equals(kind) || "draft".equals(kind))) {
                throw new IllegalStateException("data/coach/tools.json: every tool declares the data it carries and its kind, read or draft ("
                        + tool.get("name") + ")");
            }
            Object forced = tool.get("forcedOn");
            java.util.Optional<Topic> forcedOn = java.util.Arrays.stream(Topic.values()).filter(topic -> topic.name().equals(forced)).findFirst();
            if (forced != null && (forcedOn.isEmpty() || !"draft".equals(kind))) {
                throw new IllegalStateException("data/coach/tools.json: a tool forced on a topic is a draft and the topic one of the list ("
                        + tool.get("name") + ")");
            }
            declared.put(String.valueOf(tool.get("name")), new Declared(type, "draft".equals(kind), forcedOn));
        }
        return Map.copyOf(declared);
    }

    @SuppressWarnings("unchecked")
    static Map<String, ModelRequest.Tool> read(String json) {
        Map<String, ModelRequest.Tool> read = new LinkedHashMap<>();
        for (Map<String, Object> tool : entries(json)) {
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

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> entries(String json) {
        Object tools;
        try {
            tools = JSON.readValue(json, Map.class).get("tools");
        } catch (JacksonException notJson) {
            throw new IllegalStateException("data/coach/tools.json is not JSON");
        }
        if (!(tools instanceof List<?> list)) {
            throw new IllegalStateException("data/coach/tools.json holds a list of tools");
        }
        return list.stream().map(entry -> entry instanceof Map<?, ?> map ? (Map<String, Object>) map : Map.<String, Object>of()).toList();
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
