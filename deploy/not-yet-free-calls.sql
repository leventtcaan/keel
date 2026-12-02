-- How many accounts a "not yet" took the free call from before the fix (ADR-091 Ek 8; the server's NotYetRefund gives it back at
-- start). Counts only: no account, no health value. The same reading as NotYetRefund: a "not yet" made on a read window, after the
-- free calls were counted (V56) and before the fix (V75). Run read-only on the VPS, over SSH from the Mac:
--   ssh keel-vps "/opt/keel/deploy/kc exec -T -e PGOPTIONS='-c default_transaction_read_only=on' postgres \
--     psql -X -q -At -v ON_ERROR_STOP=1 -U keel -d keel" < deploy/not-yet-free-calls.sql
-- The calls stay after the refund (it changes the count and the held flag, not the call), so the history reads the same after it;
-- held_not_yet is 0 once the fixed server has started.
with spent as (
    select c.account_id, count(*) as calls
      from decision.weekly_call c
     where c.decision -> 'action' ->> 'type' = 'NO_DECISION_YET'
       and not coalesce((c.decision ->> 'safety')::boolean, false)
       and not exists (select 1 from jsonb_array_elements(c.decision -> 'reasons') r where r ->> 'rule' = 'cycle_check_needed')
       and exists (select 1
                     from jsonb_array_elements(c.decision -> 'reasons') r
                    where r ->> 'rule' in ('wait_one_more_week', 'no_training_this_week', 'check_in_needed_training',
                                           'check_in_needed_recovery', 'check_in_needed_adherence', 'profile_needed',
                                           'fat_estimate_needed', 'plan_target_needed', 'calorie_change_too_soon')
                       or (r ->> 'rule' = 'data_insufficient' and c.snapshot ->> 'phase' = 'CUT'
                           and (c.decision ->> 'nextReview')::date = (c.snapshot ->> 'today')::date + 7))
       and c.decided_at >= (select h.installed_on::timestamptz from flyway_schema_history h where h.version = '56' and h.success)
       and c.decided_at < coalesce((select h.installed_on::timestamptz from flyway_schema_history h where h.version = '75' and h.success),
                                   'infinity'::timestamptz)
     group by c.account_id)
select 'affected_accounts', count(*) from spent
union all
select 'not_yet_calls_that_spent', coalesce(sum(calls), 0) from spent
union all
select 'held_not_yet', count(*) from decision.weekly_call where held_back and decision -> 'action' ->> 'type' = 'NO_DECISION_YET';
