package app.keel.engine;

import static java.time.DayOfWeek.FRIDAY;
import static java.time.DayOfWeek.MONDAY;
import static java.time.DayOfWeek.WEDNESDAY;
import static org.assertj.core.api.Assertions.assertThat;

import java.time.DayOfWeek;
import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.Set;
import org.junit.jupiter.api.Test;

/**
 * Steps cover a gaining phase's cardio (ADR-200 #1, G2 K-42: "in a bulk, under 5,000-7,000 steps a day, 2-3 days of cardio
 * are added"): with at least cardio_steps_min_days days of steps and their average at cardio_build_steps_enough or more, a
 * gaining week has no default cardio. A fat-loss week keeps its cardio (K-42's 10,000 exception needs "happy with your body
 * fat"), the user's own cardio is never touched (ADR-074 #4), and too few days of steps change nothing. The threshold and the
 * day counts are read from cardio.yaml; the expected outcome is written out.
 */
class CardioStepsCoverTests {

    private static final Parameters P = RepositoryParameters.forSex(Sex.MALE);
    private static final int ENOUGH = P.wholeNumber(ParameterKey.CARDIO_BUILD_STEPS_ENOUGH);
    private static final int MIN_DAYS = P.wholeNumber(ParameterKey.CARDIO_STEPS_MIN_DAYS);
    private static final Set<DayOfWeek> THREE = EnumSet.of(MONDAY, WEDNESDAY, FRIDAY);
    private static final Optional<ActivityLevel> DESK = Optional.of(ActivityLevel.INACTIVE);

    private static List<Integer> days(int count, int steps) {
        return Collections.nCopies(count, steps);
    }

    private static Optional<CardioPrescription> week(Phase phase, List<Integer> steps) {
        return CardioPrescription.forWeek(phase, THREE, DESK, Optional.empty(), steps, P);
    }

    @Test
    void aGainingWeekWithEnoughStepsHasNoDefaultCardio() {
        assertThat(week(Phase.BULK, days(MIN_DAYS, ENOUGH))).as("at the line").isEmpty();
        assertThat(week(Phase.BULK, days(MIN_DAYS + 3, ENOUGH + 2500))).as("over it").isEmpty();
        assertThat(CardioPrescription.stepsCover(Phase.BULK, days(MIN_DAYS, ENOUGH), P)).isEqualTo(OptionalInt.of(ENOUGH));
    }

    @Test
    void justUnderTheLineTheGainingDefaultStays() {
        Optional<CardioPrescription> under = week(Phase.BULK, days(MIN_DAYS, ENOUGH - 1));
        assertThat(under).isPresent();
        assertThat(under.get().origin()).isEqualTo(CardioOrigin.GENERATED);
        assertThat(CardioPrescription.stepsCover(Phase.BULK, days(MIN_DAYS, ENOUGH - 1), P)).isEmpty();
    }

    @Test
    void tooFewDaysOfStepsChangeNothing() {
        assertThat(week(Phase.BULK, days(MIN_DAYS - 1, ENOUGH * 2))).isPresent();
        assertThat(week(Phase.BULK, List.of())).isPresent();
    }

    @Test
    void theAverageOfTheDaysDecidesNotTheBestDays() {
        List<Integer> even = new ArrayList<>(days(MIN_DAYS, ENOUGH + 2000));
        even.addAll(days(MIN_DAYS, ENOUGH - 2000));
        assertThat(CardioPrescription.stepsCover(Phase.BULK, even, P)).isEqualTo(OptionalInt.of(ENOUGH));
        List<Integer> low = new ArrayList<>(days(MIN_DAYS, ENOUGH + 1000));
        low.addAll(days(MIN_DAYS, ENOUGH - 2000));
        assertThat(CardioPrescription.stepsCover(Phase.BULK, low, P)).isEmpty();
    }

    @Test
    void aFatLossWeekKeepsItsCardioWhateverTheSteps() {
        assertThat(week(Phase.CUT, days(MIN_DAYS * 2, ENOUGH * 2))).isPresent();
        assertThat(CardioPrescription.stepsCover(Phase.CUT, days(MIN_DAYS * 2, ENOUGH * 2), P)).isEmpty();
    }

    @Test
    void theUsersOwnCardioIsNeverTouched() {
        CardioPrescription own = CardioPrescription.user(25, List.of(new CardioSession(MONDAY, CardioPlacement.AFTER_LIFT)));
        assertThat(CardioPrescription.forWeek(Phase.BULK, THREE, DESK, Optional.of(own), days(MIN_DAYS, ENOUGH * 2), P)).contains(own);
    }

    @Test
    void withoutStepsTheOldCallIsTheSame() {
        assertThat(CardioPrescription.forWeek(Phase.BULK, THREE, DESK, Optional.empty(), P)).isEqualTo(week(Phase.BULK, List.of()));
    }
}
