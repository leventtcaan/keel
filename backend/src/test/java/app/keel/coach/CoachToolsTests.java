package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalStateException;

import app.keel.shared.AccountId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/**
 * The coach's tools (ADR-277 #4, K2): what each is called and says to the model is data/coach/tools.json, in the shape OpenAI's
 * strict function calling takes (every object closed, every field required); a tool the server runs has its definition there,
 * one name once. A definition that would not be strict stops the start.
 */
class CoachToolsTests {

    private static final AccountId ME = new AccountId(UUID.fromString("00000000-0000-4000-8000-000000000001"));

    private record Named(String name) implements CoachTool {
        @Override
        public String run(AccountId account, String arguments) {
            return "{}";
        }
    }

    private static final String WEEK_CALL = """
            {"tools": [{"name": "get_week_call", "description": "This week's call.",
              "parameters": {"type": "object", "additionalProperties": false, "required": ["week"],
                "properties": {"week": {"type": "object", "additionalProperties": false, "required": ["offset"],
                  "properties": {"offset": {"type": "integer"}}}}}}]}""";

    @Test
    void theRepositorysToolsAreReadAndEveryOneIsStrict() {
        // K-1478 ships the loop with no tool; K-1479 adds the read tools to the same file.
        assertThat(ToolDefinitions.fromClasspath()).allSatisfy((name, tool) -> assertThat(tool.name()).isEqualTo(name));
    }

    @Test
    void aStrictDefinitionIsReadAsItIs() {
        Map<String, ModelRequest.Tool> tools = ToolDefinitions.read(WEEK_CALL);

        assertThat(tools).containsOnlyKeys("get_week_call");
        assertThat(tools.get("get_week_call").description()).isEqualTo("This week's call.");
        assertThat(tools.get("get_week_call").parameters()).containsEntry("additionalProperties", false).containsKey("properties");
    }

    @ParameterizedTest
    @ValueSource(strings = {
            // an open object, at the top or nested
            "{\"tools\":[{\"name\":\"a\",\"description\":\"d\",\"parameters\":{\"type\":\"object\",\"properties\":{},\"required\":[]}}]}",
            "{\"tools\":[{\"name\":\"a\",\"description\":\"d\",\"parameters\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"w\"],"
                    + "\"properties\":{\"w\":{\"type\":\"object\",\"properties\":{},\"required\":[]}}}}]}",
            // a field that is not required
            "{\"tools\":[{\"name\":\"a\",\"description\":\"d\",\"parameters\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[],"
                    + "\"properties\":{\"w\":{\"type\":\"string\"}}}}]}",
            // no description, a name OpenAI refuses, a name twice, no parameters
            "{\"tools\":[{\"name\":\"a\",\"parameters\":{\"type\":\"object\",\"additionalProperties\":false,\"properties\":{},\"required\":[]}}]}",
            "{\"tools\":[{\"name\":\"get week\",\"description\":\"d\",\"parameters\":{\"type\":\"object\",\"additionalProperties\":false,\"properties\":{},\"required\":[]}}]}",
            "{\"tools\":[{\"name\":\"a\",\"description\":\"d\",\"parameters\":{\"type\":\"object\",\"additionalProperties\":false,\"properties\":{},\"required\":[]}},"
                    + "{\"name\":\"a\",\"description\":\"d\",\"parameters\":{\"type\":\"object\",\"additionalProperties\":false,\"properties\":{},\"required\":[]}}]}",
            "{\"tools\":[{\"name\":\"a\",\"description\":\"d\"}]}",
            "{\"tools\":{}}", "not json"})
    void aDefinitionThatIsNotStrictStopsTheStart(String json) {
        assertThatIllegalStateException().isThrownBy(() -> ToolDefinitions.read(json)).withMessageContaining("tools.json");
    }

    @Test
    void aToolIsOfferedWithItsDefinition() {
        Named tool = new Named("get_week_call");
        CoachTools tools = new CoachTools(List.of(tool), ToolDefinitions.read(WEEK_CALL));

        assertThat(tools.offered(ME)).singleElement().satisfies(offered -> {
            assertThat(offered.definition().name()).isEqualTo("get_week_call");
            assertThat(offered.tool()).isSameAs(tool);
        });
        assertThat(new CoachTools(List.of(), ToolDefinitions.read(WEEK_CALL)).offered(ME)).as("a definition alone runs nothing").isEmpty();
    }

    @Test
    void aToolWithoutADefinitionOrANameTwiceStopsTheStart() {
        assertThatIllegalStateException().isThrownBy(() -> new CoachTools(List.of(new Named("get_progress")), ToolDefinitions.read(WEEK_CALL)))
                .withMessageContaining("get_progress");
        assertThatIllegalStateException().isThrownBy(() -> new CoachTools(List.of(new Named("get_week_call"), new Named("get_week_call")),
                ToolDefinitions.read(WEEK_CALL)));
    }
}
