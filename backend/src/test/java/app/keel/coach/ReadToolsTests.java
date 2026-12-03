package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.decision.CallFacts;
import app.keel.nutrition.FoodFinder;
import app.keel.shared.AccountId;
import app.keel.training.ExerciseCatalog;
import app.keel.training.Side;
import app.keel.training.TrainingLog;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/**
 * The coach's read tools (ADR-277 #4, K-1479): each reads through a module's open reader and gives the model the least it needs, as the
 * ADR's "Sağlayıcıya giden" column says — no date, no picture; search_food no nutrition. Their numbers are facts the reply may say
 * (ReplyValidatorTests).
 */
class ReadToolsTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final AccountId ME = new AccountId(UUID.fromString("00000000-0000-4000-8000-000000000001"));
    // A date anywhere in what a tool gives: none goes out.
    private static final java.util.regex.Pattern DATED = java.util.regex.Pattern.compile("\\d{4}-\\d{2}-\\d{2}");

    @SuppressWarnings("unchecked")
    private static Map<String, Object> read(String json) {
        return JSON.readValue(json, Map.class);
    }

    @Test
    void theWeekCallIsTheCallItsRulesAndNumbersHowSureAndTheWeeksCountsAndNoDateOrProfile() {
        WeekCallTool tool = new WeekCallTool(account -> Optional.of(ReplyValidatorTests.CUT));

        String told = tool.run(ME, "{}");

        assertThat(read(told)).containsOnlyKeys("call", "week");
        assertThat(read(told).get("call")).asInstanceOf(org.assertj.core.api.InstanceOfAssertFactories.MAP)
                .containsOnlyKeys("action", "reasons", "confidence").containsEntry("confidence", "MEDIUM");
        assertThat(told).contains("\"kcalPerDay\":-500", "\"kgPerWeek\":0.1", "\"weeks\":3", "\"planned\":4").doesNotContain("LOSE_FAT");
        assertThat(DATED.matcher(told).find()).isFalse();
    }

    @Test
    void noCallOrOneOnlyTheEngineTellsIsNoCall() {
        CallFacts untellable = new CallFacts(UUID.randomUUID(), LocalDate.of(2026, 10, 5), Map.of("type", "HOLD"), List.of(), "LOW",
                LocalDate.of(2026, 10, 12), null, "decision.hold", false, Map.of());

        assertThat(read(new WeekCallTool(account -> Optional.empty()).run(ME, "{}"))).containsEntry("call", null).hasSize(1);
        assertThat(read(new WeekCallTool(account -> Optional.of(untellable)).run(ME, "{}"))).containsEntry("call", null).hasSize(1);
    }

    @Test
    void aFoodSearchGivesIdsAndNamesOnlyAtMostTheCandidates() {
        List<String> asked = new ArrayList<>();
        FoodSearchTool tool = new FoodSearchTool((words, limit) -> {
            asked.add(words + "/" + limit);
            return List.of(new FoodFinder.FoodMatch("fdc:171077", "Chicken breast, roasted", "Brand"), new FoodFinder.FoodMatch("tr:pide", "Pide", null));
        }, 5);

        String told = tool.run(ME, "{\"query\":\"chicken\"}");

        assertThat(asked).containsExactly("chicken/5");
        assertThat(read(told)).containsOnlyKeys("foods");
        assertThat(JSON.readTree(told).get("foods")).allSatisfy(food -> assertThat(food.propertyNames()).containsExactlyInAnyOrder("id", "name"));
        assertThat(told).contains("Chicken breast, roasted", "tr:pide").doesNotContain("Brand", "kcal", "protein");
    }

    @Test
    void aFoodSearchWithoutAQueryFindsNothing() {
        FoodSearchTool tool = new FoodSearchTool((words, limit) -> {
            throw new AssertionError("not searched");
        }, 5);

        assertThat(read(tool.run(ME, "{\"query\":\" \"}"))).containsEntry("foods", List.of());
        assertThat(read(tool.run(ME, "{}"))).containsEntry("foods", List.of());
        assertThat(read(tool.run(ME, "not json"))).containsEntry("foods", List.of());
    }

    @Test
    void anExerciseIsItsAlternativesAndItsRecentSessionsSetsNewestFirstWithoutDates() {
        Instant monday = Instant.parse("2026-11-30T17:00:00Z");
        Instant thursday = Instant.parse("2026-12-03T17:00:00Z");
        List<TrainingLog.WorkSet> sets = List.of(
                new TrainingLog.WorkSet("bench_press", monday, ExerciseCatalog.Load.EXTERNAL, new BigDecimal("80"), 8, 2, Side.BOTH),
                new TrainingLog.WorkSet("bench_press", monday, ExerciseCatalog.Load.EXTERNAL, new BigDecimal("80"), 7, null, Side.BOTH),
                new TrainingLog.WorkSet("bench_press", thursday, ExerciseCatalog.Load.EXTERNAL, new BigDecimal("82.5"), 6, 1, Side.BOTH));
        ExerciseTool tool = new ExerciseTool(id -> id.equals("bench_press") ? Optional.of(new ExerciseTool.Move(ExerciseCatalog.Load.EXTERNAL,
                List.of("dumbbell_bench_press", "machine_chest_press"))) : Optional.empty(), (account, id) -> sets);

        String told = tool.run(ME, "{\"exerciseId\":\"bench_press\"}");

        assertThat(read(told)).containsOnlyKeys("exercise", "load", "alternatives", "sessions").containsEntry("exercise", "bench_press")
                .containsEntry("alternatives", List.of("dumbbell_bench_press", "machine_chest_press"));
        assertThat(read(told).get("sessions")).isEqualTo(List.of(List.of(Map.of("kg", 82.5, "reps", 6, "rir", 1)),
                List.of(Map.of("kg", 80, "reps", 8, "rir", 2), Map.of("kg", 80, "reps", 7))));
        assertThat(DATED.matcher(told).find()).isFalse();
        assertThat(told).doesNotContain("2026", "BOTH");
    }

    @Test
    void progressIsTheTrendWeightItsWeeksChangeAndTheStrongerLiftsWithoutDatesOrWeighIns() {
        ProgressTool tool = new ProgressTool(account -> Optional.of(new app.keel.measurement.WeeklyWeight.Trend(new BigDecimal("82.1"), new BigDecimal("-0.4"))),
                account -> new app.keel.training.TrainingReads.Strength(3, 5));

        String told = tool.run(ME, "{}");

        assertThat(read(told)).isEqualTo(Map.of("weight", Map.of("kgTrend", 82.1, "kgChangeOverWeek", -0.4),
                "strength", Map.of("strongerLifts", 3, "trackedLifts", 5)));
        assertThat(DATED.matcher(told).find()).isFalse();
        // Its numbers are facts in kg: "82.1 kg" and "0.4 kg" may be said, "82.1 kcal" not.
        CoachFacts facts = CoachFacts.of(ReplyValidatorTests.CUT).withResults(List.of(told));
        assertThat(facts.facts()).contains(new ReplyNumbers.Fact(new BigDecimal("82.1"), ReplyNumbers.Unit.KG),
                new ReplyNumbers.Fact(new BigDecimal("-0.4"), ReplyNumbers.Unit.KG));
    }

    @Test
    void noTrendYetIsNoWeightAndNoWeekBeforeIsNoChange() {
        assertThat(read(new ProgressTool(account -> Optional.empty(), account -> new app.keel.training.TrainingReads.Strength(0, 2)).run(ME, "{}")))
                .containsEntry("weight", null);
        assertThat(read(new ProgressTool(account -> Optional.of(new app.keel.measurement.WeeklyWeight.Trend(new BigDecimal("82.1"), null)),
                account -> new app.keel.training.TrainingReads.Strength(0, 2)).run(ME, "{}"))).containsEntry("weight", Map.of("kgTrend", 82.1));
    }

    @Test
    void todaysPlanIsEachMoveItsSetsRepsTargetAndSwapsAndNoProgramIsNone() {
        TodayPlanTool tool = new TodayPlanTool(account -> Optional.of(List.of(new app.keel.training.TrainingReads.PlannedMove("back_squat", 3, 5, 8, 2,
                new BigDecimal("100"), 6, List.of("leg_press")), new app.keel.training.TrainingReads.PlannedMove("plank", 2, 30, 60, 1, null, null, List.of()))));

        String told = tool.run(ME, "{}");

        assertThat(read(told)).isEqualTo(Map.of("moves", List.of(
                Map.of("exerciseId", "back_squat", "sets", 3, "repsMin", 5, "repsMax", 8, "targetRir", 2, "kgNext", 100, "repsNext", 6,
                        "swapOptions", List.of("leg_press")),
                Map.of("exerciseId", "plank", "sets", 2, "repsMin", 30, "repsMax", 60, "targetRir", 1, "swapOptions", List.of()))));
        assertThat(CoachFacts.of(ReplyValidatorTests.CUT).withResults(List.of(told)).facts())
                .contains(new ReplyNumbers.Fact(new BigDecimal("100"), ReplyNumbers.Unit.KG));
        assertThat(read(new TodayPlanTool(account -> Optional.empty()).run(ME, "{}"))).containsEntry("moves", null);
        assertThat(read(new TodayPlanTool(account -> Optional.of(List.of())).run(ME, "{}"))).containsEntry("moves", List.of());
    }

    @Test
    void theFoodDayIsTheTargetsWhatWasEatenAndWhatIsLeftInKcalAndGramsAndNoMeal() {
        FoodDayTool tool = new FoodDayTool(account -> Optional.of(new app.keel.nutrition.FoodDay.Today(2200, 1000, 1200, 150, 70, 80)));

        String told = tool.run(ME, "{}");

        assertThat(read(told)).isEqualTo(Map.of("today", Map.of("kcalTarget", 2200, "kcalEaten", 1000, "kcalLeft", 1200, "proteinGTarget", 150,
                "proteinGEaten", 70, "proteinGLeft", 80)));
        assertThat(CoachFacts.of(ReplyValidatorTests.CUT).withResults(List.of(told)).facts()).contains(
                new ReplyNumbers.Fact(new BigDecimal("1200"), ReplyNumbers.Unit.KCAL), new ReplyNumbers.Fact(new BigDecimal("80"), ReplyNumbers.Unit.GRAMS));
        assertThat(read(new FoodDayTool(account -> Optional.empty()).run(ME, "{}"))).containsEntry("today", null);
    }

    @Test
    void anExerciseNotInTheCatalogIsNone() {
        ExerciseTool tool = new ExerciseTool(id -> Optional.empty(), (account, id) -> {
            throw new AssertionError("not read");
        });

        assertThat(read(tool.run(ME, "{\"exerciseId\":\"my_odd_machine\"}"))).containsEntry("exercise", null).hasSize(1);
        assertThat(read(tool.run(ME, "{}"))).containsEntry("exercise", null).hasSize(1);
    }
}
