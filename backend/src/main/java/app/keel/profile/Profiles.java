package app.keel.profile;

import app.keel.shared.AccountId;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Service;

/** The profile module's API for other modules (K-205): the engine's inputs and the user's week, never the whole row. */
@Service
public class Profiles {

    private final ProfileStore store;

    Profiles(ProfileStore store) {
        this.store = store;
    }

    public Optional<ProfileFacts> of(AccountId account) {
        return store.find(account).map(profile -> new ProfileFacts(profile.sex(), profile.heightCm(), profile.birthYear(),
                Optional.ofNullable(profile.activityLevel()), profile.goal(), profile.schedule().checkInDay(),
                ZoneId.of(profile.schedule().timeZone()), Set.copyOf(profile.schedule().trainingDays()), Optional.ofNullable(profile.experience())));
    }

    /**
     * The user's time zone. An account that has only the basics (no health data consent, ADR-287 Ek 1) has one too, while {@link #of}
     * is empty for it: the engine has no profile to go by, but a workout is still on the user's own day.
     */
    public Optional<ZoneId> timeZone(AccountId account) {
        return store.basics(account).map(basics -> ZoneId.of(basics.schedule().timeZone()));
    }

    /**
     * The user's goal changed after onboarding (K-1340, ADR-140): decision writes it with the plan's new direction, so the
     * two never part. A no-op without a profile.
     */
    public void changeGoal(AccountId account, Goal goal) {
        store.setGoal(account, goal);
    }

    /**
     * When onboarding finished (K-990, ADR-077 Ek 2): the first save of the whole profile (until then, of its basics). Empty without a profile, and for a profile
     * saved before this was kept — the first week of those counts from the account's first sign-in.
     */
    public Optional<Instant> onboardedAt(AccountId account) {
        return store.onboardedAt(account);
    }

    /** When the plan was first shown (K-993, ADR-077 Ek 3); empty until the app says so, and without a profile. */
    public Optional<Instant> planSeenAt(AccountId account) {
        return store.planSeenAt(account);
    }

    /**
     * The training days kept as the program has them (ADR-090 Ek 1): the program is where the days are made and changed, and
     * the profile's list follows it, so what still reads the profile's days (the cardio and first week fallbacks, a profile read)
     * never disagrees with the program. A no-op without a profile or with no day to keep.
     */
    public void keepTrainingDays(AccountId account, Set<DayOfWeek> days) {
        if (!days.isEmpty()) {
            store.setTrainingDays(account, List.copyOf(days));
        }
    }

    /** When the training days were last set: they are asked for from then on, at the earliest (K-512). */
    public Optional<Instant> trainingDaysSince(AccountId account) {
        return store.trainingDaysSince(account);
    }
}
