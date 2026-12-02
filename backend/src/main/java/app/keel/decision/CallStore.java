package app.keel.decision;

import app.keel.engine.Phase;
import app.keel.shared.AccountId;
import app.keel.training.HeldMove;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.json.JsonMapper;

/** The plan and the calls (K-212). A call's Snapshot and decision are kept as JSON (jsonb), exactly as made. */
@Repository
class CallStore {

    /** DECLINED (K-963, ADR-077 #3): "Keep last week's plan" — kept on record, not applied; "Use this call" applies it. */
    enum Application { NOT_NEEDED, PENDING, APPLIED, UNDONE, DECLINED }

    /**
     * {@code stepsPerDay} null: no step target set yet, the starting one applies (K-216). {@code miniCutUntil} null: not on
     * a mini cut (K-227).
     */
    record Plan(Phase phase, LocalDate phaseStart, LocalDate planStart, Integer targetKcal, boolean observingMaintenance, Integer stepsPerDay,
            LocalDate miniCutUntil) {

        /** A plan not on a mini cut. */
        Plan(Phase phase, LocalDate phaseStart, LocalDate planStart, Integer targetKcal, boolean observingMaintenance, Integer stepsPerDay) {
            this(phase, phaseStart, planStart, targetKcal, observingMaintenance, stepsPerDay, null);
        }
    }

    /**
     * {@code appliedAt} and the plan before and after it are set once the call is applied; {@code undoneAt} once undone
     * (K-216); {@code declinedAt} while it is declined (K-963) — a call declined after it was applied keeps when that was.
     * {@code heldMove}: the move whose target a hold of the load changed, as the program had it when the call was applied
     * (K-1009); null for any other call.
     */
    record Call(UUID id, UUID clientId, LocalDate weekOf, LocalDate madeOn, Instant decidedAt, String parametersHash, StoredSnapshot snapshot,
            Map<String, Object> decision, Application application, Instant appliedAt, Instant undoneAt, Plan planBefore, Plan planAfter,
            Instant declinedAt, HeldMove heldMove) {

        /** A call with no move kept. */
        Call(UUID id, UUID clientId, LocalDate weekOf, LocalDate madeOn, Instant decidedAt, String parametersHash, StoredSnapshot snapshot,
                Map<String, Object> decision, Application application, Instant appliedAt, Instant undoneAt, Plan planBefore, Plan planAfter,
                Instant declinedAt) {
            this(id, clientId, weekOf, madeOn, decidedAt, parametersHash, snapshot, decision, application, appliedAt, undoneAt, planBefore, planAfter,
                    declinedAt, null);
        }

        /** A call as the engine made it, not applied yet. */
        Call(UUID id, UUID clientId, LocalDate weekOf, LocalDate madeOn, Instant decidedAt, String parametersHash, StoredSnapshot snapshot,
                Map<String, Object> decision, Application application) {
            this(id, clientId, weekOf, madeOn, decidedAt, parametersHash, snapshot, decision, application, null, null, null, null, null, null);
        }
    }

    /** What a call decided and whether it changed the plan, without its snapshot: enough to follow a hard stop (K-229). */
    record Outcome(Instant decidedAt, Application application, Map<String, Object> decision) {
    }

    private final JdbcClient jdbc;
    private final JsonMapper json;

