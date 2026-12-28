package app.keel.profile;

import java.time.Clock;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.Year;
import java.time.ZoneId;
import java.util.Optional;
import org.springframework.stereotype.Service;

/**
 * The body and the calendar a profile may hold (K-205, K-225; contract Profile): asked by the profile itself and by the plan
 * worked out before there is one (K-1582), so the two never accept different people.
 */
@Service
public class BodyRules {

    private static final int MIN_HEIGHT_CM = 100;
    private static final int MAX_HEIGHT_CM = 250;
    private static final int MIN_BIRTH_YEAR = 1900;

    private final Clock clock;
    private final ProfileLimits limits;

    BodyRules(Clock clock, ProfileLimits limits) {
        this.clock = clock;
        this.limits = limits;
    }

    /** The zone by its IANA name; empty for none or an unknown one. */
    public static Optional<ZoneId> zone(String name) {
        try {
            return name == null ? Optional.empty() : Optional.of(ZoneId.of(name));
        } catch (DateTimeException unknown) {
            return Optional.empty();
        }
    }

    /** A height in the contract's bounds and a birth year that is certainly an adult's today in {@code zone} (ADR-027 #13). */
    public boolean accepts(Integer heightCm, Integer birthYear, ZoneId zone) {
        return heightCm != null && heightCm >= MIN_HEIGHT_CM && heightCm <= MAX_HEIGHT_CM
                && birthYear != null && birthYear >= MIN_BIRTH_YEAR && birthYear <= Year.now(clock).getValue()
                && AgeGate.certainlyAtLeast(birthYear, LocalDate.now(clock.withZone(zone)), limits.adultAge());
    }
}
