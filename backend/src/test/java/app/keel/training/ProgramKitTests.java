package app.keel.training;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.tuple;

import app.keel.engine.ParameterKey;
import app.keel.engine.Parameters;
import app.keel.engine.RepositoryParameters;
import app.keel.engine.Sex;
import java.io.IOException;
import java.time.DayOfWeek;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.json.JsonMapper;

/**
 * A program for dumbbells at home, with a bench or without one (K-1583, ADR-289): no move that needs anything else, for every number
 * of days and wherever a move can come from later (an added day, a swap, the review), and the coaching limits a full gym's program keeps.
 */
class ProgramKitTests {

    private static final Parameters P = RepositoryParameters.forSex(Sex.MALE);
    /** What dumbbells, the floor, a chair and a stair are enough for, written out: a move that joins it is a decision, not a side effect. */
    private static final Set<String> AT_HOME = Set.of("push_up", "diamond_push_up", "dumbbell_shoulder_press", "arnold_press", "front_raise",
            "lateral_raise", "rear_delt_fly", "dumbbell_row", "dumbbell_shrug", "dumbbell_curl", "concentration_curl", "hammer_curl",
            "dumbbell_overhead_triceps_extension", "triceps_kickback", "goblet_squat", "reverse_lunge", "split_squat", "dumbbell_lunge",
            "walking_lunge", "dumbbell_romanian_deadlift", "single_leg_romanian_deadlift", "single_leg_calf_raise", "crunch", "reverse_crunch",
            "lying_leg_raise", "v_up", "side_bend", "russian_twist", "bicycle_crunch");
    /** What a flat bench adds to them, written out: none of these needs it tilted. */
    private static final Set<String> ON_A_BENCH = Set.of("dumbbell_bench_press", "dumbbell_fly", "dumbbell_pullover", "decline_push_up",
            "incline_push_up", "one_arm_dumbbell_row", "bench_dip", "bulgarian_split_squat");
    private static final Map<ProgramEquipment, Set<String>> MOVES = Map.of(ProgramEquipment.DUMBBELLS, AT_HOME,
            ProgramEquipment.DUMBBELLS_AND_BENCH, Stream.concat(AT_HOME.stream(), ON_A_BENCH.stream()).collect(Collectors.toSet()),
            ProgramEquipment.BODYWEIGHT, Set.of("push_up", "diamond_push_up", "bodyweight_squat", "bodyweight_walking_lunge", "bodyweight_glute_bridge",
                    "single_leg_glute_bridge", "hamstring_slide", "bodyweight_calf_raise", "reverse_crunch", "lying_leg_raise", "v_up", "crunch",
                    "bicycle_crunch", "russian_twist"));
    private static ExerciseCatalog catalog;
    private static ProgramTemplates templates;

    /** Every kit with every number of days. */
    static Stream<Arguments> kitsAndDays() {
        return kitsAndDays(7);
    }

    /** The kits whose program is the gym's with other moves; the bodyweight one is its own. */
    static Stream<Arguments> kitsFromTheGymsProgramAndDays() {
        return kitsAndDays().filter(kitAndDays -> kitAndDays.get()[0] != ProgramEquipment.BODYWEIGHT);
    }

    /** Seven days leave none to add. */
    static Stream<Arguments> kitsAndDaysWithOneFree() {
        return kitsAndDays(6);
    }

    private static Stream<Arguments> kitsAndDays(int most) {
        return MOVES.keySet().stream().sorted().flatMap(kit -> IntStream.rangeClosed(1, most).mapToObj(days -> Arguments.of(kit, days)));
    }

    @Test
    void everyKitIsTestedHere() {
        assertThat(MOVES.keySet()).isEqualTo(EnumSet.complementOf(EnumSet.of(ProgramEquipment.FULL_GYM)));
        assertThat(ON_A_BENCH).doesNotContainAnyElementsOf(AT_HOME);
    }

    @BeforeAll
    static void load() throws IOException {
        catalog = ExerciseCatalogTestData.catalog();
        templates = ProgramTemplates.of(ProgramTemplateTests.files(), catalog).withKits(catalog, P);
    }

    @ParameterizedTest
    @MethodSource("kitsAndDays")
    void noMoveNeedsAnythingElse(ProgramEquipment kit, int days) {
        List<ProgramTemplates.Day> home = templates.with(kit).forDays(days).orElseThrow();

        assertThat(home).hasSize(days).allSatisfy(day -> {
            assertThat(day.exercises()).extracting(ProgramTemplates.Slot::exerciseId).isSubsetOf(MOVES.get(kit)).doesNotHaveDuplicates();
            assertThat(day.exercises()).as(day.key()).hasSizeGreaterThanOrEqualTo(2);
        });
    }

