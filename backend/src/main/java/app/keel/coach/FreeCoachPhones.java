package app.keel.coach;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.core.io.ClassPathResource;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.yaml.snakeyaml.LoaderOptions;
import org.yaml.snakeyaml.Yaml;

/**
 * Whether the calling phone shows the rule-based coach's answer (ADR-279 #7): it lists {@code free_coach_feature_token} in the
 * {@code client_features_header} request header, both named in data/parameters/quota.yaml (K2), as the locked calls and the 1.0.2 moves
 * are. An earlier phone would show one sentence for every question; it is answered as before (403 without a subscription). Outside a
 * request, none.
 */
record FreeCoachPhones(String header, String token) {

    static FreeCoachPhones fromClasspath() {
        LoaderOptions strict = new LoaderOptions();
        strict.setAllowDuplicateKeys(false);
        try (InputStream in = new ClassPathResource("data/parameters/quota.yaml").getInputStream()) {
            Map<String, Object> document = new Yaml(strict).load(in);
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> parameters = (List<Map<String, Object>>) document.get("parameters");
            return new FreeCoachPhones(text(parameters, "client_features_header"), text(parameters, "free_coach_feature_token"));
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
    boolean shows(String headerValue) {
        return headerValue != null && Arrays.stream(headerValue.split(",")).map(String::strip)
                .anyMatch(listed -> listed.toLowerCase(Locale.ROOT).equals(token.toLowerCase(Locale.ROOT)));
    }

    /** The request under way says so. */
    boolean shows() {
        RequestAttributes attributes = RequestContextHolder.getRequestAttributes();
        return attributes instanceof ServletRequestAttributes servlet && shows(servlet.getRequest().getHeader(header));
    }
}
