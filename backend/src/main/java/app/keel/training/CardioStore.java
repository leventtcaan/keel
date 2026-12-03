package app.keel.training;

import app.keel.engine.CardioPlacement;
import app.keel.engine.CardioPrescription;
import app.keel.engine.CardioSession;
import app.keel.shared.AccountId;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/**
 * The cardio tables (K-959, ADR-074): the user's own cardio, one per account apart from the program (#4), and the cardio
 * sessions done (#6), written with {@code on conflict (account_id, client_id) do nothing} and read back by clientId: the
 * first write wins, a repeat gets the stored session (ADR-024).
 */
@Repository
class CardioStore {

    /** Typed in the app, or read from an Apple Health workout. */
    enum Source { MANUAL, APPLE_HEALTH }

    /** What the session was (ADR-200 #3): no incline, speed or level, those differ from machine to machine. */
    enum Kind { BIKE, WALK, WALK_OUTSIDE, ROWER, STAIRS, CROSS_TRAINER, OTHER }

    /** The talk test as the person found it (ADR-200 #4, G2 K-33): kept with the session, it changes no dose and no call. */
    enum Effort { FULL_SENTENCES, SHORT_SENTENCES, FEW_WORDS }

    /**
     * A cardio session done; {@code activeEnergyKcal} only as an Apple Watch measured it (ADR-074 #5), and no longer kept
     * (ADR-276): what an earlier version kept was deleted (V77); {@code kind} and {@code effort} when the person said them
     * (ADR-200), absent on the sessions kept before.
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Logged(UUID id, UUID clientId, LocalDate day, int minutes, Source source, Integer activeEnergyKcal, Kind kind, Effort effort) {

        Logged(UUID id, UUID clientId, LocalDate day, int minutes, Source source, Integer activeEnergyKcal) {
            this(id, clientId, day, minutes, source, activeEnergyKcal, null, null);
        }
    }

    record Stored(Logged session, boolean created) {
    }

    private final JdbcClient jdbc;

    CardioStore(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** The user's own cardio, if they set one; no sessions is cardio turned off. */
    Optional<CardioPrescription> userPlan(AccountId account) {
        Optional<Integer> minutes = jdbc.sql("select minutes from training.cardio_plan where account_id = :account")
                .param("account", account.value()).query(Integer.class).optional();
        return minutes.map(length -> CardioPrescription.user(length, jdbc.sql("select weekday, place from training.cardio_plan_session where account_id = :account")
                .param("account", account.value())
                .query((row, n) -> new CardioSession(DayOfWeek.valueOf(row.getString("weekday")), CardioPlacement.valueOf(row.getString("place"))))
                .list()));
    }

    /** Replaces the user's own cardio, whole; the row upserted first, so two at once replace in turn. */
    @Transactional
    void setUserPlan(AccountId account, CardioPrescription plan) {
        jdbc.sql("""
                insert into training.cardio_plan (account_id, minutes) values (:account, :minutes)
                on conflict (account_id) do update set minutes = excluded.minutes""")
                .param("account", account.value()).param("minutes", plan.minutes()).update();
        jdbc.sql("delete from training.cardio_plan_session where account_id = :account").param("account", account.value()).update();
        for (CardioSession session : plan.sessions()) {
            jdbc.sql("insert into training.cardio_plan_session (account_id, weekday, place) values (:account, :weekday, :place)")
                    .param("account", account.value()).param("weekday", session.day().name()).param("place", session.placement().name()).update();
        }
    }

    /** The user's own cardio removed (its sessions go with it, on delete cascade): the default again. Harmless twice. */
    void removeUserPlan(AccountId account) {
        jdbc.sql("delete from training.cardio_plan where account_id = :account").param("account", account.value()).update();
    }

    /** A session kept without any active energy: the server keeps none (ADR-276). */
    Stored log(AccountId account, UUID clientId, LocalDate day, int minutes, Source source, Kind kind, Effort effort) {
        int created = jdbc.sql("""
                insert into training.cardio_session (id, account_id, client_id, day, minutes, source, kind, effort)
                values (:id, :account, :client, :day, :minutes, :source, :kind, :effort) on conflict (account_id, client_id) do nothing""")
                .param("id", UUID.randomUUID()).param("account", account.value()).param("client", clientId).param("day", day)
                .param("minutes", minutes).param("source", source.name())
                .param("kind", kind == null ? null : kind.name()).param("effort", effort == null ? null : effort.name()).update();
        return new Stored(jdbc.sql("select * from training.cardio_session where account_id = :account and client_id = :client")
                .param("account", account.value()).param("client", clientId).query((row, n) -> logged(row)).single(), created == 1);
    }

    /** The sessions of the week that begins on {@code monday}, Monday to Sunday: the rows {@link CardioWeek#logged} reads the week from. */
    List<Logged> inWeek(AccountId account, LocalDate monday) {
        return jdbc.sql("select * from training.cardio_session where account_id = :account and day >= :from and day < :until order by day, id")
                .param("account", account.value()).param("from", monday).param("until", monday.plusWeeks(1)).query((row, n) -> logged(row)).list();
    }

    /** The kind of the latest session logged with one, any week, by day and then by when it was kept (ADR-200 #3). */
    Optional<Kind> lastKind(AccountId account) {
        return jdbc.sql("select kind from training.cardio_session where account_id = :account and kind is not null order by day desc, logged_at desc limit 1")
                .param("account", account.value()).query(String.class).optional().map(Kind::valueOf);
    }

    /** What taking a session back came to. */
    enum Removal { REMOVED, NOT_TYPED, NOT_FOUND }

    /**
     * A typed session taken back (K-1019): only a MANUAL one of this account is removed. One read from Apple Health stays, it
     * is the watch's record and would come back with the next read; a session of another account is not found, whatever it is.
     */
    Removal remove(AccountId account, UUID id) {
        int removed = jdbc.sql("delete from training.cardio_session where account_id = :account and id = :id and source = 'MANUAL'")
                .param("account", account.value()).param("id", id).update();
        if (removed == 1) {
            return Removal.REMOVED;
        }
        boolean stays = jdbc.sql("select count(*) from training.cardio_session where account_id = :account and id = :id")
                .param("account", account.value()).param("id", id).query(Integer.class).single() > 0;
        return stays ? Removal.NOT_TYPED : Removal.NOT_FOUND;
    }

    /** Every cardio session of the account, oldest first. */
    List<Logged> all(AccountId account) {
        return jdbc.sql("select * from training.cardio_session where account_id = :account order by day, id").param("account", account.value())
                .query((row, n) -> logged(row)).list();
    }

    /** The health data consent withdrawn (K-231): the energy goes, the sessions stay as training data (ADR-007). */
    void clearActiveEnergy(AccountId account) {
        jdbc.sql("update training.cardio_session set active_energy_kcal = null where account_id = :account").param("account", account.value()).update();
    }

    private static Logged logged(ResultSet row) throws SQLException {
        return new Logged(row.getObject("id", UUID.class), row.getObject("client_id", UUID.class), row.getObject("day", LocalDate.class),
                row.getInt("minutes"), Source.valueOf(row.getString("source")), row.getObject("active_energy_kcal", Integer.class),
                enumOf(Kind.class, row.getString("kind")), enumOf(Effort.class, row.getString("effort")));
    }

    private static <E extends Enum<E>> E enumOf(Class<E> type, String name) {
        return name == null ? null : Enum.valueOf(type, name);
    }
}
