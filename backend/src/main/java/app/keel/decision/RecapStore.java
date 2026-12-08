package app.keel.decision;

import app.keel.shared.AccountId;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * The recaps given on coming back (K-1501, ADR-278 #4): one per gap, by the gap's last log day, each block's answers kept with the
 * days the block held then. Health data: deleted with the HEALTH_DATA consent and the account (DecisionAccountData); the days
 * a recap paused go with it (declared_state.recap_id, on delete cascade).
 */
@Repository
class RecapStore {

    /** A block as answered: the days it held, and what was said of them (any of it may be absent). */
    record Kept(GapRecap.Kind kind, LocalDate from, List<LocalDate> days, GapRecap.Food food, GapRecap.Steps steps, Integer sessions,
            GapRecap.UsualPlan usualPlan) {

        static Kept of(GapRecap.Block block, GapRecap.BlockAnswer answer) {
            return new Kept(block.kind(), block.from(), block.days(), answer.food(), answer.steps(), answer.sessions(), answer.usualPlan());
        }
    }

    record Recap(UUID id, LocalDate lastLogOn, Instant answeredAt, List<Kept> blocks) {
    }

    private static final TypeReference<List<Kept>> BLOCKS = new TypeReference<>() {
    };

    private final JdbcClient jdbc;
    private final JsonMapper json;

    RecapStore(JdbcClient jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    /** Kept for this gap, replacing the one before for the same gap (and, by the cascade, the days it paused). */
    @Transactional
    UUID save(AccountId account, LocalDate lastLogOn, List<Kept> blocks, Instant now) {
        jdbc.sql("delete from decision.gap_recap where account_id = :account and last_log_on = :last")
                .param("account", account.value()).param("last", lastLogOn).update();
        UUID id = UUID.randomUUID();
        jdbc.sql("""
                insert into decision.gap_recap (id, account_id, last_log_on, answered_at, blocks)
                values (:id, :account, :last, :now, cast(:blocks as jsonb))""")
                .param("id", id).param("account", account.value()).param("last", lastLogOn).param("now", now.atOffset(ZoneOffset.UTC))
                .param("blocks", json.writeValueAsString(blocks)).update();
        return id;
    }

    Optional<Recap> of(AccountId account, LocalDate lastLogOn) {
        return all(account).stream().filter(recap -> recap.lastLogOn().equals(lastLogOn)).findFirst();
    }

    /** Every recap, oldest gap first (the export; the days of no sessions). */
    List<Recap> all(AccountId account) {
        return jdbc.sql("select id, last_log_on, answered_at, blocks from decision.gap_recap where account_id = :account order by last_log_on")
                .param("account", account.value())
                .query((row, n) -> new Recap(row.getObject("id", UUID.class), row.getObject("last_log_on", LocalDate.class),
                        row.getObject("answered_at", java.time.OffsetDateTime.class).toInstant(), json.readValue(row.getString("blocks"), BLOCKS)))
                .list();
    }

    /** The days, from {@code from} to {@code to}, of every block a recap answered with no sessions. */
    Set<LocalDate> noSessionDays(AccountId account, LocalDate from, LocalDate to) {
        Set<LocalDate> days = new TreeSet<>();
        all(account).stream().flatMap(recap -> recap.blocks().stream()).filter(block -> block.sessions() != null && block.sessions() == 0)
                .flatMap(block -> block.days().stream()).filter(day -> !day.isBefore(from) && !day.isAfter(to)).forEach(days::add);
        return days;
    }
}
