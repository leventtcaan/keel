package app.keel.training;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/**
 * The moves a move can be swapped for (K-964, ADR-073 #6): the catalog's alternatives, then the moves of the same primary
 * muscle and kind (G6 K-35), each one the user's gym has the equipment for (ADR-032), none already on the day. On the
 * repository's catalog.
 */
class SwapOptionsTests {

    private static ExerciseCatalog catalog;

    @BeforeAll
    static void catalog() throws IOException {
        catalog = ExerciseCatalogTestData.catalog();
    }

    @Test
    void withoutAGymTheAlternativesThenTheSameMuscleAndKind() {
        assertThat(founding(SwapOptions.of("squat", List.of("squat"), catalog, Optional.empty()))).containsExactly("hack_squat", "leg_press", "bulgarian_split_squat");
        assertThat(founding(SwapOptions.of("bench_press", List.of("bench_press"), catalog, Optional.empty())))
                .containsExactly("dumbbell_bench_press", "machine_chest_press", "push_up", "dip", "incline_dumbbell_press");
    }

    @Test
    void anIsolationMoveIsNotOfferedACompoundOneOfItsMuscle() {
        // G6 K-35: a compound move is kept; leg_extension has no alternative and no other quads isolation move.
        assertThat(founding(SwapOptions.of("leg_extension", List.of("leg_extension"), catalog, Optional.empty()))).isEmpty();
        assertThat(founding(SwapOptions.of("lying_leg_curl", List.of(), catalog, Optional.empty()))).containsExactly("seated_leg_curl");
    }

    @Test
    void aGymWithoutABarbellIsOfferedNoBarbellMove() {
        // The gym profile says "no barbell" by leaving the bar out (ADR-032, GymInput.barKg).
        Optional<GymStore.Gym> noBar = gym(null, List.of(kg("20"), kg("10")), List.of(kg("10"), kg("12.5")), kg("5"), Map.of());

        assertThat(founding(SwapOptions.of("dumbbell_bench_press", List.of(), catalog, noBar))).containsExactly("machine_chest_press", "dip", "incline_dumbbell_press",
                "push_up");
        assertThat(founding(SwapOptions.of("dumbbell_shoulder_press", List.of(), catalog, noBar))).isEmpty();
        // With a bar, plates or not: the barbell moves are back.
        assertThat(founding(SwapOptions.of("dumbbell_bench_press", List.of(), catalog, gym(kg("20"), List.of(), List.of(kg("10")), kg("5"), Map.of()))))
                .containsExactly("bench_press", "machine_chest_press", "dip", "incline_dumbbell_press", "push_up");
    }

    @Test
    void whatTheGymSaysNothingAboutIsNotTakenAway() {
        // The profile cannot say "no machine", "no cable", "no sled" or "no dumbbells" (ADR-032, orchestrator decision on K-964):
        // without a stack step, a machine listed, plates or dumbbells, those moves stay.
        Optional<GymStore.Gym> barOnly = gym(kg("20"), List.of(), List.of(), null, Map.of());

        assertThat(founding(SwapOptions.of("lat_pulldown", List.of(), catalog, barOnly))).startsWith("pull_up", "close_grip_lat_pulldown").contains("chest_supported_row");
        assertThat(founding(SwapOptions.of("squat", List.of(), catalog, barOnly))).containsExactly("hack_squat", "leg_press", "bulgarian_split_squat");
        assertThat(founding(SwapOptions.of("pec_deck", List.of(), catalog, barOnly))).containsExactly("cable_fly");
    }

    @Test
    void aTakenPulldownIsOfferedRowsOnOtherEquipmentAfterItsOwnAlternatives() {
        // ADR-090 Ek 2, G1 K-77: the lat pulldown's own alternatives first (one is the same cable station), then the rows whose
        // primary muscle stands in for the lats (data/muscles.yaml swap_groups), by id.
        List<String> options = SwapOptions.of("lat_pulldown", List.of("lat_pulldown"), catalog, Optional.empty());

        assertThat(founding(options)).containsExactly("pull_up", "close_grip_lat_pulldown", "barbell_row", "chest_supported_row", "one_arm_dumbbell_row",
                "seated_row", "t_bar_row");
        // Other equipment than the taken cable machine: a bar, a machine, a dumbbell, the body.
        assertThat(options.stream().map(id -> catalog.find(id).orElseThrow().equipment()).distinct())
                .contains(ExerciseCatalog.Equipment.BODYWEIGHT, ExerciseCatalog.Equipment.MACHINE, ExerciseCatalog.Equipment.DUMBBELL);
        // And the other way: a taken row is offered the pulls.
        assertThat(founding(SwapOptions.of("seated_row", List.of("seated_row"), catalog, Optional.empty()))).contains("pull_up", "lat_pulldown");
    }

    @Test
    void aMuscleOutsideAGroupKeepsToItsOwnMuscle() {
        // A chest press is not offered for a shoulder press although the chest moves train the front delts too.
        List<String> options = SwapOptions.of("dumbbell_shoulder_press", List.of(), catalog, Optional.empty());

        assertThat(founding(options)).containsExactly("overhead_press");
        // An isolation move is not offered a compound one of its group: a seated row for a rear delt move.
        assertThat(founding(SwapOptions.of("face_pull", List.of(), catalog, Optional.empty()))).containsExactly("rear_delt_fly", "reverse_pec_deck");
    }

    @Test
    void aMoveAlreadyOnTheDayIsNotOffered() {
        assertThat(founding(SwapOptions.of("squat", List.of("squat", "leg_press", "romanian_deadlift"), catalog, Optional.empty())))
                .containsExactly("hack_squat", "bulgarian_split_squat");
    }

