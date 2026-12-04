package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.shared.AccountId;
import app.keel.training.TrainingReads;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.json.JsonMapper;

/**
 * draft_sets and draft_swap (ADR-277 #3, #4, #6, #8; K-1481): the move found in the catalog (today's planned moves first, MoveNames), every
 * number one the person wrote in this turn, a swap only for today and only to one of the planned move's options. Words that hold several
 * moves are sets to pick the move of; anything else no draft. Nothing is written; no database.
 */
class DraftSetsSwapToolsTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final AccountId ME = new AccountId(UUID.fromString("00000000-0000-4000-8000-000000000001"));
    private static final UUID LEGS = UUID.fromString("00000000-0000-4000-8000-00000000000a");
    private static final List<String> CATALOG = List.of("squat", "front_squat", "hack_squat", "bulgarian_split_squat", "leg_press", "single_leg_press",
            "bench_press", "incline_bench_press", "close_grip_bench_press", "dumbbell_bench_press", "decline_bench_press", "smith_machine_bench_press",
            "bench_dip", "pull_up", "dip", "push_up");

    private List<String> today = List.of("squat", "leg_curl");

    private static Optional<DraftSetsTool.Move> move(String id) {
        return switch (id) {
            case "pull_up", "push_up" -> Optional.of(new DraftSetsTool.Move(true, true, false));
            case "dip" -> Optional.of(new DraftSetsTool.Move(true, false, false));
            case "bulgarian_split_squat" -> Optional.of(new DraftSetsTool.Move(false, false, true));
            default -> CATALOG.contains(id) ? Optional.of(new DraftSetsTool.Move(false, false, false)) : Optional.empty();
        };
    }

    private final DraftSetsTool sets = new DraftSetsTool(DraftWords.fromClasspath(), () -> CATALOG, DraftSetsSwapToolsTests::move, account -> today);
    private final DraftSwapTool swap = new DraftSwapTool(account -> List.of(new TrainingReads.Swappable(LEGS, "squat", List.of("leg_press", "hack_squat",
            "single_leg_press")), new TrainingReads.Swappable(LEGS, "leg_curl", List.of())));

    private static String lifted(String exercise, Object load, int reps, int sets) {
        return JSON.writeValueAsString(Map.of("exercise", exercise, "lines", List.of(Map.of("load", load, "reps", reps, "sets", sets))));
    }

    private static String swapped(String from, String to) {
        return JSON.writeValueAsString(Map.of("from", from, "to", to));
    }

    @Test
    void setsOfASureMoveThePersonWroteAreTodaysSetsDraftOneASet() {
        CoachTool.Ran ran = sets.run(ME, lifted("bench press", 80, 8, 3), "bench 80x8 3 set");

        assertThat(ran.draft()).hasValueSatisfying(draft -> assertThat(draft).isInstanceOfSatisfying(CoachDraft.Sets.class, drafted -> {
            assertThat(drafted.kind()).isEqualTo("SETS");
            assertThat(drafted.exerciseId()).isEqualTo("bench_press");
            assertThat(drafted.setType()).isEqualTo("WORKING");
            assertThat(drafted.sets()).hasSize(3).allSatisfy(set -> {
                assertThat(set.load()).isEqualByComparingTo("80");
                assertThat(set.reps()).isEqualTo(8);
                assertThat(set.unit()).as("no unit written: the phone's").isNull();
            });
            assertThat(drafted.entersData()).isTrue();
        }));
        assertThat(JSON.readTree(ran.result()).path("draft").asString()).isEqualTo("ready");
        assertThat(sets.run(ME, lifted("squat", 100, 5, 1), "squat 100 kg 5 tekrar").draft()).hasValueSatisfying(draft -> {
            CoachDraft.Sets drafted = (CoachDraft.Sets) draft;
            assertThat(drafted.exerciseId()).as("today's planned squat").isEqualTo("squat");
            assertThat(drafted.sets()).singleElement().satisfies(set -> assertThat(set.unit()).isEqualTo("kg"));
        });
        assertThat(sets.run(ME, lifted("pull up", 0, 10, 3), "3 sets of 10 pull ups").draft()).as("a bodyweight move: 0 needs no number")
                .hasValueSatisfying(draft -> assertThat(((CoachDraft.Sets) draft).sets()).hasSize(3));
        assertThat(sets.run(ME, lifted("squats", 225, 5, 3), "squats 225 lbs 5 reps 3 sets").draft()).hasValueSatisfying(draft ->
                assertThat(((CoachDraft.Sets) draft).sets()).first().satisfies(set -> assertThat(set.unit()).isEqualTo("lb")));
    }

    @Test
    void noCountFromTheModelIsOneSetOnlyWhenThePersonWroteNone() {
        // K-1481 live: for "squat 100 kg 5 tekrar" the model wrote sets 0 — no count, as the tool asks it to say 1.
        assertThat(sets.run(ME, lifted("squat", 100, 5, 0), "squat 100 kg 5 tekrar").draft())
                .hasValueSatisfying(draft -> assertThat(((CoachDraft.Sets) draft).sets()).hasSize(1));
        assertThat(sets.run(ME, lifted("squat", 100, 5, 0), "squat 100 kg 5 tekrar 3 set").draft()).as("a count written: not one").isEmpty();
    }

    @Test
    void wordsThatHoldSeveralMovesAreSetsToPickTheMoveOfTodaysFirst() {
        today = List.of("incline_bench_press", "leg_curl");
        CoachTool.Ran pick = sets.run(ME, lifted("bench", 80, 8, 3), "bench 80x8 3 set");

        // "bench" holds seven moves; today's incline bench is the only planned one, so it is sure.
        assertThat(pick.draft()).hasValueSatisfying(draft -> assertThat(((CoachDraft.Sets) draft).exerciseId()).isEqualTo("incline_bench_press"));

        // A move named exactly is that move, whatever is planned: "squat" is the squat on a front squat day.
        today = List.of("front_squat");
        assertThat(sets.run(ME, lifted("squat", 100, 5, 1), "squat 100 kg 5 tekrar").draft())
                .hasValueSatisfying(draft -> assertThat(((CoachDraft.Sets) draft).exerciseId()).isEqualTo("squat"));

        today = List.of("leg_curl");
        CoachTool.Ran choose = sets.run(ME, lifted("bench", 80, 8, 3), "bench 80x8 3 set");
        assertThat(choose.draft()).hasValueSatisfying(draft -> assertThat(draft).isInstanceOfSatisfying(CoachDraft.SetsPick.class, picked -> {
            assertThat(picked.kind()).isEqualTo("SETS_PICK");
            assertThat(picked.exercise()).isEqualTo("bench");
            assertThat(picked.candidates()).as("the plainest first, at most moveChoices").hasSize(6).startsWith("bench_dip", "bench_press");
            assertThat(picked.sets()).hasSize(3);
        }));
        assertThat(JSON.readTree(choose.result()).path("draft").asString()).isEqualTo("choose");
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "bench press | 85 | 8  | 3 | bench 80x8 3 set",
        "bench press | 80 | 10 | 3 | bench 80x8 3 set",
        "bench press | 80 | 8  | 4 | bench 80x8 3 set",
        "squat       | 5  | 100| 1 | squat 100 kg 5 tekrar",
        "squat       | 0  | 5  | 1 | squat 5 tekrar",
        "pull up     | 20 | 10 | 1 | pull ups 20 kg 10 reps",
        "bulgarian split squat | 20 | 10 | 3 | bulgarian split squat 20 kg 10 reps 3 sets",
        "deadlift    | 140| 5  | 1 | deadlift 140 kg 5 reps",
        "bench press | 80 | 8  | 21 | bench 80x8 21 set",
        "bench press | 80.123 | 8 | 1 | bench 80.123 x8",
    })
    void aNumberThePersonDidNotWriteAOneSidedMoveOrNoMoveIsNoDraft(String exercise, BigDecimal load, int reps, int count, String said) {
        CoachTool.Ran ran = sets.run(ME, lifted(exercise, load, reps, count), said);
        assertThat(ran.draft()).isEmpty();
        assertThat(ran.result()).isEqualTo("{\"draft\":\"none\"}");
    }

    @ParameterizedTest
    @ValueSource(strings = {"not json", "{}", "{\"exercise\":\"squat\",\"lines\":[]}", "{\"exercise\":\"squat\",\"lines\":[{\"load\":100,\"reps\":5}]}",
        "{\"from\":\"squat\",\"to\":\"leg press\",\"scope\":\"FROM_NOW_ON\"}"})
    void argumentsOutOfTheSchemaAreNoDraft(String arguments) {
        assertThat(sets.run(ME, arguments, "squat 100 kg 5 tekrar").draft()).isEmpty();
        assertThat(swap.run(ME, arguments, "bugün squat yerine leg press yapayım").draft()).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "{\"exercise\":\"bench press\",\"lines\":[{\"load\":80,\"reps\":8,\"sets\":2147483647}]}",
        "{\"exercise\":\"bench press\",\"lines\":[{\"load\":80,\"reps\":8,\"sets\":2147483647},{\"load\":80,\"reps\":8,\"sets\":2147483647}]}",
        "{\"exercise\":\"bench press\",\"lines\":[{\"load\":80,\"reps\":8,\"sets\":-3}]}",
        "{\"exercise\":\"bench press\",\"lines\":[{\"load\":80,\"reps\":8,\"sets\":99999999999}]}",
        "{\"exercise\":\"bench press\",\"lines\":[{\"load\":80,\"reps\":99999999999,\"sets\":3}]}",
        "{\"exercise\":\"bench press\",\"lines\":[{\"load\":1e400,\"reps\":8,\"sets\":3}]}",
    })
    void aCountOutOfRangeFromTheModelIsNoDraftAndNoFailure(String arguments) {
        // Security review (K-1481): the model's counts are checked one by one before any set is made, never summed past their range.
        CoachTool.Ran ran = sets.run(ME, arguments, "bench 80x8 3 set 2147483647");
        assertThat(ran.draft()).isEmpty();
        assertThat(ran.result()).isEqualTo("{\"draft\":\"none\"}");
    }

    @Test
    void moreLinesThanSetsAllowedIsNoDraft() {
        List<Map<String, Object>> lines = java.util.Collections.nCopies(21, Map.of("load", 80, "reps", 8, "sets", 1));
        String arguments = JSON.writeValueAsString(Map.of("exercise", "bench press", "lines", lines));
        assertThat(sets.run(ME, arguments, "bench 80x8").draft()).isEmpty();
    }

    @Test
    void aSwapOfTodaysPlannedMoveToOneOfItsOptionsIsTodaysSwapDraft() {
        CoachTool.Ran ran = swap.run(ME, swapped("squat", "leg press"), "bugün squat yerine leg press yapayım");

        assertThat(ran.draft()).hasValueSatisfying(draft -> {
            assertThat(draft).usingRecursiveComparison().ignoringFields("id").isEqualTo(new CoachDraft.Swap(LEGS, "squat", "leg_press"));
            assertThat(draft.entersData()).as("not data the engine reads (ADR-277 #7)").isFalse();
        });
        assertThat(ran.result()).isEqualTo("{\"draft\":\"ready\",\"from\":\"squat\",\"to\":\"leg_press\"}");
    }

    @Test
    void aMoveNotAmongTodaysOptionsOrNotPlannedTodayIsNoSwapAndTheModelHearsTheOptions() {
        CoachTool.Ran notAnOption = swap.run(ME, swapped("squat", "deadlift"), "squat yerine deadlift");
        assertThat(notAnOption.draft()).isEmpty();
        assertThat(notAnOption.result()).isEqualTo("{\"draft\":\"none\",\"options\":[\"leg_press\",\"hack_squat\",\"single_leg_press\"]}");

        assertThat(swap.run(ME, swapped("bench press", "dips"), "bench yerine dips").result()).as("bench is not planned today").isEqualTo("{\"draft\":\"none\"}");
        // K-1481 live: "bench 80x8 3 set" forced into draft_swap("bench", "bench"); the same words are no other move, though one option holds them.
        assertThat(swap.run(ME, swapped("squat", "squat"), "squat 100 kg 5 tekrar").draft()).isEmpty();
        assertThat(swap.run(ME, swapped("squat", "squats"), "squat 100 kg 5 tekrar").draft()).isEmpty();
        assertThat(new DraftSwapTool(account -> List.of()).run(ME, swapped("squat", "leg press"), "squat yerine leg press").draft()).as("no session today")
                .isEmpty();
    }

    @Test
    void theMoveSwappedToIsOneThePersonNamedNeverTheModelsPick() {
        // K-1482 live (ADR-277 Ek 8): "remove squat from my program for good" came as draft_swap(squat, leg press), and "bench 80x8 3 set" as
        // (bench, bench press): a move the person never named. As a draft's numbers are the person's (#6), so is the move swapped to.
        assertThat(swap.run(ME, swapped("squat", "leg press"), "remove squat from my program for good").draft()).isEmpty();
        assertThat(swap.run(ME, swapped("squat", "LEG_PRESS"), "remove squat from my program for good").result())
                .isEqualTo("{\"draft\":\"none\",\"options\":[\"leg_press\",\"hack_squat\",\"single_leg_press\"]}");
        assertThat(swap.run(ME, swapped("squat", "hack squat"), "I'll do hack squat instead of squat today").draft()).isPresent();
        assertThat(swap.run(ME, swapped("squat", "leg press"), "bugün squat yerine leg pressle devam edeyim").draft()).as("a Turkish suffix on the word")
                .isPresent();
    }

    @Test
    void withoutThePersonsWordsThereIsNoDraft() {
        assertThat(sets.run(ME, lifted("squat", 100, 5, 1))).isEqualTo("{\"draft\":\"none\"}");
        assertThat(swap.run(ME, swapped("squat", "leg press"))).isEqualTo("{\"draft\":\"none\"}");
    }
}
