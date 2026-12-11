package app.keel.subscription;

import app.keel.profile.ProfileFacts;
import app.keel.profile.Profiles;
import app.keel.shared.AccountId;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * The daily quota (K-508, ADR-004, ADR-012): each account may use a coach message and a photo analysis so many times a
 * day — the user's own day, by the profile's time zone (UTC without one). Past the limit there is no hard stop and
 * nothing to buy: the caller answers without the language model, in the engine's words.
 */
@Service
public class Quota {

    /** COACH_FREE_ANSWER: an answer of the rule-based coach, without a subscription (ADR-279 #6): no model, a count all the same. */
    public enum Use { COACH_MESSAGE, PHOTO_ANALYSIS, COACH_FREE_ANSWER }

    private final JdbcClient jdbc;
    private final Profiles profiles;
    private final Clock clock;
    private final QuotaLimits limits = QuotaLimits.fromClasspath();

    Quota(JdbcClient jdbc, Profiles profiles, Clock clock) {
        this.jdbc = jdbc;
        this.profiles = profiles;
        this.clock = clock;
    }

    /**
     * One use today, if the limit allows: the day it was counted on, or none and nothing counted. Counted in one
     * statement, so requests at the same moment never take more than the limit.
     */
    public Optional<LocalDate> take(AccountId account, Use use) {
        LocalDate today = today(account);
        return taken(account, use, today).map(used -> today);
    }

    /** As {@link #take}: which use of the user's day this one is (1 for the first), or none and nothing counted. */
    public Optional<Integer> takeNth(AccountId account, Use use) {
        return taken(account, use, today(account));
    }

    private Optional<Integer> taken(AccountId account, Use use, LocalDate today) {
        return jdbc.sql("""
                        insert into subscription.daily_use (account_id, day, use, used) values (:account, :day, :use, 1)
                        on conflict (account_id, day, use) do update set used = subscription.daily_use.used + 1
                        where subscription.daily_use.used < :limit
                        returning used""")
                .param("account", account.value()).param("day", today).param("use", use.name()).param("limit", limits.perDay(use))
                .query(Integer.class).optional();
    }

    /**
     * A use taken for a call that did not happen (refused, failed): given back to the day it was taken on — not to
     * whatever day it is now (a call across midnight), never below none.
     */
    public void giveBack(AccountId account, Use use, LocalDate takenOn) {
        jdbc.sql("""
                update subscription.daily_use set used = used - 1
                where account_id = :account and day = :day and use = :use and used > 0""")
                .param("account", account.value()).param("day", takenOn).param("use", use.name()).update();
    }

    private LocalDate today(AccountId account) {
        ZoneId zone = profiles.of(account).map(ProfileFacts::timeZone).orElse(ZoneOffset.UTC);
        return LocalDate.now(clock.withZone(zone));
    }
}
