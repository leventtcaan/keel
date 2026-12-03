package app.keel.measurement;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;

/** The weekly trend weight as the coach reads it (ADR-277 #4, #10): GET /v1/weight-trend's points, the latest and its week's change. */
class WeeklyWeightTests {

    private static MeasurementController.TrendPoint point(int day, String kg) {
        return new MeasurementController.TrendPoint(LocalDate.of(2026, 12, day), new BigDecimal(kg));
    }

    @Test
    void theLatestTrendWeightAndItsChangeOverTheWeekBeforeIt() {
        assertThat(WeeklyWeight.of(List.of(point(1, "82.5"), point(2, "82.6"), point(8, "82.1"))))
                .contains(new WeeklyWeight.Trend(new BigDecimal("82.1"), new BigDecimal("-0.4")));
    }

    @Test
    void noTrendWeekAgoIsNoChangeAndNoTrendIsNone() {
        assertThat(WeeklyWeight.of(List.of(point(3, "82.5"), point(8, "82.1")))).contains(new WeeklyWeight.Trend(new BigDecimal("82.1"), null));
        assertThat(WeeklyWeight.of(List.of())).isEmpty();
    }
}
