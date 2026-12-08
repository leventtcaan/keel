package app.keel.decision;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.RecordComponent;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;

/** What /v1/return/recap sends and takes is the contract's RecapPlan, RecapAnswer and their enums, value for value (K-1501, ADR-278). */
class RecapContractTests {

    @Test
    @SuppressWarnings("unchecked")
    void thePlanAndItsPartsAreTheContractsSchemasFieldForField() throws IOException {
        assertFields("RecapPlan", RecapService.View.class);
        assertFields("RecapBlock", RecapService.BlockView.class);
        assertFields("RecapAnchor", RecapService.Anchor.class);
        assertFields("RecapAnchorMeal", RecapService.AnchorMeal.class);
        assertFields("RecapAnchorItem", RecapService.AnchorItem.class);
        // The anchor's amount is the contract's Amount without the certainty: as logged, a measure to recognise, not to weigh.
        assertThat(map(schema("Amount").get("properties")).keySet()).containsAll(names(RecapService.Amount.class));
        // Absent only: the anchor with too little history, the sessions a week when the plan asks none.
        assertThat((List<String>) schema("RecapPlan").get("required"))
                .containsExactlyInAnyOrder("lastLogOn", "unloggedDays", "offer", "answered", "blocks", "weighInToday");
    }

    @Test
    void theAnswerIsTheContractsSchemaFieldForField() throws IOException {
        assertFields("RecapAnswer", RecapController.Answer.class);
        assertFields("RecapBlockAnswer", GapRecap.BlockAnswer.class);
    }

    @Test
    @SuppressWarnings("unchecked")
    void theEnumsAreTheServersValues() throws IOException {
        assertThat((List<String>) schema("RecapOffer").get("enum")).containsExactlyElementsOf(enumNames(RecapService.Offer.values()));
        assertThat((List<String>) schema("RecapBlockKind").get("enum")).containsExactlyElementsOf(enumNames(GapRecap.Kind.values()));
        assertThat((List<String>) schema("RecapFood").get("enum")).containsExactlyElementsOf(enumNames(GapRecap.Food.values()));
        assertThat((List<String>) schema("RecapSteps").get("enum")).containsExactlyElementsOf(enumNames(GapRecap.Steps.values()));
        assertThat((List<String>) schema("RecapUsualPlan").get("enum")).containsExactlyElementsOf(enumNames(GapRecap.UsualPlan.values()));
    }

    @Test
    void theRoutesAreAGetAndAPostWithThePlanAsTheirAnswer() throws IOException {
        Map<String, Object> path = map(map(contract().get("paths")).get("/v1/return/recap"));

        assertThat(map(path.get("get")).get("operationId")).isEqualTo("getRecap");
        assertThat(map(path.get("post")).get("operationId")).isEqualTo("answerRecap");
        for (String method : List.of("get", "post")) {
            Map<String, Object> ok = map(map(map(map(map(path.get(method)).get("responses")).get("200")).get("content")).get("application/json"));
            assertThat(map(ok.get("schema")).get("$ref")).as(method).isEqualTo("#/components/schemas/RecapPlan");
        }
        Map<String, Object> body = map(map(map(map(path.get("post")).get("requestBody")).get("content")).get("application/json"));
        assertThat(map(body.get("schema")).get("$ref")).isEqualTo("#/components/schemas/RecapAnswer");
    }

    private static void assertFields(String schema, Class<? extends Record> record) throws IOException {
        assertThat(map(schema(schema).get("properties")).keySet()).as(schema).containsExactlyInAnyOrderElementsOf(names(record));
    }

    private static List<String> names(Class<? extends Record> record) {
        return Arrays.stream(record.getRecordComponents()).map(RecordComponent::getName).toList();
    }

    private static List<String> enumNames(Enum<?>[] values) {
        return Arrays.stream(values).map(Enum::name).toList();
    }

    private static Map<String, Object> schema(String name) throws IOException {
        return map(map(map(contract().get("components")).get("schemas")).get(name));
    }

    private static Map<String, Object> contract() throws IOException {
        try (InputStream in = Files.newInputStream(Path.of("../contracts/openapi.yaml"))) {
            return new Yaml().load(in);
        }
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> map(Object node) {
        return (Map<String, Object>) node;
    }
}
