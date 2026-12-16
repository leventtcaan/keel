package app.keel.telemetry;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * How long each kind of row is kept and how far an event's time may be from the server's (ADR-230 #8, #9; K2: the
 * numbers are application.yml's). A row older than its keep is deleted each night (TelemetryCleanup).
 *
 * @param eventsKeep   product events
 * @param errorsKeep   client errors
 * @param feedbackKeep what people wrote in Send feedback
 * @param oldestEvent  an event (or error) from longer ago than this is dropped on arrival: a phone's clock, or a queue far too old
 * @param latestEvent  an event (or error) further ahead than this is dropped on arrival
 * @param maxEvents    the most events in one batch
 * @param maxErrors    the most errors in one batch
 * @param anonymousVersionsPerDay how many app versions a day's counters before sign-in keep apart (ADR-280 #3); a version past
 *                     them is counted as "other", so an open route cannot grow the table without bound
 */
@ConfigurationProperties("keel.telemetry")
record TelemetryProperties(Duration eventsKeep, Duration errorsKeep, Duration feedbackKeep, Duration oldestEvent, Duration latestEvent,
        int maxEvents, int maxErrors, int anonymousVersionsPerDay) {
}
