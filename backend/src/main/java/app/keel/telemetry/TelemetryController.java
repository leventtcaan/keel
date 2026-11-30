package app.keel.telemetry;

import app.keel.shared.AccountId;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import app.keel.shared.RateLimitGroup;
import app.keel.shared.RateLimited;
import app.keel.telemetry.EventFields.CallFeedbackAnswer;
import app.keel.telemetry.EventFields.EventOutcome;
import app.keel.telemetry.EventFields.EventSource;
import app.keel.telemetry.EventFields.OnboardingStep;
import app.keel.telemetry.EventFields.PlanPeriod;
import app.keel.telemetry.EventFields.ProductEventName;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.regex.Pattern;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** The contract's /v1/telemetry/events, /v1/telemetry/errors and /v1/feedback (K-1430, ADR-230). */
@RestController
@EnableConfigurationProperties(TelemetryProperties.class)
class TelemetryController {

    /** Contract AppBuild's patterns: a version, never an identifier. */
    private static final Pattern APP_VERSION = Pattern.compile("^[0-9]{1,3}(\\.[0-9]{1,3}){1,2}$");
    private static final Pattern OS_VERSION = Pattern.compile("^[0-9]{1,3}(\\.[0-9]{1,3}){0,2}$");
    /** Contract ClientError.screen: a route template's characters. */
    private static final Pattern SCREEN = Pattern.compile("^[a-z0-9/()_\\-\\[\\]+.]*$");
    private static final int MAX_DURATION_MS = 600_000;
    private static final int MAX_NAME = 80;
    private static final int MAX_MESSAGE = 300;
    private static final int MAX_FRAMES = 10;
    private static final int MAX_FRAME = 200;
    private static final int MAX_SCREEN = 80;
    private static final int MAX_FEEDBACK = 2000;
    private static final int MAX_DEVICE_MODEL = 60;

    /** Contract ProductEvent: only closed fields. */
    record Event(ProductEventName name, Instant at, OnboardingStep step, EventSource source, EventOutcome outcome, Integer durationMs,
            CallFeedbackAnswer answer, Boolean changed, PlanPeriod plan) {
    }

    /** Contract ProductEventBatch. */
    record EventBatch(String appVersion, String osVersion, List<Event> events) {
    }

    /** Contract ClientError. */
    record ClientError(Instant at, Boolean fatal, String name, String message, List<String> frames, String screen) {
    }

    /** Contract ClientErrorBatch. */
    record ErrorBatch(String appVersion, String osVersion, List<ClientError> errors) {
    }

    /** Contract Feedback. */
    record Feedback(String appVersion, String osVersion, String text, String deviceModel) {
    }

    private final TelemetryStore store;
    private final TelemetryProperties properties;
    private final Clock clock;

    TelemetryController(TelemetryStore store, TelemetryProperties properties, Clock clock) {
        this.store = store;
        this.properties = properties;
        this.clock = clock;
    }

    @PostMapping("/v1/telemetry/events")
    @RateLimited(RateLimitGroup.TELEMETRY)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void events(AccountId account, @RequestBody EventBatch batch) {
        build(batch.appVersion(), batch.osVersion());
        List<Event> events = batch.events();
        if (events == null || events.isEmpty() || events.size() > properties.maxEvents()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED);
        }
        for (Event event : events) {
            if (event == null || event.name() == null || event.at() == null
                    || (event.durationMs() != null && (event.durationMs() < 0 || event.durationMs() > MAX_DURATION_MS))) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED);
            }
        }
        Instant now = clock.instant();
        store.events(account, now, batch.appVersion(), batch.osVersion(), events.stream().filter(event -> inWindow(event.at(), now)).toList());
    }

    @PostMapping("/v1/telemetry/errors")
    @RateLimited(RateLimitGroup.TELEMETRY)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void errors(AccountId account, @RequestBody ErrorBatch batch) {
        build(batch.appVersion(), batch.osVersion());
        List<ClientError> errors = batch.errors();
        if (errors == null || errors.isEmpty() || errors.size() > properties.maxErrors()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED);
        }
        for (ClientError error : errors) {
            if (error == null || error.at() == null || error.fatal() == null || error.name() == null || error.name().isBlank()
                    || error.name().length() > MAX_NAME || error.message() == null || error.message().length() > MAX_MESSAGE
                    || error.frames() == null || error.frames().size() > MAX_FRAMES
                    || error.frames().stream().anyMatch(frame -> frame == null || frame.length() > MAX_FRAME)
                    || (error.screen() != null && (error.screen().length() > MAX_SCREEN || !SCREEN.matcher(error.screen()).matches()))) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED);
            }
        }
        Instant now = clock.instant();
        // Cleaned again here (ADR-230 #4): the phone's cleaning is not trusted to have run.
        store.errors(account, now, batch.appVersion(), batch.osVersion(), errors.stream().filter(error -> inWindow(error.at(), now))
                .map(error -> new ClientError(error.at(), error.fatal(), ClientText.message(error.name(), MAX_NAME),
                        ClientText.message(error.message(), MAX_MESSAGE),
                        error.frames().stream().map(frame -> ClientText.frame(frame, MAX_FRAME)).filter(frame -> !frame.isEmpty()).toList(),
                        error.screen()))
                .toList());
    }

    @PostMapping("/v1/feedback")
    @RateLimited(RateLimitGroup.FEEDBACK)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void feedback(AccountId account, @RequestBody Feedback feedback) {
        build(feedback.appVersion(), feedback.osVersion());
        String text = feedback.text() == null ? "" : feedback.text().strip();
        String model = feedback.deviceModel() == null ? "" : feedback.deviceModel().strip();
        if (text.isEmpty() || text.length() > MAX_FEEDBACK || model.isEmpty() || model.length() > MAX_DEVICE_MODEL) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED);
        }
        store.feedback(account, clock.instant(), feedback.appVersion(), feedback.osVersion(), text, model);
    }

    private static void build(String appVersion, String osVersion) {
        if (appVersion == null || osVersion == null || !APP_VERSION.matcher(appVersion).matches() || !OS_VERSION.matcher(osVersion).matches()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED);
        }
    }

    /** A time the server takes: not older than oldest-event, not further ahead than latest-event (ADR-230 #9). */
    private boolean inWindow(Instant at, Instant now) {
        return !at.isBefore(now.minus(properties.oldestEvent())) && !at.isAfter(now.plus(properties.latestEvent()));
    }
}