    @Test
    void theUsersOwnMoveHasNone() {
        assertThat(founding(SwapOptions.of("custom:sled_push", List.of("custom:sled_push", "squat"), catalog, Optional.empty()))).isEmpty();
    }

    // K1 (ADR-180 Ek 1, the founder's decision of 2 Dec 2026): swaps now offer the 1.0.2 additions too, after the founding moves. The
    // lists above were written for the founding moves; read on those, they hold exactly as before, and the additions are tested below.
    private static List<String> founding(List<String> options) {
        return options.stream().filter(id -> catalog.isOffered(catalog.find(id).orElseThrow())).toList();
    }

    @Test
    void theAdditionsAreOfferedToo_afterTheFoundingMoves() {
        // ADR-180 Ek 1: a squat's swaps go on, after hack squat, leg press and split squat, to the added quads moves; a lying leg
        // curl's to the added hamstring curls; never a compound one for an isolation one (G6 K-35).
        List<String> squat = SwapOptions.of("squat", List.of("squat"), catalog, Optional.empty());
        assertThat(squat).startsWith("hack_squat", "leg_press", "bulgarian_split_squat").contains("goblet_squat", "front_squat");
        List<String> curl = SwapOptions.of("lying_leg_curl", List.of(), catalog, Optional.empty());
        assertThat(curl).startsWith("seated_leg_curl").contains("standing_leg_curl", "nordic_curl");
        assertThat(curl).allSatisfy(id -> assertThat(catalog.find(id).orElseThrow().kind()).isEqualTo(ExerciseCatalog.Kind.ISOLATION));
        // Of the same-muscle and stand-in moves (after the move's own alternatives, which may name an addition), the founding
        // ones come first: once an addition comes, no founding move follows it.
        for (String id : List.of("squat", "bench_press", "lat_pulldown", "dumbbell_shoulder_press", "lying_leg_curl")) {
            List<String> own = catalog.find(id).orElseThrow().alternatives();
            List<Boolean> founding = SwapOptions.of(id, List.of(id), catalog, Optional.empty()).stream().filter(other -> !own.contains(other))
                    .map(other -> catalog.isOffered(catalog.find(other).orElseThrow())).toList();
            int firstAddition = founding.indexOf(false);
            if (firstAddition >= 0) assertThat(founding.subList(firstAddition, founding.size())).as(id).containsOnly(false);
        }
    }

    @Test
    void anAdditionHasSwapsToo() {
        // A move people bring (offered: false) is a move like any other once in the session: it has its own swaps.
        assertThat(SwapOptions.of("goblet_squat", List.of("goblet_squat"), catalog, Optional.empty())).contains("squat", "leg_press");
    }

    private static Optional<GymStore.Gym> gym(BigDecimal bar, List<BigDecimal> plates, List<BigDecimal> dumbbells, BigDecimal stackStep,
            Map<String, BigDecimal> machines) {
        return Optional.of(new GymStore.Gym(UUID.randomUUID(), "Gym", true, bar, plates, dumbbells, stackStep, machines));
    }

    private static BigDecimal kg(String kg) {
        return new BigDecimal(kg);
    }

    @Test
    void aPhoneWithoutTheAdditionsNamesIsOfferedTheFoundingMovesAsBefore() {
        // ADR-180 Ek 1 (Codex review): an earlier phone would show the additions' raw ids, so they are left out, alternatives too.
        assertThat(SwapOptions.of("squat", List.of("squat"), catalog, Optional.empty(), false)).containsExactly("hack_squat", "leg_press",
                "bulgarian_split_squat");
        assertThat(SwapOptions.of("lat_pulldown", List.of("lat_pulldown"), catalog, Optional.empty(), false))
                .allSatisfy(id -> assertThat(catalog.isOffered(catalog.find(id).orElseThrow())).as(id).isTrue());
    }

    /** K-1593: the app in the stores has no name for them, so neither its swaps nor its exercise list has them. */
    @Test
    void aBodyweightMoveIsOfferedOnlyToAPhoneThatHasItsName() {
        List<String> without = SwapOptions.of("squat", List.of("squat"), catalog, Optional.empty(), true, false, null);
        List<String> with = SwapOptions.of("squat", List.of("squat"), catalog, Optional.empty(), true, true, null);

        assertThat(without).contains("goblet_squat").doesNotContain("bodyweight_squat", "bodyweight_walking_lunge")
                .isEqualTo(SwapOptions.of("squat", List.of("squat"), catalog, Optional.empty(), true, null));
        assertThat(with).containsAll(without).contains("bodyweight_squat", "bodyweight_walking_lunge");
        assertThat(catalog.all()).extracting(ExerciseCatalog.Exercise::id).containsAll(NEW_NAMES);
        assertThat(catalog.everyPhoneKnows()).hasSize(catalog.all().size() - NEW_NAMES.size()).extracting(ExerciseCatalog.Exercise::id)
                .doesNotContainAnyElementsOf(NEW_NAMES);
    }

    private static final List<String> NEW_NAMES = List.of("bodyweight_squat", "bodyweight_walking_lunge", "bodyweight_glute_bridge",
            "single_leg_glute_bridge", "hamstring_slide", "bodyweight_calf_raise");

    @Test
    void aKettlebellIsNotOfferedAsASwap() {
        // Its load would be rounded on the gym's dumbbell rack (Codex review of K-1447): `swap: false`.
        for (String id : List.of("romanian_deadlift", "power_clean", "hip_thrust")) {
            assertThat(SwapOptions.of(id, List.of(id), catalog, Optional.empty())).as(id).doesNotContain("kettlebell_swing");
        }
    }
}

