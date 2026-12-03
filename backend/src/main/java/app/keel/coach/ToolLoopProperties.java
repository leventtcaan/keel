package app.keel.coach;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * How far one message of the coach's may go with tools (ADR-277 #5, keel.coach; K2): at most {@code maxToolSteps} tool steps, each a
 * call of its own, and the whole turn within {@code turnTimeout}. A value missing or impossible stops the start.
 */
@ConfigurationProperties("keel.coach")
record ToolLoopProperties(Integer maxToolSteps, Duration turnTimeout) {

    ToolLoopProperties {
        if (maxToolSteps == null || maxToolSteps < 0) {
            throw new IllegalStateException("keel.coach.max-tool-steps is 0 or more");
        }
        if (turnTimeout == null || turnTimeout.isNegative() || turnTimeout.isZero()) {
            throw new IllegalStateException("keel.coach.turn-timeout is more than zero");
        }
    }
}