    /** The same days with the same names, and each muscle the gym's program trains, but the lats (a row stands in) and the glutes. */
    @ParameterizedTest
    @MethodSource("kitsFromTheGymsProgramAndDays")
    void onlyTheLatsAndTheGlutesHaveNoMoveOfTheirOwn(ProgramEquipment kit, int days) {
        List<ProgramTemplates.Day> gym = templates.forDays(days).orElseThrow();
        List<ProgramTemplates.Day> home = templates.with(kit).forDays(days).orElseThrow();

        assertThat(home).extracting(ProgramTemplates.Day::key).isEqualTo(gym.stream().map(ProgramTemplates.Day::key).toList());
        Set<String> trained = new java.util.TreeSet<>(week(gym).keySet());
        trained.removeAll(Set.of("lats", "glutes"));
        assertThat(week(home).keySet()).isEqualTo(trained);
    }

    @ParameterizedTest
    @MethodSource("kitsAndDays")
    void theCoachingLimitsHoldAsInAGym(ProgramEquipment kit, int days) {
        List<ProgramTemplates.Day> home = templates.with(kit).forDays(days).orElseThrow();
        Map<String, Integer> daysTrained = new TreeMap<>();
        for (ProgramTemplates.Day day : home) {
            Map<String, Integer> session = week(List.of(day));
            assertThat(session).as(day.key()).allSatisfy((muscle, sets) -> assertThat(sets).as(muscle)
                    .isLessThanOrEqualTo(P.wholeNumber(ParameterKey.SETS_PER_SESSION_PER_MUSCLE_MAX)));
            session.keySet().forEach(muscle -> daysTrained.merge(muscle, 1, Integer::sum));
        }
        Map<String, Integer> week = week(home);
        int arms = days >= 2 ? P.wholeNumber(ParameterKey.ARM_WEEKLY_SETS_MIN) : P.wholeNumber(ParameterKey.WEEKLY_SETS_MIN);
        assertThat(week).allSatisfy((muscle, sets) -> assertThat(sets).as(muscle)
                .isBetween(catalog.armMuscles().contains(muscle) ? arms : P.wholeNumber(ParameterKey.WEEKLY_SETS_MIN),
                        P.wholeNumber(ParameterKey.WEEKLY_SETS_PER_MUSCLE)));
        if (days >= 4) {
            int split = P.wholeNumber(ParameterKey.SETS_PER_SESSION_PER_MUSCLE_MIN) * P.wholeNumber(ParameterKey.FREQUENCY_PER_MUSCLE_PER_WEEK);
            week.forEach((muscle, sets) -> assertThat(sets < split
                    || daysTrained.get(muscle) >= P.wholeNumber(ParameterKey.FREQUENCY_PER_MUSCLE_PER_WEEK)).as(muscle + " days").isTrue());
        }
        assertThat(ProgramReviews.suggestions(stored(kit, days), catalog, P)).as("its own review").isEmpty();
    }

    /** K-1593: the same muscles whatever the days, legs among them; the ones without a move are known, not forgotten. */
    @ParameterizedTest
    @ValueSource(ints = {1, 2, 3, 4, 5, 6, 7})
    void withNoEquipmentTheProgramTrainsWhatTheBodyAloneCan(int days) {
        Set<String> trained = week(templates.with(ProgramEquipment.BODYWEIGHT).forDays(days).orElseThrow()).keySet();
        assertThat(trained).contains("chest", "quads", "glutes", "hamstrings", "calves", "abs");
        assertThat(trained.contains("triceps")).as("triceps: not in one day, as in a gym").isEqualTo(days >= 2);
        assertThat(trained).doesNotContain("lats", "upper_back", "biceps", "front_delts", "side_delts", "rear_delts");
    }

    /** H14 B2: a move whose load cannot grow climbs to rep_range_bodyweight_max; one that takes a load keeps its kind's range. */
    @Test
    void repsClimbFurtherWhereTheLoadCannot() {
        assertThat(stored(ProgramEquipment.BODYWEIGHT, 4).days()).flatExtracting(ProgramStore.Day::exercises).extracting("exerciseId", "repMin", "repMax")
                .contains(tuple("push_up", 6, 25), tuple("bodyweight_squat", 6, 25), tuple("hamstring_slide", 8, 25))
                .allSatisfy(planned -> assertThat(planned.toList().get(2)).isEqualTo(25));
        assertThat(stored(ProgramEquipment.DUMBBELLS, 4).days()).flatExtracting(ProgramStore.Day::exercises).extracting("exerciseId", "repMin", "repMax")
                .contains(tuple("push_up", 6, 25), tuple("dumbbell_row", 6, 10), tuple("lateral_raise", 8, 12));
    }

