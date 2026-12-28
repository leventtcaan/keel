package app.keel.profile;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

/** Who a plan can be worked out for (K-1582): the profile's own bounds and the adult gate on the person's calendar (K-225). */
class BodyRulesTests {

    /** The last hour of 2026 in UTC: 2027 already in Istanbul. */
    private final BodyRules rules = new BodyRules(Clock.fixed(Instant.parse("2026-12-31T23:00:00Z"), ZoneOffset.UTC), new ProfileLimits(18));

    @Test
    void theHeightsBoundsAreInside() {
        assertThat(rules.accepts(100, 1990, ZoneOffset.UTC)).isTrue();
        assertThat(rules.accepts(250, 1990, ZoneOffset.UTC)).isTrue();
        assertThat(rules.accepts(99, 1990, ZoneOffset.UTC)).isFalse();
        assertThat(rules.accepts(251, 1990, ZoneOffset.UTC)).isFalse();
        assertThat(rules.accepts(null, 1990, ZoneOffset.UTC)).isFalse();
    }

    @Test
    void onlyACertainAdultOnTheirOwnCalendar() {
        assertThat(rules.accepts(180, 2007, ZoneOffset.UTC)).isTrue();
        assertThat(rules.accepts(180, 2008, ZoneOffset.UTC)).isFalse();
        assertThat(rules.accepts(180, 2008, ZoneId.of("Europe/Istanbul"))).as("2027 there already").isTrue();
        assertThat(rules.accepts(180, 1899, ZoneOffset.UTC)).isFalse();
        assertThat(rules.accepts(180, null, ZoneOffset.UTC)).isFalse();
    }

    @Test
    void anUnknownZoneIsNone() {
        assertThat(BodyRules.zone("Europe/Istanbul")).contains(ZoneId.of("Europe/Istanbul"));
        assertThat(BodyRules.zone("Mars/Olympus")).isEmpty();
        assertThat(BodyRules.zone(null)).isEmpty();
    }
}
