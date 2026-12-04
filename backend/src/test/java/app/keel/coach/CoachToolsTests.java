package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalStateException;

import app.keel.shared.AccountId;
import java.util.List;
import java.util.Map;
import java.util.Set;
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

    /** The consents a test gives: HEALTH_DATA or not, and the data types the AI consent names. */
    private record Given(boolean health, Set<String> carried) implements CoachTools.Consents {
        @Override
        public boolean health(AccountId account) {
            return health;
        }

        @Override
        public boolean carries(AccountId account, String dataType) {
            return carried.contains(dataType);
        }
    }

    private static final Given ALL = new Given(true, Set.of("coach question", "workout log"));

    private static final String READ_AND_DRAFT = """
            {"tools": [
              {"name": "get_week_call", "description": "The call.", "dataType": "coach question", "kind": "read",
               "parameters": {"type": "object", "additionalProperties": false, "properties": {}, "required": []}},
              {"name": "get_exercise", "description": "A move.", "dataType": "workout log", "kind": "read",
               "parameters": {"type": "object", "additionalProperties": false, "properties": {}, "required": []}},
              {"name": "draft_weighin", "description": "A weigh-in.", "dataType": "coach question", "kind": "draft",
               "parameters": {"type": "object", "additionalProperties": false, "properties": {}, "required": []}}]}""";

    private static CoachTools tools(Given consents, String... names) {
        return new CoachTools(java.util.Arrays.stream(names).<CoachTool>map(Named::new).toList(), ToolDefinitions.read(READ_AND_DRAFT),
                ToolDefinitions.declared(READ_AND_DRAFT), consents);
    }

    private static List<String> offered(CoachTools tools, boolean onTrial) {
        return tools.offered(ME, onTrial).stream().map(offered -> offered.definition().name()).toList();
    }

    @Test
    void theRepositorysToolsAreReadAndEveryOneIsStrict() {
        assertThat(ToolDefinitions.fromClasspath()).allSatisfy((name, tool) -> assertThat(tool.name()).isEqualTo(name));
    }

    @Test
    void theRepositoryHasTheReadToolsAndEachDeclaresItsDataAndKind() {
        // ADR-277 #4 (K-1479): the tier-0 read tools, their definitions and descriptions in data/coach/tools.json (K2); each declares the data
        // type it carries, as the AI consent names it (#9). K-1480: draft_meal, a draft of the meal log.
        assertThat(ToolDefinitions.fromClasspath()).containsOnlyKeys("get_week_call", "get_progress", "get_today_plan", "get_food_day", "search_food", "get_exercise",
                "draft_meal", "draft_weighin", "draft_cardio", "draft_sets", "draft_swap", "draft_memory");
        assertThat(ToolDefinitions.declaredFromClasspath()).containsOnlyKeys(ToolDefinitions.fromClasspath().keySet())
                .allSatisfy((name, declared) -> {
                    assertThat(declared.dataType()).isNotBlank();
                    assertThat(declared.drafts()).as(name + " reads or drafts").isEqualTo(name.startsWith("draft_"));
                });
        assertThat(ToolDefinitions.declaredFromClasspath().get("draft_meal").dataType()).isEqualTo("meal log");
        // K-1481: a weigh-in is the weight log, cardio the workout log, a memory the coach's memory (#9; consent text 3 names them, K-1483).
        assertThat(ToolDefinitions.declaredFromClasspath().get("draft_weighin").dataType()).isEqualTo("weight log");
        assertThat(ToolDefinitions.declaredFromClasspath().get("draft_cardio").dataType()).isEqualTo("workout log");
        assertThat(ToolDefinitions.declaredFromClasspath().get("draft_memory").dataType()).isEqualTo("coach memory");
        assertThat(ToolDefinitions.declaredFromClasspath().get("draft_sets").dataType()).isEqualTo("workout log");
        assertThat(ToolDefinitions.declaredFromClasspath().get("draft_swap").dataType()).isEqualTo("training plan");
        assertThat(ToolDefinitions.fromClasspath().values()).allSatisfy(tool -> assertThat(tool.description()).isNotBlank().hasSizeLessThan(200));
    }

    @Test
    void theServersToolsAreTheRepositorysOneByOne() {
        // Every tool the server runs has its definition, and every definition a tool: none is told of that cannot run.
        assertThat(List.of(new WeekCallTool(account -> java.util.Optional.empty()).name(), new FoodSearchTool((words, limit) -> List.of(), 5).name(),
                new ExerciseTool(id -> java.util.Optional.empty(), (account, id) -> List.of()).name(), new ProgressTool(account -> java.util.Optional.empty(),
                        account -> new app.keel.training.TrainingReads.Strength(0, 0)).name(), new TodayPlanTool(account -> java.util.Optional.empty()).name(),
                new FoodDayTool(account -> java.util.Optional.empty()).name(), new DraftMealTool(food -> null, null, null).name(),
                new DraftWeighInTool(null).name(), new DraftCardioTool(null, null).name(), new DraftMemoryTool(null, null).name(),
                new DraftSetsTool(null, null, null, null).name(), new DraftSwapTool(account -> List.of()).name()))
                .containsExactlyInAnyOrderElementsOf(ToolDefinitions.fromClasspath().keySet());
    }

    @Test
    void draftMealIsOfferedOnlyWhenTheAiConsentNamesTheMealLogAndNeverOnTrial() {
        // ADR-277 #9 (K-1480): consent text 2-draft does not name the meal log, so in production draft_meal stays off until text 3 (K-1483);
        // with a consent that names it, a subscriber's turn is offered it, an introductory question never (#2).
        String repository = CoachInstructions.read("tools.json");
        CoachTools withoutMealLog = new CoachTools(List.of(new Named("search_food"), new Named("draft_meal")), ToolDefinitions.read(repository),
                ToolDefinitions.declared(repository), new Given(true, Set.of("coach question", "meal note", "meal photo")));
        CoachTools withMealLog = new CoachTools(List.of(new Named("search_food"), new Named("draft_meal")), ToolDefinitions.read(repository),
                ToolDefinitions.declared(repository), new Given(true, Set.of("coach question", "meal log")));

        assertThat(offered(withoutMealLog, false)).containsExactly("search_food");
        assertThat(offered(withMealLog, false)).containsExactly("search_food", "draft_meal");
        assertThat(offered(withMealLog, true)).containsExactly("search_food");
    }

    @Test
    void theWeighInCardioAndMemoryDraftsAreOfferedOnlyWhenTheAiConsentNamesTheirDataAndNeverOnTrial() {
        // K-1481 (ADR-277 #9): consent text 2-draft names none of the weight log, the workout log or the coach's memory, so in production
        // they stay off until text 3 (K-1483); with a consent that names each, a subscriber's turn is offered it, an introductory question never.
        String repository = CoachInstructions.read("tools.json");
        List<CoachTool> drafts = List.of(new Named("draft_weighin"), new Named("draft_cardio"), new Named("draft_memory"));
        CoachTools textTwo = new CoachTools(drafts, ToolDefinitions.read(repository), ToolDefinitions.declared(repository),
                new Given(true, Set.of("coach question", "meal note", "meal photo")));
        CoachTools named = new CoachTools(drafts, ToolDefinitions.read(repository), ToolDefinitions.declared(repository),
                new Given(true, Set.of("coach question", "weight log", "workout log", "coach memory")));
        CoachTools weightOnly = new CoachTools(drafts, ToolDefinitions.read(repository), ToolDefinitions.declared(repository),
                new Given(true, Set.of("coach question", "weight log")));

        assertThat(offered(textTwo, false)).isEmpty();
        assertThat(offered(named, false)).containsExactly("draft_weighin", "draft_cardio", "draft_memory");
        assertThat(offered(named, true)).isEmpty();
        assertThat(offered(weightOnly, false)).containsExactly("draft_weighin");
    }

    @Test
    void theSetsAndSwapDraftsAreOfferedOnlyWhenTheAiConsentNamesTheWorkoutLogAndTheTrainingPlanAndNeverOnTrial() {
        // K-1481 (ADR-277 #9): 2-draft names neither; off in production until consent text 3 (K-1483).
        String repository = CoachInstructions.read("tools.json");
        List<CoachTool> drafts = List.of(new Named("draft_sets"), new Named("draft_swap"));
        CoachTools textTwo = new CoachTools(drafts, ToolDefinitions.read(repository), ToolDefinitions.declared(repository),
                new Given(true, Set.of("coach question", "meal note", "meal photo")));
        CoachTools named = new CoachTools(drafts, ToolDefinitions.read(repository), ToolDefinitions.declared(repository),
                new Given(true, Set.of("coach question", "workout log", "training plan")));

        assertThat(offered(textTwo, false)).isEmpty();
        assertThat(offered(named, false)).containsExactly("draft_sets", "draft_swap");
        assertThat(offered(named, true)).isEmpty();
        assertThat(offered(new CoachTools(drafts, ToolDefinitions.read(repository), ToolDefinitions.declared(repository),
                new Given(false, Set.of("workout log", "training plan"))), false)).as("no health data consent: no tool").isEmpty();
    }

    @Test
    void draftMealIsTheToolALoggingAnswerMustHaveCalledAndNoReadIsForced() {
        // K-1484 (ADR-277 Ek 5): which tool the server forces on which topic is data (tools.json "forcedOn"), not the model's whim.
        String repository = CoachInstructions.read("tools.json");
        assertThat(ToolDefinitions.declared(repository)).allSatisfy((name, declared) -> assertThat(declared.forcedOn())
                .as(name).isEqualTo(switch (name) {
                    case "draft_meal", "draft_weighin", "draft_cardio", "draft_sets" -> java.util.Optional.of(Topic.LOG);
                    case "draft_swap" -> java.util.Optional.of(Topic.SWAP);
                    case "draft_memory" -> java.util.Optional.of(Topic.REMEMBER);
                    default -> java.util.Optional.<Topic>empty();
                }));
        CoachTools tools = new CoachTools(List.of(new Named("search_food"), new Named("draft_meal")), ToolDefinitions.read(repository),
                ToolDefinitions.declared(repository), new Given(true, Set.of("coach question", "meal log")));
        assertThat(tools.offered(ME, false)).extracting(CoachTools.Offered::forcedOn)
                .containsExactly(java.util.Optional.empty(), java.util.Optional.of(Topic.LOG));
    }

    @Test
    void aForcedTopicThatIsNoneOfTheTopicsOrOnAReadStopsTheStart() {
        assertThatIllegalStateException().isThrownBy(() -> ToolDefinitions.declared(
                "{\"tools\":[{\"name\":\"a\",\"description\":\"d\",\"dataType\":\"meal log\",\"kind\":\"draft\",\"forcedOn\":\"MEALS\",\"parameters\":{}}]}"))
                .withMessageContaining("tools.json");
        assertThatIllegalStateException().isThrownBy(() -> ToolDefinitions.declared(
                "{\"tools\":[{\"name\":\"a\",\"description\":\"d\",\"dataType\":\"meal log\",\"kind\":\"read\",\"forcedOn\":\"LOG\",\"parameters\":{}}]}"))
                .withMessageContaining("tools.json");
    }

    @ParameterizedTest
    @ValueSource(strings = {
            // no data type, a blank one, no kind, a kind that is neither
            "{\"tools\":[{\"name\":\"a\",\"description\":\"d\",\"kind\":\"read\",\"parameters\":{}}]}",
            "{\"tools\":[{\"name\":\"a\",\"description\":\"d\",\"dataType\":\" \",\"kind\":\"read\",\"parameters\":{}}]}",
            "{\"tools\":[{\"name\":\"a\",\"description\":\"d\",\"dataType\":\"coach question\",\"parameters\":{}}]}",
            "{\"tools\":[{\"name\":\"a\",\"description\":\"d\",\"dataType\":\"coach question\",\"kind\":\"write\",\"parameters\":{}}]}"})
    void aToolThatDoesNotDeclareItsDataAndKindStopsTheStart(String json) {
        assertThatIllegalStateException().isThrownBy(() -> ToolDefinitions.declared(json)).withMessageContaining("tools.json");
    }

    @Test
    void aToolIsOfferedOnlyWithHealthDataAndAnAiConsentThatNamesItsData() {
        // ADR-277 #9 (V2): never told of a tool whose data the AI consent does not name, and of none without HEALTH_DATA.
        assertThat(offered(tools(ALL, "get_week_call", "get_exercise"), false)).containsExactly("get_week_call", "get_exercise");
        assertThat(offered(tools(new Given(true, Set.of("coach question")), "get_week_call", "get_exercise"), false)).containsExactly("get_week_call");
        assertThat(offered(tools(new Given(true, Set.of()), "get_week_call", "get_exercise"), false)).isEmpty();
        assertThat(offered(tools(new Given(false, Set.of("coach question", "workout log")), "get_week_call", "get_exercise"), false)).isEmpty();
    }

    @Test
    void anIntroductoryQuestionIsOfferedTheReadToolsOnly() {
        // ADR-277 #2: the trial is about the first call; drafts are the subscriber's.
        CoachTools tools = tools(ALL, "get_week_call", "get_exercise", "draft_weighin");

        assertThat(offered(tools, true)).containsExactly("get_week_call", "get_exercise");
        assertThat(offered(tools, false)).containsExactly("get_week_call", "get_exercise", "draft_weighin");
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
        CoachTools tools = new CoachTools(List.of(tool), ToolDefinitions.read(READ_AND_DRAFT), ToolDefinitions.declared(READ_AND_DRAFT), ALL);

        assertThat(tools.offered(ME, false)).singleElement().satisfies(offered -> {
            assertThat(offered.definition().name()).isEqualTo("get_week_call");
            assertThat(offered.tool()).isSameAs(tool);
        });
        assertThat(new CoachTools(List.of(), ToolDefinitions.read(READ_AND_DRAFT), ToolDefinitions.declared(READ_AND_DRAFT), ALL).offered(ME, false))
                .as("a definition alone runs nothing").isEmpty();
    }

    @Test
    void aToolWithoutADefinitionOrANameTwiceStopsTheStart() {
        assertThatIllegalStateException().isThrownBy(() -> tools(ALL, "get_progress")).withMessageContaining("get_progress");
        assertThatIllegalStateException().isThrownBy(() -> tools(ALL, "get_week_call", "get_week_call"));
    }
}
