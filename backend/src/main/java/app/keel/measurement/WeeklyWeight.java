package app.keel.measurement;

import app.keel.shared.AccountId;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Service;

/**
 * The weight trend for another module (ADR-277 #4, #10: the coach's get_progress): GET /v1/weight-trend's reading, the same consent,
 * the engine's trend and its days — the latest trend weight and how far it moved over the week before it. No date. Without a profile or
 * a trend yet: none.
 */
@Service
public class WeeklyWeight {

    private static final int WEEK = 7;

    /** The latest trend weight in kg and its change over the week before it (none when that day has no trend). */
    public record Trend(BigDecimal kg, BigDecimal changeKg) {
    }

    private final MeasurementController measurements;
    private final Measurements series;
    private final Clock clock;

    WeeklyWeight(MeasurementController measurements, Measurements series, Clock clock) {
        this.measurements = measurements;
        this.series = series;
        this.clock = clock;
    }

    public Optional<Trend> now(AccountId account) {
        LocalDate today = LocalDate.now(clock.withZone(series.zoneOf(account)));
        try {
            return of(measurements.trend(account, today.minusDays(WEEK), today));
        } catch (ApiException noProfile) {
            if (noProfile.code() == ErrorCode.NOT_FOUND) {
                return Optional.empty();
            }
            throw noProfile;
        }
    }

    /**
     * Whether the trend may be shown yet (GET /v1/weigh-ins/summary's trendReady: trend_min_weighins reached), as the progress screen asks
     * before it draws one (ADR-078 Ek 2): before that a single morning is no trend.
     */
    public boolean ready(AccountId account) {
        return measurements.weighInSummary(account).trendReady();
    }

    static Optional<Trend> of(List<MeasurementController.TrendPoint> points) {
        if (points.isEmpty()) {
            return Optional.empty();
        }
        MeasurementController.TrendPoint last = points.getLast();
        BigDecimal change = points.stream().filter(point -> point.day().equals(last.day().minusDays(WEEK))).findFirst()
                .map(before -> last.kg().subtract(before.kg())).orElse(null);
        return Optional.of(new Trend(last.kg(), change));
    }
}