    CallStore(JdbcClient jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    /** Serializes plan and target writes, also before the first plan exists. */
    void lockTargets(AccountId account) {
        jdbc.sql("select 1 from pg_advisory_xact_lock(hashtextextended(:scope, 0))")
                .param("scope", "decision.targets/" + account.value()).query(Integer.class).single();
    }

    Optional<Plan> plan(AccountId account) {
        return plan(account, "");
    }

    /**
     * The plan, its row locked until the transaction ends (K-1340): a change of direction and a call applied at the same moment
     * do not both write the plan from the same one.
     */
    Optional<Plan> lockedPlan(AccountId account) {
        return plan(account, " for update");
    }

    private Optional<Plan> plan(AccountId account, String lock) {
        return jdbc.sql("select * from decision.plan where account_id = :account" + lock).param("account", account.value())
                .query((row, n) -> new Plan(Phase.valueOf(row.getString("phase")), row.getObject("phase_start", LocalDate.class),
                        row.getObject("plan_start", LocalDate.class), row.getObject("target_kcal", Integer.class),
                        row.getBoolean("observing_maintenance"), row.getObject("steps_per_day", Integer.class),
                        row.getObject("mini_cut_until", LocalDate.class)))
                .optional();
    }

    /** The first plan; a plan written at the same moment by another request wins and is read back. */
    Plan start(AccountId account, Plan plan) {
        jdbc.sql("""
                insert into decision.plan (account_id, phase, phase_start, plan_start, target_kcal, observing_maintenance, steps_per_day,
                    mini_cut_until)
                values (:account, :phase, :phaseStart, :planStart, :target, :observing, :steps, :miniCutUntil) on conflict (account_id) do nothing""")
                .param("account", account.value()).param("phase", plan.phase().name()).param("phaseStart", plan.phaseStart())
                .param("planStart", plan.planStart()).param("target", plan.targetKcal()).param("observing", plan.observingMaintenance())
                .param("steps", plan.stepsPerDay()).param("miniCutUntil", plan.miniCutUntil()).update();
        return plan(account).orElseThrow();
    }

    /** The plan as a call left it (K-216). */
    void replace(AccountId account, Plan plan) {
        jdbc.sql("""
                update decision.plan set phase = :phase, phase_start = :phaseStart, plan_start = :planStart, target_kcal = :target,
                observing_maintenance = :observing, steps_per_day = :steps, mini_cut_until = :miniCutUntil where account_id = :account""")
                .param("account", account.value()).param("phase", plan.phase().name()).param("phaseStart", plan.phaseStart())
                .param("planStart", plan.planStart()).param("target", plan.targetKcal()).param("observing", plan.observingMaintenance())
                .param("steps", plan.stepsPerDay()).param("miniCutUntil", plan.miniCutUntil()).update();
    }

    /**
     * PENDING or DECLINED ("Use this call", K-963) → APPLIED with the plan before and after; false when the call was
     * neither. The row stays locked until the transaction ends, so of two requests applying at once only one changes the
     * plan (K-216).
     */
    boolean markApplied(AccountId account, UUID callId, Instant at, Plan before, Plan after, HeldMove held) {
        return jdbc.sql("""
                update decision.weekly_call set application = 'APPLIED', applied_at = :at, plan_before = cast(:before as jsonb),
                plan_after = cast(:after as jsonb), held_move = cast(:held as jsonb), declined_at = null
                where account_id = :account and id = :id and application in ('PENDING', 'DECLINED')""")
                .param("account", account.value()).param("id", callId).param("at", at.atOffset(ZoneOffset.UTC))
                .param("before", json.writeValueAsString(before)).param("after", json.writeValueAsString(after))
                .param("held", held == null ? null : json.writeValueAsString(held)).update() == 1;
    }

    /** APPLIED → UNDONE; false when the call was not APPLIED. */
    boolean markUndone(AccountId account, UUID callId, Instant at) {
        return jdbc.sql("""
                update decision.weekly_call set application = 'UNDONE', undone_at = :at
                where account_id = :account and id = :id and application = 'APPLIED'""")
                .param("account", account.value()).param("id", callId).param("at", at.atOffset(ZoneOffset.UTC)).update() == 1;
    }

    /**
     * PENDING or APPLIED → DECLINED (K-963); false when the call was neither. An applied call keeps when it was applied and
     * the plans around it: the caller puts the plan before back.
     */
    boolean markDeclined(AccountId account, UUID callId, Instant at) {
        return jdbc.sql("""
                update decision.weekly_call set application = 'DECLINED', declined_at = :at
                where account_id = :account and id = :id and application in ('PENDING', 'APPLIED')""")
                .param("account", account.value()).param("id", callId).param("at", at.atOffset(ZoneOffset.UTC)).update() == 1;
    }

    /** Keeps the call; false when this account already has one for that week or that clientId (the caller reads it back). */
    boolean keep(AccountId account, Call call) {
        return keep(account, call, false, false);
    }

    /**
     * Keeps the call, held back or not for an account without the subscription ({@code heldBack}: kept, not applied, shown as its week
     * only; K-1201), and whether it spent the free call ({@code spentFreeCall}, ADR-091 Ek 8: never null from here, see NotYetRefund).
     */
    boolean keep(AccountId account, Call call, boolean heldBack, boolean spentFreeCall) {
        return jdbc.sql("""
                insert into decision.weekly_call (id, account_id, client_id, week_of, made_on, decided_at, parameters_hash, snapshot, decision, application,
                    held_back, spent_free_call)
                values (:id, :account, :client, :week, :madeOn, :at, :hash, cast(:snapshot as jsonb), cast(:decision as jsonb), :application,
                    :heldBack, :spentFreeCall)
                on conflict do nothing""")
                .param("heldBack", heldBack).param("spentFreeCall", spentFreeCall)
                .param("id", call.id()).param("account", account.value()).param("client", call.clientId()).param("week", call.weekOf())
                .param("madeOn", call.madeOn()).param("at", call.decidedAt().atOffset(ZoneOffset.UTC)).param("hash", call.parametersHash())
                .param("snapshot", json.writeValueAsString(call.snapshot())).param("decision", json.writeValueAsString(call.decision()))
                .param("application", call.application().name()).update() == 1;
    }

    /** The ids of the account's calls held back for want of the subscription. */
    Set<UUID> heldBack(AccountId account) {
        return Set.copyOf(jdbc.sql("select id from decision.weekly_call where account_id = :account and held_back").param("account", account.value())
                .query(UUID.class).list());
    }

    /** Lifts the hold on every call of the account, once it has the subscription; the calls it held are read as any other now. */
    void releaseHeldBack(AccountId account) {
        jdbc.sql("update decision.weekly_call set held_back = false where account_id = :account and held_back").param("account", account.value()).update();
    }

    Optional<Call> byClient(AccountId account, UUID clientId) {
        return calls("account_id = :account and client_id = :client", Map.of("account", account.value(), "client", clientId), 1).stream().findFirst();
    }

    Optional<Call> byWeek(AccountId account, LocalDate weekOf) {
        return calls("account_id = :account and week_of = :week", Map.of("account", account.value(), "week", weekOf), 1).stream().findFirst();
    }

    Optional<Call> byId(AccountId account, UUID id) {
        return calls("account_id = :account and id = :id", Map.of("account", account.value(), "id", id), 1).stream().findFirst();
    }

    /**
     * The call, its row locked until the transaction ends: a second apply or undo of it waits, then reads the state the
     * first one left (K-220 review: it read PENDING, then the plan the first one changed, and refused a stale call).
     */
    Optional<Call> lockedById(AccountId account, UUID id) {
        return calls("account_id = :account and id = :id", Map.of("account", account.value(), "id", id), 1, " for update").stream().findFirst();
    }

    /** Newest first; {@code before} a call's id continues after it (the ledger's cursor). */
    List<Call> newestFirst(AccountId account, Optional<Call> before, int limit) {
        return before.map(after -> calls("account_id = :account and (decided_at, id) < (:at, :id)",
                        Map.of("account", account.value(), "at", after.decidedAt().atOffset(ZoneOffset.UTC), "id", after.id()), limit))
                .orElseGet(() -> calls("account_id = :account", Map.of("account", account.value()), limit));
    }

    /** The day the account's first call was made, where the consistency record begins (K-420). */
    Optional<LocalDate> firstMadeOn(AccountId account) {
        // Not min(): an aggregate answers one row even with no call, and single() refuses its null (K-420 review).
        return jdbc.sql("select made_on from decision.weekly_call where account_id = :account order by made_on limit 1")
                .param("account", account.value()).query(LocalDate.class).optional();
    }

    /** Every call of the account (the export, K-214). */
    List<Call> all(AccountId account) {
        return calls("account_id = :account", Map.of("account", account.value()), Integer.MAX_VALUE);
    }

    /** Every call of the account, as its outcome only: the snapshots are not read (K-229 review). */
    @SuppressWarnings("unchecked")
    List<Outcome> outcomes(AccountId account) {
        return jdbc.sql("""
                        select decided_at, application, decision::text as decision_json from decision.weekly_call
                        where account_id = :account order by decided_at desc, id desc""")
                .param("account", account.value())
                .query((row, n) -> new Outcome(row.getObject("decided_at", OffsetDateTime.class).toInstant(),
                        Application.valueOf(row.getString("application")), json.readValue(row.getString("decision_json"), Map.class)))
                .list();
    }

    /** What an applied call did to the plan: before and after. */
    record PlanStep(Instant appliedAt, Plan before, Plan after) {
    }

    /** The plan changes of the calls applied and not undone, oldest first: no snapshot read (K-229 review). */
    List<PlanStep> planSteps(AccountId account) {
        return jdbc.sql("""
                        select applied_at, plan_before::text as plan_before_json, plan_after::text as plan_after_json from decision.weekly_call
                        where account_id = :account and application = 'APPLIED' and plan_before is not null and plan_after is not null
                        order by applied_at, id""")
                .param("account", account.value())
                .query((row, n) -> new PlanStep(row.getObject("applied_at", OffsetDateTime.class).toInstant(), plan(row.getString("plan_before_json")),
                        plan(row.getString("plan_after_json"))))
                .list();
    }

    private List<Call> calls(String where, Map<String, Object> params, int limit) {
        return calls(where, params, limit, "");
    }

    @SuppressWarnings("unchecked")
    private List<Call> calls(String where, Map<String, Object> params, int limit, String lock) {
        return jdbc.sql("""
                        select *, snapshot::text as snapshot_json, decision::text as decision_json, plan_before::text as plan_before_json,
                        plan_after::text as plan_after_json, held_move::text as held_move_json
                        from decision.weekly_call""" + " where " + where + " order by decided_at desc, id desc limit :limit" + lock)
                .params(params).param("limit", limit)
                .query((row, n) -> new Call(row.getObject("id", UUID.class), row.getObject("client_id", UUID.class),
                        row.getObject("week_of", LocalDate.class), row.getObject("made_on", LocalDate.class),
                        row.getObject("decided_at", OffsetDateTime.class).toInstant(), row.getString("parameters_hash"),
                        json.readValue(row.getString("snapshot_json"), StoredSnapshot.class),
                        json.readValue(row.getString("decision_json"), Map.class), Application.valueOf(row.getString("application")),
                        instant(row.getObject("applied_at", OffsetDateTime.class)), instant(row.getObject("undone_at", OffsetDateTime.class)),
                        plan(row.getString("plan_before_json")), plan(row.getString("plan_after_json")),
                        instant(row.getObject("declined_at", OffsetDateTime.class)), held(row.getString("held_move_json"))))
                .list();
    }

    private HeldMove held(String kept) {
        return kept == null ? null : json.readValue(kept, HeldMove.class);
    }

    private Plan plan(String kept) {
        return kept == null ? null : json.readValue(kept, Plan.class);
    }

    private static Instant instant(OffsetDateTime at) {
        return at == null ? null : at.toInstant();
    }
}