    /** One day written out, so what the rule does can be read: Monday of four days. */
    @Test
    void aGymDayAtHome() {
        assertThat(templates.with(ProgramEquipment.DUMBBELLS).forDays(4).orElseThrow().getFirst().exercises()).containsExactly(
                new ProgramTemplates.Slot("push_up", 3), // bench press
                new ProgramTemplates.Slot("dumbbell_row", 5), // lat pulldown 3, and the seated row's 2: the kit has one row
                new ProgramTemplates.Slot("dumbbell_shoulder_press", 2), // kept
                new ProgramTemplates.Slot("lateral_raise", 3), // kept
                new ProgramTemplates.Slot("rear_delt_fly", 2), // reverse pec deck
                new ProgramTemplates.Slot("dumbbell_curl", 3), // barbell curl
                new ProgramTemplates.Slot("dumbbell_overhead_triceps_extension", 3)); // pushdown
    }

    /** The same Monday with a bench: a press on it, and the second row that keeps the back's sets on two moves. */
    @Test
    void theSameDayWithABench() {
        assertThat(templates.with(ProgramEquipment.DUMBBELLS_AND_BENCH).forDays(4).orElseThrow().getFirst().exercises()).containsExactly(
                new ProgramTemplates.Slot("dumbbell_bench_press", 3), // bench press
                new ProgramTemplates.Slot("one_arm_dumbbell_row", 3), // lat pulldown
                new ProgramTemplates.Slot("dumbbell_row", 2), // seated row
                new ProgramTemplates.Slot("dumbbell_shoulder_press", 2), // kept
                new ProgramTemplates.Slot("lateral_raise", 3), // kept
                new ProgramTemplates.Slot("rear_delt_fly", 2), // reverse pec deck
                new ProgramTemplates.Slot("dumbbell_curl", 3), // barbell curl
                new ProgramTemplates.Slot("dumbbell_overhead_triceps_extension", 3)); // pushdown
        // Thursday's cable fly is a fly on the bench, and its incline press the flat one: nobody said the bench tilts.
        assertThat(templates.with(ProgramEquipment.DUMBBELLS_AND_BENCH).forDays(4).orElseThrow().get(2).exercises()).startsWith(
                new ProgramTemplates.Slot("dumbbell_bench_press", 3), new ProgramTemplates.Slot("dumbbell_fly", 2));
    }

    @Test
    void aFullGymAndNothingSaidAreTodaysProgram() {
        for (int days = 1; days <= 7; days++) {
            assertThat(templates.with(null).forDays(days)).isEqualTo(templates.forDays(days));
            assertThat(templates.with(ProgramEquipment.FULL_GYM).forDays(days)).isEqualTo(templates.forDays(days));
        }
        assertThat(catalog.topUps(null)).isEqualTo(catalog.offered()).isEqualTo(catalog.topUps(ProgramEquipment.FULL_GYM));
    }

    @ParameterizedTest
    @MethodSource("kitsAndDaysWithOneFree")
    void anAddedDayKeepsToTheEquipment(ProgramEquipment kit, int days) {
        ProgramTemplates home = templates.with(kit);
        for (boolean replan : new boolean[] {true, false}) {
            List<ProgramStore.Day> after = ProgramDayAdds.added(stored(kit, days), DayOfWeek.of(days + 1), home, catalog, P, 8, Optional.empty(), replan)
                    .orElseThrow();
            assertThat(after).hasSize(days + 1).flatExtracting(ProgramStore.Day::exercises).extracting("exerciseId").isSubsetOf(MOVES.get(kit));
        }
        assertThat(ProgramDayAdds.asGenerated(stored(kit, days), home, catalog, P)).isTrue();
    }

