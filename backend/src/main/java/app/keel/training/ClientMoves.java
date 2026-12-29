package app.keel.training;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.core.io.ClassPathResource;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.yaml.snakeyaml.LoaderOptions;
import org.yaml.snakeyaml.Yaml;

/**
 * Whether the calling phone has the names of the 1.0.2 catalog additions (K-1447, ADR-180 Ek 1): it lists
 * {@code moves_102_feature_token} in the {@code client_features_header} request header, both named in data/parameters/quota.yaml (K2),
 * as the locked calls are (ADR-091 Ek 1). Only such a phone is offered them as swaps; an earlier phone (1.0.1) would show their raw
 * ids. {@code moves_bodyweight_feature_token} says the same of the moves done with nothing but the body (K-1593). Outside a request
 * (a test calling in), none.
 */
record ClientMoves(String header, String token, String bodyweightToken) {

    static ClientMoves fromClasspath() {
        LoaderOptions strict = new LoaderOptions();
        strict.setAllowDuplicateKeys(false);
        try (InputStream in = new ClassPathResource("data/parameters/quota.yaml").getInputStream()) {
            Map<String, Object> document = new Yaml(strict).load(in);
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> parameters = (List<Map<String, Object>>) document.get("parameters");
            return new ClientMoves(text(parameters, "client_features_header"), text(parameters, "moves_102_feature_token"),
                    text(parameters, "moves_bodyweight_feature_token"));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static String text(List<Map<String, Object>> parameters, String key) {
        return parameters.stream().filter(parameter -> key.equals(parameter.get("key"))).map(parameter -> parameter.get("value"))
                .filter(value -> value instanceof String text && !text.isBlank()).map(String.class::cast).findFirst()
                .orElseThrow(() -> new IllegalStateException("quota.yaml: " + key + " is missing or not a text"));
    }

    /** Whether the header's value lists the token (case-insensitive, spaces around a token ignored). */
    boolean knowsAdditions(String headerValue) {
        return lists(headerValue, token);
    }

    /** Whether the header's value lists the bodyweight moves' token. */
    boolean knowsBodyweight(String headerValue) {
        return lists(headerValue, bodyweightToken);
    }

    private static boolean lists(String headerValue, String token) {
        return headerValue != null && Arrays.stream(headerValue.split(",")).map(String::strip)
                .anyMatch(listed -> listed.toLowerCase(Locale.ROOT).equals(token.toLowerCase(Locale.ROOT)));
    }

    /** The request under way says so. */
    boolean knowsAdditions() {
        return knowsAdditions(headerNow());
    }

    /** The request under way says it has the bodyweight moves' names. */
    boolean knowsBodyweight() {
        return knowsBodyweight(headerNow());
    }

    private String headerNow() {
        return RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes servlet ? servlet.getRequest().getHeader(header) : null;
    }
}
