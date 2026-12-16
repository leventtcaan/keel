package app.keel.shared.web;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.shared.RateLimitGroup;
import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.ConfigurationPropertySources;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.PropertySource;
import org.springframework.core.io.FileSystemResource;

/**
 * The production sign-in limit (K-1527, ADR-280 #4): one carrier address (CGNAT) can carry hundreds of phones, and a viral
 * hour brings their first sign-ins together. The real application.yml, the real limiter, a clock moved by hand: one address
 * gets 60 sign-ins at once and 30 more in the next minute, and a script that never stops is still stopped.
 */
class SignInRateLimitTests {

    /** A clock the test moves. */
    private static final class Hand extends Clock {
        private Instant now = Instant.parse("2026-12-16T20:00:00Z");

        void move(Duration by) {
            now = now.plus(by);
        }

        @Override
        public Instant instant() {
            return now;
        }

        @Override
        public java.time.ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }
    }

    private static RateLimitProperties production() throws IOException {
        List<PropertySource<?>> yaml = new YamlPropertySourceLoader().load("application", new FileSystemResource("src/main/resources/application.yml"));
        return new Binder(ConfigurationPropertySources.from(yaml)).bind("keel.rate-limit", RateLimitProperties.class).get();
    }

    @Test
    void oneSharedAddressGetsSixtySignInsAtOnceAndThirtyMoreInTheNextMinute() throws IOException {
        RateLimitProperties.Rule rule = production().rule(RateLimitGroup.SIGN_IN);
        Hand clock = new Hand();
        RateLimiter addresses = new RateLimiter(clock, 100);

        for (int i = 0; i < 60; i++) {
            assertThat(addresses.tryAcquire("203.0.113.7", rule).allowed()).as("sign-in %d at once", i + 1).isTrue();
        }
        int later = 0;
        for (int second = 0; second < 60; second++) {
            clock.move(Duration.ofSeconds(1));
            if (addresses.tryAcquire("203.0.113.7", rule).allowed()) {
                later++;
            }
        }
        assertThat(later).isGreaterThanOrEqualTo(30);
    }

    @Test
    void aLoopFromOneAddressIsStillStopped() throws IOException {
        RateLimitProperties.Rule rule = production().rule(RateLimitGroup.SIGN_IN);
        RateLimiter addresses = new RateLimiter(new Hand(), 100);

        long allowed = java.util.stream.IntStream.range(0, 1000).filter(i -> addresses.tryAcquire("203.0.113.7", rule).allowed()).count();

        assertThat(allowed).isLessThan(1000);
    }
}
