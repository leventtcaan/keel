package app.keel.consent;

import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.Map;
import java.util.OptionalInt;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.core.io.ClassPathResource;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.yaml.snakeyaml.LoaderOptions;
import org.yaml.snakeyaml.Yaml;

/**
 * The build of the app that sent the request being answered (K-1487, ADR-277 Ek 10): the phone writes "&lt;version&gt; (&lt;build&gt;)",
 * e.g. "1.0.2 (34)", in one header whose name is data/parameters/quota.yaml's app_version_header (K2; the phone reads the same from
 * subscription.json). The AI is offered only to a build at the server's minimum (ConsentProperties.offered). No header, a value that
 * does not read, or no request at all (a scheduled task) is no build: an app before the coach. The header is the client's own word;
 * it opens nothing the AI consent does not.
 */
record AppBuild(String header) {

    private static final Pattern VALUE = Pattern.compile("^\\s*[0-9]{1,3}(?:\\.[0-9]{1,3}){1,2} \\(([0-9]{1,9})\\)\\s*$");

    static AppBuild fromClasspath() {
        LoaderOptions strict = new LoaderOptions();
        strict.setAllowDuplicateKeys(false);
        try (InputStream in = new ClassPathResource("data/parameters/quota.yaml").getInputStream()) {
            Map<String, Object> document = new Yaml(strict).load(in);
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> parameters = (List<Map<String, Object>>) document.get("parameters");
            return parameters.stream().filter(parameter -> "app_version_header".equals(parameter.get("key"))).map(parameter -> parameter.get("value"))
                    .filter(value -> value instanceof String text && !text.isBlank()).map(String.class::cast).findFirst().map(AppBuild::new)
                    .orElseThrow(() -> new IllegalStateException("quota.yaml: app_version_header is missing or not a text"));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** The build in a header's value; empty for anything but "&lt;version&gt; (&lt;build&gt;)". */
    static OptionalInt parse(String value) {
        if (value == null) {
            return OptionalInt.empty();
        }
        Matcher matcher = VALUE.matcher(value);
        return matcher.matches() ? OptionalInt.of(Integer.parseInt(matcher.group(1))) : OptionalInt.empty();
    }

    /** The build of the request being answered on this thread; empty outside a request. */
    OptionalInt current() {
        RequestAttributes attributes = RequestContextHolder.getRequestAttributes();
        if (!(attributes instanceof ServletRequestAttributes servlet)) {
            return OptionalInt.empty();
        }
        HttpServletRequest request = servlet.getRequest();
        return parse(request.getHeader(header));
    }
}
