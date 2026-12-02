package app.keel.decision;

import app.keel.shared.AccountId;
import app.keel.subscription.FreeCallUse;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Gives back the free call a "not yet" spent (ADR-091 Ek 8). Before the fix, a NO_DECISION_YET made after the decision window was
 * read counted as a full call: it spent the account's free call and the next real call was held back. At every start this reads
 * the "not yet" calls whose spend is unread ({@code spent_free_call} null: kept before the fix, or by the previous image after a
 * rollback), gives back each one that spent, opens as many of the account's held-back real calls as the free places those took
 * (the earliest first, kept as made: still PENDING, "Use this call" applies them), opens every held-back "not yet", and marks them
 * read. Read once: a second run finds nothing.
 *
 * <p>Which "not yet" spent is read from its reason, since the window read is not kept: one the weekly spine or the calorie step
 * makes after reading the window; {@code data_insufficient} only on a cut whose next review is a week from the call (the dense data a
 * step down needs, not the earlier gap, which never reads the window). Never the cycle question or the safety net, and nothing made
 * before the free calls were counted (V56).
 */
@Component
class NotYetRefund {

    private final JdbcClient jdbc;
    private final FreeCallUse freeCallUse;
    private final TransactionTemplate transaction;

    NotYetRefund(JdbcClient jdbc, FreeCallUse freeCallUse, PlatformTransactionManager transactions) {
        this.jdbc = jdbc;
        this.freeCallUse = freeCallUse;
        this.transaction = new TransactionTemplate(transactions);
    }

    @EventListener(ApplicationReadyEvent.class)
    void atStart() {
        giveBack();
    }

    private record Unread(UUID id, UUID account, boolean held, boolean spent) {
    }

    /**
     * The unread "not yet" calls, given back and marked read, in one transaction; returns how many spends were given back. A call is
     * claimed by the one statement that marks it read (its held flag as it was before, returned from the row it locked): a second
     * run, or another server starting at the same moment, claims nothing and gives nothing back.
     */
    int giveBack() {
        Integer given = transaction.execute(status -> giveBackClaimed(claim()));
        return given == null ? 0 : given;
    }

    /** Marks every unread "not yet" read and opens it; returns each as it was, with whether it spent. */
    private List<Unread> claim() {
        return jdbc.sql("""
                with unread as (
                select c.id, c.account_id, c.held_back,
                       coalesce(not coalesce((c.decision ->> 'safety')::boolean, false)
                           and not exists (select 1 from jsonb_array_elements(c.decision -> 'reasons') r where r ->> 'rule' = 'cycle_check_needed')
                           and exists (select 1
                                         from jsonb_array_elements(c.decision -> 'reasons') r
                                        where r ->> 'rule' in ('wait_one_more_week', 'no_training_this_week', 'check_in_needed_training',
                                                               'check_in_needed_recovery', 'check_in_needed_adherence', 'profile_needed',
                                                               'fat_estimate_needed', 'plan_target_needed', 'calorie_change_too_soon')
                                           or (r ->> 'rule' = 'data_insufficient' and c.snapshot ->> 'phase' = 'CUT'
                                               and (c.decision ->> 'nextReview')::date = (c.snapshot ->> 'today')::date + 7))
                           and c.decided_at >= (select h.installed_on::timestamptz from flyway_schema_history h where h.version = '56' and h.success),
                           false) as spent
                  from decision.weekly_call c
                 where c.spent_free_call is null
                   and c.decision -> 'action' ->> 'type' = 'NO_DECISION_YET'
                   for update of c skip locked)
                update decision.weekly_call w
                   set spent_free_call = false, held_back = false
                  from unread
                 where w.id = unread.id
                   and w.spent_free_call is null
                returning unread.id, unread.account_id, unread.held_back, unread.spent""")
                .query((row, n) -> new Unread(row.getObject("id", UUID.class), row.getObject("account_id", UUID.class), row.getBoolean("held_back"),
                        row.getBoolean("spent")))
                .list();
    }

    private int giveBackClaimed(List<Unread> unread) {
        Map<UUID, List<Unread>> byAccount = new LinkedHashMap<>();
        unread.forEach(call -> byAccount.computeIfAbsent(call.account(), account -> new ArrayList<>()).add(call));
        int given = 0;
        for (Map.Entry<UUID, List<Unread>> account : byAccount.entrySet()) {
            long spent = account.getValue().stream().filter(Unread::spent).count();
            long freePlaces = account.getValue().stream().filter(call -> call.spent() && !call.held()).count();
            if (freePlaces > 0) {
                jdbc.sql("""
                        update decision.weekly_call set held_back = false
                         where id in (select id from decision.weekly_call
                                       where account_id = :account and held_back and decision -> 'action' ->> 'type' <> 'NO_DECISION_YET'
                                       order by decided_at, week_of limit :places)""")
                        .param("account", account.getKey()).param("places", freePlaces).update();
            }
            if (spent > 0) {
                freeCallUse.giveBack(new AccountId(account.getKey()), spent);
                given += (int) spent;
            }
        }
        return given;
    }
}
