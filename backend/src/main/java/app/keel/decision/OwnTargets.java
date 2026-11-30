package app.keel.decision;

import app.keel.engine.Parameters;
import app.keel.shared.AccountId;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.TreeMap;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * User-set protein and steps, the user's calories before the plan exists (ADR-110 Ek 2: the first plan starts from them), and the ledger of
 * every manual target change (ADR-110).
 */
@Repository
class OwnTargets {

    enum Field { CALORIES, PROTEIN, STEPS }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Values(Integer proteinG, Integer stepsPerDay) {
        static final Values NONE = new Values(null, null);

        int steps(CallStore.Plan plan, Parameters parameters) {
            return stepsPerDay == null ? PlanChange.steps(plan, parameters) : stepsPerDay;
        }
    }

    record Change(UUID id, Instant changedAt, Field field, Integer beforeValue, Integer afterValue, boolean own) {
        Integer override() {
            return own ? afterValue : null;
        }
    }

    private final JdbcClient jdbc;

    OwnTargets(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    Values values(AccountId account) {
        return jdbc.sql("select protein_g, steps_per_day from decision.own_target where account_id = :account")
                .param("account", account.value())
                .query((row, n) -> new Values(row.getObject("protein_g", Integer.class), row.getObject("steps_per_day", Integer.class)))
                .optional().orElse(Values.NONE);
    }

    void save(AccountId account, Values values) {
        jdbc.sql("""
                insert into decision.own_target (account_id, protein_g, steps_per_day) values (:account, :protein, :steps)
                on conflict (account_id) do update set protein_g = excluded.protein_g, steps_per_day = excluded.steps_per_day""")
                .param("account", account.value()).param("protein", values.proteinG()).param("steps", values.stepsPerDay()).update();
    }

    /** The calories the user set before the first plan (ADR-110 Ek 2); none once the plan holds them, or never set. */
    Optional<Integer> startingKcal(AccountId account) {
        return jdbc.sql("select kcal from decision.own_target where account_id = :account").param("account", account.value())
                .query((row, n) -> Optional.ofNullable(row.getObject("kcal", Integer.class))).optional().flatMap(kcal -> kcal);
    }

    /** Sets (or, with null, clears) the calories before the first plan; protein and steps stay as they are. */
    void saveStartingKcal(AccountId account, Integer kcal) {
        jdbc.sql("""
                insert into decision.own_target (account_id, kcal) values (:account, :kcal)
                on conflict (account_id) do update set kcal = excluded.kcal""")
                .param("account", account.value()).param("kcal", kcal).update();
    }

    void record(AccountId account, Instant at, Field field, int before, int after, boolean own) {
        jdbc.sql("""
                insert into decision.target_change (id, account_id, changed_at, field, before_value, after_value, own)
                values (:id, :account, :at, :field, :before, :after, :own)""")
                .param("id", UUID.randomUUID()).param("account", account.value()).param("at", at.atOffset(ZoneOffset.UTC))
                .param("field", field.name()).param("before", before).param("after", after).param("own", own).update();
    }

    List<Change> changes(AccountId account, Field field) {
        return jdbc.sql("""
                select id, changed_at, field, before_value, after_value, own from decision.target_change
                where account_id = :account and (cast(:field as text) is null or field = :field) order by changed_at, id""")
                .param("account", account.value()).param("field", field == null ? null : field.name())
                .query((row, n) -> new Change(row.getObject("id", UUID.class), row.getObject("changed_at", OffsetDateTime.class).toInstant(),
                        Field.valueOf(row.getString("field")), row.getObject("before_value", Integer.class),
                        row.getObject("after_value", Integer.class), row.getBoolean("own"))).list();
    }

    /** The change that cleared the user's number at exactly {@code at} (a call applied then, ADR-110 Ek 1 #4), if any. */
    Optional<Change> clearedAt(AccountId account, Field field, Instant at) {
        return changes(account, field).stream().filter(change -> !change.own() && change.changedAt().equals(at)).reduce((first, second) -> second);
    }

    boolean caloriesChangedAfter(AccountId account, Instant at) {
        return jdbc.sql("""
                select exists (select 1 from decision.target_change where account_id = :account and field = 'CALORIES' and changed_at > :at)""")
                .param("account", account.value()).param("at", at.atOffset(ZoneOffset.UTC)).query(Boolean.class).single();
    }

    Function<LocalDate, Optional<Integer>> overridesByDay(AccountId account, Field field, ZoneId zone) {
        var byDay = new TreeMap<LocalDate, Change>();
        changes(account, field).forEach(change -> byDay.put(change.changedAt().atZone(zone).toLocalDate(), change));
        return day -> Optional.ofNullable(byDay.floorEntry(day)).map(entry -> entry.getValue().override());
    }

    CallChanges.StepOverrides stepOverrides(AccountId account, CallStore.Call call) {
        List<Change> steps = changes(account, Field.STEPS);
        Instant at = call.appliedAt();
        Instant restoredAt = call.undoneAt() == null ? call.declinedAt() : call.undoneAt();
        return new CallChanges.StepOverrides(stepsAt(steps, at.minusNanos(1)), stepsAt(steps, at), stepsAt(steps, restoredAt));
    }

    private static Integer stepsAt(List<Change> changes, Instant at) {
        if (at == null) {
            return null;
        }
        return changes.reversed().stream().filter(change -> !change.changedAt().isAfter(at)).findFirst().map(Change::override).orElse(null);
    }
}
