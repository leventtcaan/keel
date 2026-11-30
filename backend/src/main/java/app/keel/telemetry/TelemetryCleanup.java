package app.keel.telemetry;

import java.time.Clock;
import java.time.Instant;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Each night, every telemetry row older than its keep goes (ADR-230 #8; keel.telemetry.*-keep). The privacy policy and the
 * data inventory state the same numbers (tools/test_veri_envanteri.py).
 */
@Component
class TelemetryCleanup {

    private final TelemetryStore store;
    private final TelemetryProperties properties;
    private final Clock clock;

    TelemetryCleanup(TelemetryStore store, TelemetryProperties properties, Clock clock) {
        this.store = store;
        this.properties = properties;
        this.clock = clock;
    }

    // @Async: a failure goes to BackgroundFailures (its task, type and place, never a message: V3), as QuotaCleanup's does.
    @Scheduled(cron = "${keel.telemetry.cleanup}", zone = "${keel.telemetry.cleanup-zone}")
    @Async
    void nightly() {
        cleanUp(clock.instant());
    }

    void cleanUp(Instant now) {
        store.deleteOlderThan(now.minus(properties.eventsKeep()), now.minus(properties.errorsKeep()), now.minus(properties.feedbackKeep()));
    }
}
