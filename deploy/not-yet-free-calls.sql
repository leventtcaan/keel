-- How many accounts a "not yet" took the free call from (ADR-091 Ek 8; V75 gives it back). Counts only: no account, no health
-- value. The same predicate as V75. Run read-only on the VPS, over SSH from the Mac:
--   ssh keel-vps "/opt/keel/deploy/kc exec -T -e PGOPTIONS='-c default_transaction_read_only=on' postgres \
--     psql -X -q -At -v ON_ERROR_STOP=1 -U keel -d keel" < deploy/not-yet-free-calls.sql
-- Before V75: affected_accounts is the number the bug reached. After it: the same calls are still there (the refund changes the
-- count, not the calls), held_not_yet is 0, and used_after_refund is what each affected account's count now reads, summed.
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
     group by c.account_id)
select 'affected_accounts', count(*) from spent s join subscription.free_call_use u using (account_id) where u.used > 0
union all
select 'not_yet_calls_that_spent', coalesce(sum(s.calls), 0) from spent s
union all
select 'used_after_refund', coalesce(sum(u.used), 0) from spent s join subscription.free_call_use u using (account_id)
union all
select 'held_not_yet', count(*) from decision.weekly_call where held_back and decision -> 'action' ->> 'type' = 'NO_DECISION_YET'
union all
select 'held_real_calls_of_affected', count(*)
  from decision.weekly_call c join spent s using (account_id)
 where c.held_back and c.decision -> 'action' ->> 'type' <> 'NO_DECISION_YET';
