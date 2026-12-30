package app.keel.profile;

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
 * Whether the calling phone can live with a profile's basics alone (ADR-130 Ek 1): it asks {@code GET /v1/profile/basics} when there is
 * no whole profile. 1.0.4 does not, and starts onboarding over. The phone that does lists {@code moves_bodyweight_feature_token} in the
 * {@code client_features_header} request header (data/parameters/quota.yaml, K2): the app has sent it since after it learned the
 * basics, and no app in the stores before 1.1.0 sends it. Outside a request (the withdrawal's second pass), no.
 */
record BasicsPhones(String header, String token) {

    static BasicsPhones fromClasspath() {
        LoaderOptions strict = new LoaderOptions();
        strict.setAllowDuplicateKeys(false);
        try (InputStream in = new ClassPathResource("data/parameters/quota.yaml").getInputStream()) {
            Map<String, Object> document = new Yaml(strict).load(in);
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> parameters = (List<Map<String, Object>>) document.get("parameters");
            return new BasicsPhones(text(parameters, "client_features_header"), text(parameters, "moves_bodyweight_feature_token"));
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
    boolean knowBasics(String headerValue) {
        return headerValue != null && Arrays.stream(headerValue.split(",")).map(String::strip)
                .anyMatch(listed -> listed.toLowerCase(Locale.ROOT).equals(token.toLowerCase(Locale.ROOT)));
    }

    /** The request under way says so. */
    boolean knowBasics() {
        return RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes servlet
                && knowBasics(servlet.getRequest().getHeader(header));
    }
}
