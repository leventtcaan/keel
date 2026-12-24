package app.keel.wall;

import java.time.Clock;
import java.time.Instant;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Each night the finish notes past keel.wall.note-keep go (ADR-284 #4), with their nods and hides; nobody was shown them since. */
@Component
class WallCleanup {

    private final WallStore store;
    private final WallProperties properties;
    private final Clock clock;

    WallCleanup(WallStore store, WallProperties properties, Clock clock) {
        this.store = store;
        this.properties = properties;
        this.clock = clock;
    }

    // @Async: a failure goes to BackgroundFailures (its task, type and place, never a message: V3), as TelemetryCleanup's does.
    @Scheduled(cron = "${keel.wall.note-cleanup}", zone = "${keel.wall.note-cleanup-zone}")
    @Async
    void nightly() {
        cleanUp(clock.instant());
    }

    void cleanUp(Instant now) {
        store.deleteNotesUpTo(now.minus(properties.noteKeep()));
    }
}