    @Test
    void aSwapKeepsToTheEquipment() {
        assertThat(SwapOptions.of("goblet_squat", List.of("goblet_squat"), catalog, Optional.empty(), true, ProgramEquipment.DUMBBELLS))
                .containsExactlyInAnyOrder("reverse_lunge", "split_squat", "dumbbell_lunge", "walking_lunge");
        assertThat(SwapOptions.of("goblet_squat", List.of("goblet_squat"), catalog, Optional.empty(), true, null))
                .isEqualTo(SwapOptions.of("goblet_squat", List.of("goblet_squat"), catalog, Optional.empty(), true)).contains("squat");
        MOVES.forEach((kit, moves) -> moves.forEach(move -> assertThat(SwapOptions.of(move, List.of(), catalog, Optional.empty(), true, kit))
                .as(kit + " " + move).isSubsetOf(moves)));
    }

    /** The review adds a move the person can do, and suggests none where the kit has none: quads get no leg extension. */
    @Test
    void theReviewTopsUpWithinTheEquipment() {
        MOVES.forEach((kit, moves) -> assertThat(catalog.topUps(kit)).as("%s", kit).extracting(ExerciseCatalog.Exercise::id)
                .containsExactlyInAnyOrderElementsOf(moves));
        ProgramStore.Program program = stored(ProgramEquipment.DUMBBELLS, 4);
        Set<String> cut = Set.of("dumbbell_shoulder_press", "goblet_squat", "reverse_lunge");
        ProgramStore.Program fewer = program.withDays(program.days().stream().map(day -> new ProgramStore.Day(day.id(), day.nameKey(), day.name(),
                day.weekday(), day.exercises().stream().map(move -> cut.contains(move.exerciseId()) ? move.withSets(1) : move).toList())).toList());

        List<String> picks = ProgramReviews.suggestions(fewer, catalog, P).stream().map(ProgramReviews.Suggestion::id).toList();
        ProgramStore.Program after = ProgramReviews.apply(fewer, picks, catalog, P).program();

        assertThat(picks).containsExactly("TOO_FEW_SETS:front_delts");
        assertThat(after.equipment()).isEqualTo(ProgramEquipment.DUMBBELLS);
        assertThat(after.days()).flatExtracting(ProgramStore.Day::exercises).extracting("exerciseId").contains("front_raise").isSubsetOf(AT_HOME);
        // The same program in a gym: the quads get the leg extension.
        ProgramStore.Program inGym = new ProgramStore.Program(fewer.id(), fewer.source(), fewer.days());
        assertThat(ProgramReviews.apply(inGym, List.of("TOO_FEW_SETS:quads"), catalog, P).program().days())
                .flatExtracting(ProgramStore.Day::exercises).extracting("exerciseId").contains("leg_extension");
    }

    /** A move the review adds has the range the generator gives it, so the stored program and the engine's diff agree when it is applied. */
    @Test
    void theReviewAddsABodyweightMoveWithItsOwnRange() {
        ProgramStore.Program program = stored(ProgramEquipment.BODYWEIGHT, 4);
        Map<String, Integer> cut = Map.of("reverse_crunch", 2, "lying_leg_raise", 1);
        ProgramStore.Program fewer = program.withDays(program.days().stream().map(day -> new ProgramStore.Day(day.id(), day.nameKey(), day.name(),
                day.weekday(), day.exercises().stream().map(move -> move.withSets(cut.getOrDefault(move.exerciseId(), move.sets()))).toList())).toList());

        ProgramStore.Program after = ProgramReviews.apply(fewer, List.of("TOO_FEW_SETS:abs"), catalog, P).program();

        assertThat(after.days()).flatExtracting(ProgramStore.Day::exercises).filteredOn(move -> catalog.find(move.exerciseId()).orElseThrow()
                .muscles().getFirst().equals("abs")).hasSize(3).extracting("repMin", "repMax").containsOnly(tuple(8, 25));
    }

    /** A push-up's 6-25 on a dumbbell press would hold its load back until 25 reps; taken back, the push-up has its own again. */
    @Test
    void aSwapBetweenTheBodyAndALoadTakesTheNewMovesRange() {
        ProgramStore.PlannedExercise pushUp = new ProgramStore.PlannedExercise("push_up", 3, 6, 25, 1);
        ProgramEquipment kit = ProgramEquipment.DUMBBELLS_AND_BENCH;

        ProgramStore.PlannedExercise press = ProgramGenerator.inPlaceOf(pushUp, "dumbbell_bench_press", kit, catalog, P);
        assertThat(press).isEqualTo(new ProgramStore.PlannedExercise("dumbbell_bench_press", 3, 6, 10, 1));
        assertThat(ProgramGenerator.inPlaceOf(press, "push_up", kit, catalog, P)).isEqualTo(pushUp);
        // A range the user set stays, and so does every range in a gym's program.
        assertThat(ProgramGenerator.inPlaceOf(new ProgramStore.PlannedExercise("push_up", 5, 5, 5, 1), "dumbbell_bench_press", kit, catalog, P))
                .isEqualTo(new ProgramStore.PlannedExercise("dumbbell_bench_press", 5, 5, 5, 1));
        assertThat(ProgramGenerator.inPlaceOf(new ProgramStore.PlannedExercise("bench_press", 3, 6, 10, 1), "push_up", null, catalog, P))
                .isEqualTo(new ProgramStore.PlannedExercise("push_up", 3, 6, 10, 1));
    }

