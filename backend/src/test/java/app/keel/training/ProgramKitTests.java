package app.keel.training;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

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
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.json.JsonMapper;

/**
 * A program for dumbbells at home (K-1583, ADR-289): no move that needs anything else, for every number of days and wherever a move
 * can come from later (an added day, a swap, the review), and the coaching limits a full gym's program keeps.
 */
class ProgramKitTests {

    private static final Parameters P = RepositoryParameters.forSex(Sex.MALE);
    /** What dumbbells, the floor, a chair and a stair are enough for, written out: a move that joins it is a decision, not a side effect. */
    private static final Set<String> AT_HOME = Set.of("push_up", "diamond_push_up", "dumbbell_shoulder_press", "arnold_press", "front_raise",
            "lateral_raise", "rear_delt_fly", "dumbbell_row", "dumbbell_shrug", "dumbbell_curl", "concentration_curl", "hammer_curl",
            "dumbbell_overhead_triceps_extension", "triceps_kickback", "goblet_squat", "reverse_lunge", "split_squat", "dumbbell_lunge",
            "walking_lunge", "dumbbell_romanian_deadlift", "single_leg_romanian_deadlift", "single_leg_calf_raise", "crunch", "reverse_crunch",
            "lying_leg_raise", "v_up", "side_bend", "russian_twist", "bicycle_crunch");
    private static ExerciseCatalog catalog;
    private static ProgramTemplates templates;

    @BeforeAll
    static void load() throws IOException {
        catalog = ExerciseCatalogTestData.catalog();
        templates = ProgramTemplates.of(ProgramTemplateTests.files(), catalog).withKits(catalog, P);
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 2, 3, 4, 5, 6, 7})
    void noMoveNeedsAnythingElse(int days) {
        List<ProgramTemplates.Day> home = templates.with(ProgramEquipment.DUMBBELLS).forDays(days).orElseThrow();

        assertThat(home).hasSize(days).allSatisfy(day -> {
            assertThat(day.exercises()).extracting(ProgramTemplates.Slot::exerciseId).isSubsetOf(AT_HOME).doesNotHaveDuplicates();
            assertThat(day.exercises()).as(day.key()).hasSizeGreaterThanOrEqualTo(2);
        });
    }

    /** The same days with the same names, and each muscle the gym's program trains, but the lats (a row stands in) and the glutes. */
    @ParameterizedTest
    @ValueSource(ints = {1, 2, 3, 4, 5, 6, 7})
    void onlyTheLatsAndTheGlutesHaveNoMoveOfTheirOwn(int days) {
        List<ProgramTemplates.Day> gym = templates.forDays(days).orElseThrow();
        List<ProgramTemplates.Day> home = templates.with(ProgramEquipment.DUMBBELLS).forDays(days).orElseThrow();

        assertThat(home).extracting(ProgramTemplates.Day::key).isEqualTo(gym.stream().map(ProgramTemplates.Day::key).toList());
        Set<String> trained = new java.util.TreeSet<>(week(gym).keySet());
        trained.removeAll(Set.of("lats", "glutes"));
        assertThat(week(home).keySet()).isEqualTo(trained);
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 2, 3, 4, 5, 6, 7})
    void theCoachingLimitsHoldAsInAGym(int days) {
        List<ProgramTemplates.Day> home = templates.with(ProgramEquipment.DUMBBELLS).forDays(days).orElseThrow();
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
        assertThat(ProgramReviews.suggestions(stored(days), catalog, P)).as("its own review").isEmpty();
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

    @Test
    void aFullGymAndNothingSaidAreTodaysProgram() {
        for (int days = 1; days <= 7; days++) {
            assertThat(templates.with(null).forDays(days)).isEqualTo(templates.forDays(days));
            assertThat(templates.with(ProgramEquipment.FULL_GYM).forDays(days)).isEqualTo(templates.forDays(days));
        }
        assertThat(catalog.topUps(null)).isEqualTo(catalog.offered()).isEqualTo(catalog.topUps(ProgramEquipment.FULL_GYM));
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 2, 3, 4, 5, 6})
    void anAddedDayKeepsToTheEquipment(int days) {
        ProgramTemplates home = templates.with(ProgramEquipment.DUMBBELLS);
        for (boolean replan : new boolean[] {true, false}) {
            List<ProgramStore.Day> after = ProgramDayAdds.added(stored(days), DayOfWeek.of(days + 1), home, catalog, P, 8, Optional.empty(), replan)
                    .orElseThrow();
            assertThat(after).hasSize(days + 1).flatExtracting(ProgramStore.Day::exercises).extracting("exerciseId").isSubsetOf(AT_HOME);
        }
        assertThat(ProgramDayAdds.asGenerated(stored(days), home, catalog, P)).isTrue();
    }

    @Test
    void aSwapKeepsToTheEquipment() {
        assertThat(SwapOptions.of("goblet_squat", List.of("goblet_squat"), catalog, Optional.empty(), true, ProgramEquipment.DUMBBELLS))
                .containsExactlyInAnyOrder("reverse_lunge", "split_squat", "dumbbell_lunge", "walking_lunge");
        assertThat(SwapOptions.of("goblet_squat", List.of("goblet_squat"), catalog, Optional.empty(), true, null))
                .isEqualTo(SwapOptions.of("goblet_squat", List.of("goblet_squat"), catalog, Optional.empty(), true)).contains("squat");
        for (String move : AT_HOME) {
            assertThat(SwapOptions.of(move, List.of(), catalog, Optional.empty(), true, ProgramEquipment.DUMBBELLS)).as(move).isSubsetOf(AT_HOME);
        }
    }

    /** The review adds a move the person can do, and suggests none where the kit has none: quads get no leg extension. */
    @Test
    void theReviewTopsUpWithinTheEquipment() {
        assertThat(catalog.topUps(ProgramEquipment.DUMBBELLS)).extracting(ExerciseCatalog.Exercise::id).containsExactlyInAnyOrderElementsOf(AT_HOME);
        ProgramStore.Program program = stored(4);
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

    /** The change log keeps programs as JSON and an undo replays on them (ReviewChangeStore): the equipment comes back, and one logged before has none. */
    @Test
    void theEquipmentSurvivesTheChangeLog() {
        JsonMapper json = JsonMapper.builder().build();
        ProgramStore.Program program = stored(3);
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
    }

    private static Map<String, Integer> week(List<ProgramTemplates.Day> days) {
        Map<String, Integer> sets = new TreeMap<>();
        days.forEach(day -> day.exercises().forEach(slot -> sets.merge(catalog.find(slot.exerciseId()).orElseThrow().muscles().getFirst(), slot.sets(),
                Integer::sum)));
        return sets;
    }

    private static ProgramStore.Program stored(int days) {
        Set<DayOfWeek> weekdays = EnumSet.copyOf(List.of(DayOfWeek.values()).subList(0, days));
        return new ProgramStore.Program(UUID.randomUUID(), ProgramStore.Source.GENERATED,
                ProgramGenerator.generate(weekdays, templates.with(ProgramEquipment.DUMBBELLS), catalog, P).stream()
                        .map(day -> new ProgramStore.Day(UUID.randomUUID(), day.nameKey(), null, day.weekday(), day.exercises().stream()
                                .map(move -> new ProgramStore.PlannedExercise(move.exerciseId(), move.sets(), move.reps().min(), move.reps().max(),
                                        move.targetRir())).toList())).toList(), ProgramEquipment.DUMBBELLS);
    }
}
