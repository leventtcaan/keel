package app.keel.decision;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.Map;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.yaml.snakeyaml.LoaderOptions;
import org.yaml.snakeyaml.Yaml;

/**
 * The bounds of a daily target the user sets themselves (ADR-110 Ek 1 #8, K2): data/parameters/targets.yaml — a product limit
 * that stops a typing slip (tag urun), not an engine rule, read as the coach's limits are (CoachLimits). Under the engine's
 * resting floor is the user's to keep (ADR-110 #4); these bounds are no safety floor. A bound missing, not a whole number above
 * zero, or a minimum over its maximum stops the server from starting.
 */
@Component
class OwnTargetLimits {

    record Bounds(int min, int max) {
        boolean holds(int value) {
            return value >= min && value <= max;
        }
    }

    private final Bounds kcal;
    private final Bounds proteinG;
    private final Bounds steps;

    OwnTargetLimits() {
        try (InputStream in = new ClassPathResource("data/parameters/targets.yaml").getInputStream()) {
            List<Map<String, Object>> parameters = read(in);
            this.kcal = bounds(parameters, "own_target_kcal");
            this.proteinG = bounds(parameters, "own_target_protein_g");
            this.steps = bounds(parameters, "own_target_steps");
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    Bounds kcal() {
        return kcal;
    }

    Bounds proteinG() {
        return proteinG;
    }

    Bounds steps() {
        return steps;
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> read(InputStream in) {
        LoaderOptions strict = new LoaderOptions();
        strict.setAllowDuplicateKeys(false);
        return (List<Map<String, Object>>) ((Map<String, Object>) new Yaml(strict).load(in)).get("parameters");
    }

    private static Bounds bounds(List<Map<String, Object>> parameters, String key) {
        Bounds bounds = new Bounds(whole(parameters, key + "_min"), whole(parameters, key + "_max"));
        if (bounds.min() < 1 || bounds.min() > bounds.max()) {
            throw new IllegalStateException("targets.yaml: " + key + " needs 0 < min <= max");
        }
        return bounds;
    }

    private static int whole(List<Map<String, Object>> parameters, String key) {
        return parameters.stream().filter(parameter -> key.equals(parameter.get("key"))).map(parameter -> parameter.get("value"))
                .filter(value -> value instanceof Integer).map(Integer.class::cast).findFirst()
                .orElseThrow(() -> new IllegalStateException("targets.yaml: " + key + " is missing or not a whole number"));
    }
}
