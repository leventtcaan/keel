-- A "not yet" (NO_DECISION_YET) never spends the free call and is never held back, whatever its reason (ADR-091 Ek 8). Before
-- this, a "not yet" made after the decision window was read (the weekly spine's "wait one more week", "no training this week",
-- a check-in answer needed; the calorie step's "profile", "fat estimate" or "plan target" needed, "too soon", or the dense data a
-- cut's step down needs) spent the account's free call, and the next real call was held back. This gives each such call's spend
-- back, opens the real calls held back in the place it took, and opens every held-back "not yet". Data only: no table or column
-- changes, so the previous image runs on it unchanged.
--
-- Which "not yet" spent: its reason is one of the read-window reasons below; "data_insufficient" only on a cut whose next review is
-- a week from the call (DecisionPipeline's dense-data step, not DataSufficiency's earlier gap, which is never read). The cycle
-- question and the safety net never spent. A call wiped with the health consent cannot be read, so its spend stays.
-- A spent "not yet" that was not held took a free place: as many of the account's held-back real calls as those, the earliest first,
-- are opened as kept (still PENDING: "Use this call" applies them). deploy/not-yet-free-calls.sql counts the same calls, read-only.
--
-- Idempotent: Flyway runs a versioned migration once, in one transaction; run again by hand after it succeeded, the refund and the
-- opening of real calls are skipped (read from the history) and the held flag of a "not yet" is already false.
-- The two first statements read the same "not yet" calls (the predicate is repeated: the data inventory reads update statements, not
-- a temporary table); the held flags they read are the ones before this migration, since the "not yet" ones change only last.

-- 1. The real calls held back in the free places a "not yet" took.
update decision.weekly_call
   set held_back = false
 where id in (select h.id
          from (select r.id, r.account_id, row_number() over (partition by r.account_id order by r.decided_at, r.week_of) as n
                  from decision.weekly_call r
                 where r.held_back
                   and r.decision -> 'action' ->> 'type' <> 'NO_DECISION_YET') h
          join (select n.account_id, count(*) as free_places
                  from decision.weekly_call n
                 where not n.held_back
                   and n.decision -> 'action' ->> 'type' = 'NO_DECISION_YET'
                   and not coalesce((n.decision ->> 'safety')::boolean, false)
                   and not exists (select 1 from jsonb_array_elements(n.decision -> 'reasons') r where r ->> 'rule' = 'cycle_check_needed')
                   and exists (select 1
                                 from jsonb_array_elements(n.decision -> 'reasons') r
                                where r ->> 'rule' in ('wait_one_more_week', 'no_training_this_week', 'check_in_needed_training',
                                                       'check_in_needed_recovery', 'check_in_needed_adherence', 'profile_needed',
                                                       'fat_estimate_needed', 'plan_target_needed', 'calorie_change_too_soon')
                                   or (r ->> 'rule' = 'data_insufficient' and n.snapshot ->> 'phase' = 'CUT'
                                       and (n.decision ->> 'nextReview')::date = (n.snapshot ->> 'today')::date + 7))
                 group by n.account_id) p on p.account_id = h.account_id
         where h.n <= p.free_places)
   and not exists (select 1 from flyway_schema_history f where f.version = '75' and f.success);

-- 2. Each spend of a "not yet" given back, held or not.
update subscription.free_call_use
   set used = greatest(used - s.calls, 0)
  from (select n.account_id, count(*) as calls
          from decision.weekly_call n
         where n.decision -> 'action' ->> 'type' = 'NO_DECISION_YET'
           and not coalesce((n.decision ->> 'safety')::boolean, false)
           and not exists (select 1 from jsonb_array_elements(n.decision -> 'reasons') r where r ->> 'rule' = 'cycle_check_needed')
           and exists (select 1
                         from jsonb_array_elements(n.decision -> 'reasons') r
                        where r ->> 'rule' in ('wait_one_more_week', 'no_training_this_week', 'check_in_needed_training',
                                               'check_in_needed_recovery', 'check_in_needed_adherence', 'profile_needed',
                                               'fat_estimate_needed', 'plan_target_needed', 'calorie_change_too_soon')
                           or (r ->> 'rule' = 'data_insufficient' and n.snapshot ->> 'phase' = 'CUT'
                               and (n.decision ->> 'nextReview')::date = (n.snapshot ->> 'today')::date + 7))
         group by n.account_id) s
 where free_call_use.account_id = s.account_id
   and not exists (select 1 from flyway_schema_history f where f.version = '75' and f.success);

-- 3. No "not yet" stays held back.
update decision.weekly_call
   set held_back = false
 where held_back
   and decision -> 'action' ->> 'type' = 'NO_DECISION_YET';
