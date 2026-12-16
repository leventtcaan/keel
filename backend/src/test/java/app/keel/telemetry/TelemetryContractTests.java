package app.keel.telemetry;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;

/**
 * A product event can carry no health value and no free text (ADR-230 #3, V3): every field of the contract's ProductEvent is
 * one of its closed lists, a boolean or a bounded integer, and each list is the server's enum of the same name.
 */
class TelemetryContractTests {

    private static final Path CONTRACT = Path.of("../contracts/openapi.yaml");

    @Test
    @SuppressWarnings("unchecked")
    void everyFieldOfAnEventIsAClosedListABooleanOrABoundedNumber() throws IOException {
        Map<String, Object> schemas = schemas();
        Map<String, Object> event = (Map<String, Object>) schemas.get("ProductEvent");
        Map<String, Map<String, Object>> fields = (Map<String, Map<String, Object>>) event.get("properties");

        assertThat(fields.keySet()).containsExactlyInAnyOrder("name", "at", "step", "source", "outcome", "durationMs", "answer", "changed", "plan",
                "channel", "kind");
        fields.forEach((field, schema) -> {
            if (schema.containsKey("$ref")) {
                String target = ((String) schema.get("$ref")).substring("#/components/schemas/".length());
                assertThat((Map<String, Object>) schemas.get(target)).as(field).containsKey("enum");
            } else if ("integer".equals(schema.get("type"))) {
                assertThat(schema).as(field).containsKeys("minimum", "maximum");
            } else if ("string".equals(schema.get("type"))) {
                assertThat(schema).as(field + ": a string only as a moment").containsEntry("format", "date-time");
            } else {
                assertThat(schema.get("type")).as(field).isEqualTo("boolean");
            }
        });
    }

    @Test
    @SuppressWarnings("unchecked")
    void aCountBeforeSignInCarriesANameAnOutcomeAndTheAppVersionAndNothingThatCouldBeAPerson() throws IOException {
        // ADR-280 #3: no time, no account, no device, no iOS version; the server keeps a counter, not a row.
        Map<String, Object> schemas = schemas();
        Map<String, Object> event = (Map<String, Object>) ((Map<String, Object>) schemas.get("AnonymousEvent")).get("properties");
        Map<String, Object> batch = (Map<String, Object>) ((Map<String, Object>) schemas.get("AnonymousEventBatch")).get("properties");

        assertThat(event.keySet()).containsExactlyInAnyOrder("name", "outcome");
        assertThat(batch.keySet()).containsExactlyInAnyOrder("appVersion", "events");
        assertThat((Map<String, Object>) batch.get("events")).containsEntry("maxItems", 3);
    }

    @Test
    @SuppressWarnings("unchecked")
    void eachClosedListIsTheServersEnum() throws IOException {
        Map<String, Object> schemas = schemas();
        for (Class<?> type : EventFields.class.getDeclaredClasses()) {
            List<String> contract = (List<String>) ((Map<String, Object>) schemas.get(type.getSimpleName())).get("enum");
            List<String> server = Arrays.stream(type.getEnumConstants()).map(value -> ((Enum<?>) value).name()).toList();
            assertThat(server).as(type.getSimpleName()).containsExactlyElementsOf(contract);
        }
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> schemas() throws IOException {
        Map<String, Object> contract = new Yaml().load(Files.readString(CONTRACT));
        return (Map<String, Object>) ((Map<String, Object>) contract.get("components")).get("schemas");
    }
}
