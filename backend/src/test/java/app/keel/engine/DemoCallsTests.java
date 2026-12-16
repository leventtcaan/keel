package app.keel.engine;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;

/**
 * The example calls before sign-in (K-1532, ADR-281): data/demo/demo-calls.json shows a week of a golden journey, and every field
 * of it must be that journey's: the weights up to the week, the sex, the phase, the plan adherence, and the call the journey
 * expects there. GoldenScenarioTests plays the journey through the engine, so the phone shows the engine's own call and never
 * one made up for the screen (U1). And every word the screen takes from the real call exists in both languages.
 */
class DemoCallsTests {

    private static final Path DEMO = Path.of("../data/demo/demo-calls.json");
    private static final Path EN = Path.of("../data/copy/en.json");
    private static final Path TR = Path.of("../data/copy/tr.json");
    private static final String NO_DECISION_YET = "no_decision_yet";
    private static final String DEFAULT_ADHERENCE = "0.9";

    @Test
    void thereAreThreeExamplesEachADifferentCall() throws IOException {
        List<Map<String, Object>> calls = calls();
        assertThat(calls).hasSize(3);
        assertThat(calls.stream().map(call -> call.get("call")).distinct()).hasSize(3);
    }

    @Test
    @SuppressWarnings("unchecked")
    void eachExampleIsAWeekOfItsGoldenJourneyAndTheCallTheEngineMakesThere() throws IOException {
        Map<String, Map<String, Object>> journeys = journeys();
        for (Map<String, Object> call : calls()) {
            String id = (String) call.get("id");
            Map<String, Object> journey = journeys.get((String) call.get("golden"));
            assertThat(journey).as(id + ": its golden journey").isNotNull();
            int week = ((Number) call.get("week")).intValue();
            Map<String, Object> user = (Map<String, Object>) journey.get("user");
            Map<String, Object> checkIn = (Map<String, Object>) journey.getOrDefault("checkin", Map.of());

            assertThat(user.get("sex")).as(id + ": sex").isEqualTo(call.get("sex"));
            assertThat(user.get("phase")).as(id + ": phase").isEqualTo(call.get("phase"));
            assertThat(user).as(id + ": a plain journey (no age, height, fat or bulk history the screen does not show)").containsOnlyKeys("sex", "phase");
            assertThat(decimal(checkIn.getOrDefault("adherence", DEFAULT_ADHERENCE))).as(id + ": adherence")
                    .isEqualByComparingTo(decimal(call.get("adherence")));
            assertThat(journey).as(id + ": every morning weighed, no week of its own").doesNotContainKeys("mornings", "overrides");

            List<Object> weeks = (List<Object>) journey.get("weeks");
            List<Object> shown = (List<Object>) call.get("weeksKg");
            assertThat(shown).as(id + ": the weeks up to the call").hasSize(week);
            for (int i = 0; i < week; i++) {
                assertThat(decimal(shown.get(i))).as(id + ": week " + (i + 1)).isEqualByComparingTo(decimal(weeks.get(i)));
            }

            Object expected = ((List<Object>) journey.get("expect")).get(week - 1);
            String shorthand = expected instanceof Map<?, ?> pinned ? (String) pinned.get("is") : (String) expected;
            assertThat(shorthand).as(id + ": the engine's call in week " + week).isEqualTo(shorthandOf(call));
        }
    }

    @Test
    @SuppressWarnings("unchecked")
    void everyWordTheScreenTakesFromTheRealCallIsThereInBothLanguages() throws IOException {
        for (Path file : List.of(EN, TR)) {
            Map<String, Object> decision = (Map<String, Object>) ((Map<String, Object>) new Yaml().load(Files.readString(file))).get("decision");
            for (Map<String, Object> call : calls()) {
                String type = (String) call.get("call");
                String reason = (String) call.get("reason");
                Map<String, Object> action = (Map<String, Object>) decision.get(type);
                assertThat(action).as(file + ": decision." + type).containsKey("label");
                assertThat((Map<String, Object>) action.get(reason)).as(file + ": decision." + type + "." + reason).containsKeys("title", "body");
                assertThat((Map<String, Object>) decision.get("rule")).as(file + ": decision.rule." + reason).containsKey(reason);
            }
        }
    }

    /** The golden file's shorthand: a NO_DECISION_YET is its reason; any other call is action[:kcal]/reason. */
    private static String shorthandOf(Map<String, Object> call) {
        String type = (String) call.get("call");
        String reason = (String) call.get("reason");
        if (NO_DECISION_YET.equals(type)) {
            return reason;
        }
        Object kcal = call.get("kcalStep");
        return type + (kcal == null ? "" : ":" + kcal) + "/" + reason;
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> calls() throws IOException {
        // JSON is YAML: one parser for both files.
        return (List<Map<String, Object>>) ((Map<String, Object>) new Yaml().load(Files.readString(DEMO))).get("calls");
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Map<String, Object>> journeys() throws IOException {
        try (InputStream in = DemoCallsTests.class.getResourceAsStream("/golden/scenarios.yaml")) {
            List<Map<String, Object>> all = (List<Map<String, Object>>) ((Map<String, Object>) new Yaml().load(in)).get("scenarios");
            return all.stream().collect(java.util.stream.Collectors.toMap(journey -> (String) journey.get("id"), journey -> journey));
        }
    }

    private static BigDecimal decimal(Object value) {
        return new BigDecimal(String.valueOf(value));
    }
}
