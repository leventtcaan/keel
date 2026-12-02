package app.keel.decision;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.engine.CheckIn;
import app.keel.engine.WeighIn;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;

/** What came after a call (K-1452, ADR-251): measured on both ends, said only when both ends are there. */
class CallOutcomeTests {

    private static final LocalDate CALL = LocalDate.of(2026, 11, 16);
    private static final LocalDate NEXT = CALL.plusDays(14);
    private static final int TREND = 7;
    private static final int MIN_DAYS = 4;

    @Test
    void twoWeeksToTheNextCallReadTheTrendOnBothEndsTheStepsAndWhatTheNextCallReadOfTraining() {
        CallOutcome outcome = CallOutcome.of(CALL, Optional.of(NEXT), NEXT.plusDays(3), daily(CALL.minusDays(6), NEXT, "84.0", "-0.05"),
                steps(6000, 8000), Optional.of(CheckIn.Training.IMPROVING), TREND, MIN_DAYS);

        assertThat(outcome.until()).isEqualTo(NEXT);
        assertThat(outcome.days()).isEqualTo(14);
        assertThat(outcome.settled()).isTrue();
        assertThat(outcome.weightFromKg()).contains(new BigDecimal("83.9"));
        assertThat(outcome.weightToKg()).contains(new BigDecimal("83.2"));
        assertThat(outcome.stepsBefore()).contains(6000);
        assertThat(outcome.stepsAfter()).contains(8000);
        assertThat(outcome.training()).contains(CheckIn.Training.IMPROVING);
    }

    @Test
    void theLatestCallRunsToTodayAndIsNotSettled() {
        CallOutcome outcome = CallOutcome.of(CALL, Optional.empty(), CALL.plusDays(3), daily(CALL.minusDays(6), CALL.plusDays(3), "84.0", "0"),
                Map.of(), Optional.empty(), TREND, MIN_DAYS);

        assertThat(outcome.until()).isEqualTo(CALL.plusDays(3));
        assertThat(outcome.days()).isEqualTo(3);
        assertThat(outcome.settled()).isFalse();
        assertThat(outcome.weightToKg()).contains(new BigDecimal("84.0"));
        assertThat(outcome.stepsAfter()).isEmpty();
    }

    @Test
    void oneEndMissingSaysNothingOfThatMeasure() {
        CallOutcome noBefore = CallOutcome.of(CALL, Optional.of(NEXT), NEXT, daily(CALL.plusDays(1), NEXT, "84.0", "0"), steps(0, 8000),
                Optional.of(CheckIn.Training.UNKNOWN), TREND, MIN_DAYS);

        assertThat(noBefore.weightFromKg()).isEmpty();
        assertThat(noBefore.weightToKg()).as("never one end alone").isEmpty();
        assertThat(noBefore.stepsBefore()).isEmpty();
        assertThat(noBefore.stepsAfter()).isEmpty();
        assertThat(noBefore.training()).as("not read is not said").isEmpty();
        assertThat(noBefore.view()).containsOnlyKeys("until", "days", "settled");
    }

    @Test
    void stepsNeedAWeeksWorthOfDaysOnEachSide() {
        Map<LocalDate, Integer> few = new LinkedHashMap<>();
        for (int day = 1; day <= MIN_DAYS - 1; day++) {
            few.put(CALL.minusDays(day), 5000);
        }
        for (int day = 0; day < 10; day++) {
            few.put(CALL.plusDays(day), 9000);
        }
        assertThat(CallOutcome.of(CALL, Optional.of(NEXT), NEXT, List.of(), few, Optional.empty(), TREND, MIN_DAYS).stepsAfter()).isEmpty();
    }

    private static List<WeighIn> daily(LocalDate first, LocalDate last, String startKg, String perDay) {
        List<WeighIn> weighIns = new ArrayList<>();
        BigDecimal kg = new BigDecimal(startKg);
        for (LocalDate day = first; !day.isAfter(last); day = day.plusDays(1)) {
            weighIns.add(new WeighIn(day, kg));
            kg = kg.add(new BigDecimal(perDay));
        }
        return weighIns;
    }

    /** {@code before} a day over the week before the call (0: none), {@code after} a day over the fortnight after it. */
    private static Map<LocalDate, Integer> steps(int before, int after) {
        Map<LocalDate, Integer> steps = new LinkedHashMap<>();
        if (before > 0) {
            for (int day = 1; day <= 7; day++) {
                steps.put(CALL.minusDays(day), before);
            }
        }
        for (int day = 0; day < 14; day++) {
            steps.put(CALL.plusDays(day), after);
        }
        return steps;
    }
}