    /** The change log keeps programs as JSON and an undo replays on them (ReviewChangeStore): the equipment comes back, and one logged before has none. */
    @Test
    void theEquipmentSurvivesTheChangeLog() {
        JsonMapper json = JsonMapper.builder().build();
        ProgramStore.Program program = stored(ProgramEquipment.DUMBBELLS, 3);
        String logged = json.writeValueAsString(program);

        assertThat(json.readValue(logged, ProgramStore.Program.class)).isEqualTo(program);
        assertThat(json.readValue(logged.replace(",\"equipment\":\"DUMBBELLS\"", ""), ProgramStore.Program.class))
                .isEqualTo(new ProgramStore.Program(program.id(), program.source(), program.days()));
    }

    @Test
    void aKitThatIsWrongStopsTheApplication() throws IOException {
        for (Map<String, List<String>> wrong : List.of(Map.of("chest", List.of("underwater_press")), Map.of("lats", List.of("push_up")),
                Map.of("chest", List.of("bench_press")), Map.of("chest", List.of("push_up", "push_up")))) {
            assertThatIllegalArgumentException().as("%s", wrong).isThrownBy(() -> ExerciseCatalogTestData.catalogWith(Map.of("dumbbells", wrong)));
        }
        assertThatIllegalArgumentException().isThrownBy(() -> ExerciseCatalogTestData.catalogWith(Map.of("full_gym", Map.of())));
        ExerciseCatalog chestOnly = ExerciseCatalogTestData.catalogWith(Map.of("dumbbells", Map.of("chest", List.of("push_up"))));
        ProgramTemplates gym = ProgramTemplates.of(ProgramTemplateTests.files(), chestOnly);
        assertThatIllegalArgumentException().as("no move for a leg day").isThrownBy(() -> gym.withKits(chestOnly, P));

        Map<String, Object> files = ProgramTemplateTests.files();
        files.put("trampoline-1-days.yaml", files.get("1-days.yaml"));
        assertThatIllegalArgumentException().isThrownBy(() -> ProgramTemplates.of(files, catalog)).withMessageContaining("trampoline is not a kit");
        files.remove("trampoline-1-days.yaml");
        files.put("bodyweight-1-days.yaml", files.get("1-days.yaml"));
        assertThatIllegalArgumentException().as("a gym's day").isThrownBy(() -> ProgramTemplates.of(files, catalog).withKits(catalog, P))
                .withMessageContaining("is not in the kit BODYWEIGHT");
        files.remove("bodyweight-1-days.yaml");
        assertThatIllegalArgumentException().as("a missing number of days").isThrownBy(() -> ProgramTemplates.of(files, catalog).withKits(catalog, P))
                .withMessageContaining("same numbers of days");
    }

    private static Map<String, Integer> week(List<ProgramTemplates.Day> days) {
        Map<String, Integer> sets = new TreeMap<>();
        days.forEach(day -> day.exercises().forEach(slot -> sets.merge(catalog.find(slot.exerciseId()).orElseThrow().muscles().getFirst(), slot.sets(),
                Integer::sum)));
        return sets;
    }

    private static ProgramStore.Program stored(ProgramEquipment kit, int days) {
        Set<DayOfWeek> weekdays = EnumSet.copyOf(List.of(DayOfWeek.values()).subList(0, days));
        return new ProgramStore.Program(UUID.randomUUID(), ProgramStore.Source.GENERATED,
                ProgramGenerator.generate(weekdays, templates.with(kit), catalog, P).stream()
                        .map(day -> new ProgramStore.Day(UUID.randomUUID(), day.nameKey(), null, day.weekday(), day.exercises().stream()
                                .map(move -> new ProgramStore.PlannedExercise(move.exerciseId(), move.sets(), move.reps().min(), move.reps().max(),
                                        move.targetRir())).toList())).toList(), kit);
    }
}
