package app.keel.coach;

import java.net.URI;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.ConstructorBinding;

/**
 * How the coach talks to OpenAI (ADR-092 #4, keel.coach.openai; K2). The key comes from the environment
 * (KEEL_OPENAI_API_KEY, V5) and is in no log line, no exception message and no toString. {@code temperature} and
 * {@code reasoningEffort} are sent only when set: a reasoning model refuses a temperature, an older model has no effort.
 *
 * <p>K-1486: {@code toolEfforts} names models whose Chat Completions take function calling only at some reasoning efforts (each model's
 * own page, K6; gpt-6-luna: none). The coach always offers tools (ADR-277 #5), so {@link #checkToolEffort} stops the start of a server
 * on such a model at another effort, or at none set (the model's own default), rather than let every turn be refused.
 */
@ConfigurationProperties("keel.coach.openai")
record OpenAiProperties(String apiKey, URI baseUri, Duration timeout, Double temperature, String reasoningEffort, Map<String, List<String>> toolEfforts) {

    @ConstructorBinding
    OpenAiProperties {
        baseUri = baseUri == null ? URI.create("https://api.openai.com/v1/") : baseUri;
        timeout = timeout == null ? Duration.ofSeconds(20) : timeout;
        if (timeout.isNegative() || timeout.isZero()) {
            throw new IllegalStateException("keel.coach.openai.timeout is more than zero");
        }
        if (temperature != null && (temperature < 0 || temperature > 2)) {
            throw new IllegalStateException("keel.coach.openai.temperature is between 0 and 2");
        }
        toolEfforts = toolEfforts == null ? Map.of() : Map.copyOf(toolEfforts);
        if (toolEfforts.values().stream().anyMatch(efforts -> efforts == null || efforts.isEmpty())) {
            throw new IllegalStateException("keel.coach.openai.tool-efforts names, for each model, the reasoning efforts it calls tools at (at least one)");
        }
    }

    /** No model held to efforts (before K-1486). */
    OpenAiProperties(String apiKey, URI baseUri, Duration timeout, Double temperature, String reasoningEffort) {
        this(apiKey, baseUri, timeout, temperature, reasoningEffort, Map.of());
    }

    /**
     * Stops the start when {@code model} (or a dated snapshot of it, {@code <model>-…}) calls tools only at some efforts and the one set
     * is not among them; unset or blank is the model's default, never one of them.
     */
    void checkToolEffort(String model) {
        toolEfforts.forEach((named, efforts) -> {
            if ((model.equals(named) || model.startsWith(named + "-")) && (reasoningEffort == null || !efforts.contains(reasoningEffort))) {
                throw new IllegalStateException("keel.coach.model " + model + " takes function calling on Chat Completions only with reasoning effort "
                        + efforts + " (keel.coach.openai.tool-efforts), and the coach always offers tools; keel.coach.openai.reasoning-effort"
                        + " (KEEL_COACH_OPENAI_REASONINGEFFORT) is " + (reasoningEffort == null || reasoningEffort.isBlank() ? "not set" : "'" + reasoningEffort + "'"));
            }
        });
    }

    boolean hasKey() {
        // An unresolved ${KEEL_OPENAI_API_KEY} (the variable is not in the environment) is not a key.
        return apiKey != null && !apiKey.isBlank() && !apiKey.startsWith("${");
    }

    @Override
    public String toString() {
        return "OpenAiProperties[" + baseUri + ", key " + (hasKey() ? "set" : "not set") + "]";
    }
}
