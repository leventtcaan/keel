-- The product report (K-1433, ADR-230 #12): the north star, the funnel by sign-up week, who came back on days 1, 7 and 30
-- (K-1489), the money funnel, the onboarding's steps and where people stopped, where people heard of the app and the steps before
-- sign-in (ADR-280), the paywall's sources, feature use, the food
-- search's speed and failures, caught errors, the call's one question, and the feedback people wrote. Read-only, aggregates only: no account id is selected, and a group smaller than
-- keel.min_cell shows no figure (ADR-081's rule). Only the feedback section prints what people wrote, without who: it is for
-- the controller's eyes, written by tools/olcum_raporu.py to a page outside the repository (the repository is public).
-- Run by tools/olcum_raporu.py with psql --csv over SSH in a read-only session; ProductReportTests runs this same file on
-- synthetic rows. Each section starts with a line "#section <name>" (\echo), then its CSV.
--
-- Definitions:
--   real call      a decision.weekly_call whose action is not NO_DECISION_YET (U3), as weekly-report.sql.
--   north star     (K-1457, ADR-256) the real calls split: a changing call (not CONTINUE) the person could open (not held back by the
--                  lock), a CONTINUE they could open, and a call held back; then of the open changing calls, how many stayed applied
--                  and how many were put back (UNDONE or DECLINED). A call is applied by default as it is made (ADR-077 #3), so
--                  'applied' is only what was not put back, never a tap.
--   active         as weekly-report.sql: the person did something themselves that UTC day (a workout started, a manual cardio
--                  session, a manual weigh-in, a waist, a photo check, a meal, a check-in).
--   week 2 / 4     days 7..13 / 21..27 after the account's UTC day; only accounts old enough are counted.
--   back on day N  (K-1489, ADR-230 Ek 1) retention: on the UTC day N after the account's day (day 0), the person was active OR the
--                  app came to the front (APP_OPENED). The union, because each misses people: APP_OPENED exists only from the build
--                  that counts (ADR-230) and only while "Share usage" is on, and a person can open the app and log nothing. Counted
--                  only once day N is over; telemetry is kept 90 days, enough for day 30 of the oldest shown week.
--   went on        an onboarding step's people who also reached a later step in the flow's order (the flow branches, so
--                  "later", not "the next one"): its drop-off is people minus went on.
--   small groups   no total row (a hidden week could be found by subtracting the others from it); a week of fewer than
--                  keel.min_cell accounts shows only "under N".
--   recent         the last keel.recent_days days (default 30) before keel.report_as_of.
--
-- Parameters (set before running; defaults in params): keel.report_as_of (now), keel.cohort_weeks (8), keel.min_cell (5),
-- keel.recent_days (30), keel.feedback_rows (50).

\echo '#section north_star'
with params as (
    select coalesce(nullif(current_setting('keel.report_as_of', true), '')::timestamptz, now()) as as_of,
           coalesce(nullif(current_setting('keel.cohort_weeks', true), '')::int, 8)              as cohort_weeks,
           coalesce(nullif(current_setting('keel.min_cell', true), '')::int, 5)                  as min_cell
),
weeks as (
    select generate_series(date_trunc('week', p.as_of at time zone 'UTC')::date - p.cohort_weeks * 7,
                           date_trunc('week', p.as_of at time zone 'UTC')::date, interval '7 days')::date as week
    from params p
),
calls as (
    -- Applied and put back as they stood at the report's moment (applied_at, undone_at, declined_at); held back is the lock's state now
    -- (when a held call was released is not kept), said so on the report's page.
    select date_trunc('week', c.decided_at at time zone 'UTC')::date as week, c.account_id, c.held_back,
           c.decision -> 'action' ->> 'type' as action,
           c.applied_at <= p.as_of and not coalesce(c.undone_at <= p.as_of, false) as kept,
           coalesce(c.undone_at <= p.as_of, false) or coalesce(c.declined_at <= p.as_of, false) as put_back
    from decision.weekly_call c cross join params p
    where c.decided_at <= p.as_of and c.decision -> 'action' ->> 'type' <> 'NO_DECISION_YET'
),
called as (
    select week,
           count(distinct account_id) filter (where not held_back and action <> 'CONTINUE')                as changing,
           count(distinct account_id) filter (where not held_back and action = 'CONTINUE')                 as continuing,
           count(distinct account_id) filter (where held_back)                                            as held,
           count(*) filter (where not held_back and action <> 'CONTINUE' and kept)                        as kept,
           count(distinct account_id) filter (where not held_back and action <> 'CONTINUE' and kept)      as kept_people,
           count(*) filter (where not held_back and action <> 'CONTINUE' and put_back)                    as put_back,
           count(distinct account_id) filter (where not held_back and action <> 'CONTINUE' and put_back)  as put_back_people
    from calls
    group by 1
)
-- A call count is shown only when the people behind it reach the smallest cell (ADR-081), never on the calls alone.
select w.week::text as week,
       case when coalesce(c.changing, 0) >= p.min_cell then c.changing end            as people_with_a_changing_call,
       case when coalesce(c.continuing, 0) >= p.min_cell then c.continuing end        as people_with_a_continue,
       case when coalesce(c.held, 0) >= p.min_cell then c.held end                    as people_with_a_held_call,
       case when coalesce(c.kept_people, 0) >= p.min_cell then c.kept end             as changing_calls_kept,
       case when coalesce(c.put_back_people, 0) >= p.min_cell then c.put_back end     as changing_calls_put_back
from weeks w cross join params p left join called c on c.week = w.week
order by w.week desc;

\echo '#section funnel'
with params as (
    select coalesce(nullif(current_setting('keel.report_as_of', true), '')::timestamptz, now()) as as_of,
           coalesce(nullif(current_setting('keel.cohort_weeks', true), '')::int, 8)              as cohort_weeks,
           coalesce(nullif(current_setting('keel.min_cell', true), '')::int, 5)                  as min_cell
),
activity (account_id, on_day) as (
    select account_id, (started_at at time zone 'UTC')::date from training.workout where imported_from is null
    union all select account_id, day from training.cardio_session where source = 'MANUAL'
    union all select account_id, (measured_at at time zone 'UTC')::date from measurement.weigh_in where source = 'MANUAL'
    union all select account_id, measured_on from measurement.waist
    union all select account_id, taken_on from measurement.photo_check
    union all select account_id, (eaten_at at time zone 'UTC')::date from nutrition.meal
    union all select account_id, (decided_at at time zone 'UTC')::date from decision.weekly_call
),
started as (
    select a.id, (a.created_at at time zone 'UTC')::date as created_on,
           date_trunc('week', a.created_at at time zone 'UTC')::date as cohort, p.as_of
    from identity.account a cross join params p
    where a.created_at <= p.as_of
      and date_trunc('week', a.created_at at time zone 'UTC')::date >=
          (date_trunc('week', p.as_of at time zone 'UTC') - p.cohort_weeks * interval '7 days')::date
),
per_account as (
    select s.cohort,
           exists (select 1 from profile.profile f where f.account_id = s.id and f.onboarded_at is not null and f.onboarded_at <= s.as_of) as onboarded,
           exists (select 1 from training.workout w where w.account_id = s.id and w.imported_from is null and w.started_at <= s.as_of)   as worked_out,
           exists (select 1 from measurement.weigh_in m where m.account_id = s.id and m.source = 'MANUAL' and m.measured_at <= s.as_of)  as weighed_in,
           exists (select 1 from nutrition.meal n where n.account_id = s.id and n.eaten_at <= s.as_of)                                   as logged_a_meal,
           exists (select 1 from decision.weekly_call c where c.account_id = s.id and c.decided_at <= s.as_of
                                                          and c.decision -> 'action' ->> 'type' <> 'NO_DECISION_YET')                   as had_a_call,
           (s.created_on + 14) <= (s.as_of at time zone 'UTC')::date                                                                     as week_2_settled,
           exists (select 1 from activity x where x.account_id = s.id and x.on_day >= s.created_on + 7 and x.on_day < s.created_on + 14) as week_2_active,
           (s.created_on + 28) <= (s.as_of at time zone 'UTC')::date                                                                     as week_4_settled,
           exists (select 1 from activity x where x.account_id = s.id and x.on_day >= s.created_on + 21 and x.on_day < s.created_on + 28) as week_4_active
    from started s
),
grouped as (
    select cohort, count(*) as started,
           count(*) filter (where onboarded) as onboarded, count(*) filter (where worked_out) as worked_out,
           count(*) filter (where weighed_in) as weighed_in, count(*) filter (where logged_a_meal) as logged_a_meal,
           count(*) filter (where had_a_call) as had_a_call,
           count(*) filter (where week_2_settled) as week_2_eligible, count(*) filter (where week_2_settled and week_2_active) as week_2_active,
           count(*) filter (where week_4_settled) as week_4_eligible, count(*) filter (where week_4_settled and week_4_active) as week_4_active
    from per_account
    group by cohort
)
select g.cohort::text as cohort,
       case when g.started >= p.min_cell then g.started::text else 'under ' || p.min_cell end as started,
       case when g.started >= p.min_cell then g.onboarded end      as onboarded,
       case when g.started >= p.min_cell then g.worked_out end     as first_workout,
       case when g.started >= p.min_cell then g.weighed_in end     as first_weigh_in,
       case when g.started >= p.min_cell then g.logged_a_meal end  as first_meal,
       case when g.started >= p.min_cell then g.had_a_call end     as first_real_call,
       case when g.started >= p.min_cell and g.week_2_eligible >= p.min_cell then round(100.0 * g.week_2_active / g.week_2_eligible, 1) end as week_2_pct,
       case when g.started >= p.min_cell and g.week_4_eligible >= p.min_cell then round(100.0 * g.week_4_active / g.week_4_eligible, 1) end as week_4_pct
from grouped g cross join params p
order by g.cohort desc;

\echo '#section retention'
with params as (
    select coalesce(nullif(current_setting('keel.report_as_of', true), '')::timestamptz, now()) as as_of,
           coalesce(nullif(current_setting('keel.cohort_weeks', true), '')::int, 8)              as cohort_weeks,
           coalesce(nullif(current_setting('keel.min_cell', true), '')::int, 5)                  as min_cell
),
-- The funnel's "active" days and the days the app came to the front (see "back on day N" above).
back (account_id, on_day) as (
    select account_id, (started_at at time zone 'UTC')::date from training.workout where imported_from is null
    union all select account_id, day from training.cardio_session where source = 'MANUAL'
    union all select account_id, (measured_at at time zone 'UTC')::date from measurement.weigh_in where source = 'MANUAL'
    union all select account_id, measured_on from measurement.waist
    union all select account_id, taken_on from measurement.photo_check
    union all select account_id, (eaten_at at time zone 'UTC')::date from nutrition.meal
    union all select account_id, (decided_at at time zone 'UTC')::date from decision.weekly_call
    union all select account_id, (occurred_at at time zone 'UTC')::date from telemetry.product_event where name = 'APP_OPENED'
),
started as (
    select a.id, (a.created_at at time zone 'UTC')::date as created_on,
           date_trunc('week', a.created_at at time zone 'UTC')::date as cohort, (p.as_of at time zone 'UTC')::date as today
    from identity.account a cross join params p
    where a.created_at <= p.as_of
      and date_trunc('week', a.created_at at time zone 'UTC')::date >=
          (date_trunc('week', p.as_of at time zone 'UTC') - p.cohort_weeks * interval '7 days')::date
),
per_account as (
    select s.cohort,
           s.created_on + 1 < s.today                                                                    as day_1_over,
           exists (select 1 from back b where b.account_id = s.id and b.on_day = s.created_on + 1)         as day_1_back,
           s.created_on + 7 < s.today                                                                    as day_7_over,
           exists (select 1 from back b where b.account_id = s.id and b.on_day = s.created_on + 7)         as day_7_back,
           s.created_on + 30 < s.today                                                                   as day_30_over,
           exists (select 1 from back b where b.account_id = s.id and b.on_day = s.created_on + 30)        as day_30_back
    from started s
),
grouped as (
    select cohort, count(*) as started,
           count(*) filter (where day_1_over) as day_1_eligible, count(*) filter (where day_1_over and day_1_back) as day_1_back,
           count(*) filter (where day_7_over) as day_7_eligible, count(*) filter (where day_7_over and day_7_back) as day_7_back,
           count(*) filter (where day_30_over) as day_30_eligible, count(*) filter (where day_30_over and day_30_back) as day_30_back
    from per_account
    group by cohort
)
-- A share only: no count of who came back (with the week's size it would be the same figure), no total row (ADR-081 Ek 1).
select g.cohort::text as cohort,
       case when g.started >= p.min_cell then g.started::text else 'under ' || p.min_cell end as started,
       case when g.started >= p.min_cell and g.day_1_eligible >= p.min_cell then round(100.0 * g.day_1_back / g.day_1_eligible, 1) end    as day_1_pct,
       case when g.started >= p.min_cell and g.day_7_eligible >= p.min_cell then round(100.0 * g.day_7_back / g.day_7_eligible, 1) end    as day_7_pct,
       case when g.started >= p.min_cell and g.day_30_eligible >= p.min_cell then round(100.0 * g.day_30_back / g.day_30_eligible, 1) end as day_30_pct
from grouped g cross join params p
order by g.cohort desc;

\echo '#section money'
with params as (
    select coalesce(nullif(current_setting('keel.report_as_of', true), '')::timestamptz, now()) as as_of,
           coalesce(nullif(current_setting('keel.min_cell', true), '')::int, 5)                  as min_cell,
           coalesce(nullif(current_setting('keel.recent_days', true), '')::int, 30)              as recent_days
),
recent as (
    select e.* from telemetry.product_event e cross join params p
    where e.occurred_at <= p.as_of and e.occurred_at > p.as_of - p.recent_days * interval '1 day'
),
ladder (step, ord, people) as (
    select 'saw the plans', 1, count(distinct account_id) from recent where name = 'PAYWALL_VIEWED'
    union all select 'started a purchase', 2, count(distinct account_id) from recent where name = 'PURCHASE_STARTED'
    union all select 'finished a purchase', 3, count(distinct account_id) from recent where name = 'PURCHASE_FINISHED' and outcome = 'SUCCESS'
    union all select 'in a trial now', 4, count(*) from subscription.subscription cross join params p where status = 'TRIAL' and access_until > p.as_of
    union all select 'paying now', 5, count(*) from subscription.subscription cross join params p where status in ('ACTIVE', 'CANCELLED', 'BILLING_ISSUE') and access_until > p.as_of
)
select s.step, case when s.people >= p.min_cell then s.people end as people
from ladder s cross join params p order by s.ord;

\echo '#section onboarding_steps'
with params as (
    select coalesce(nullif(current_setting('keel.report_as_of', true), '')::timestamptz, now()) as as_of,
           coalesce(nullif(current_setting('keel.min_cell', true), '')::int, 5)                  as min_cell,
           coalesce(nullif(current_setting('keel.recent_days', true), '')::int, 30)              as recent_days
),
flow (in_order) as (
    select array['WELCOME', 'GOAL', 'EXPERIENCE', 'PROGRAM', 'OWN_PROGRAM', 'REVIEW', 'DAYS', 'CONSENT', 'ABOUT', 'ACTIVITY', 'WEIGHTS', 'PLAN',
                 'ONBOARDING_FINISHED']
),
seen as (
    select distinct e.account_id, coalesce(e.step, e.name) as step, array_position(f.in_order, coalesce(e.step, e.name)) as ord
    from telemetry.product_event e cross join params p cross join flow f
    where e.name in ('ONBOARDING_STEP', 'ONBOARDING_FINISHED') and e.occurred_at <= p.as_of
      and e.occurred_at > p.as_of - p.recent_days * interval '1 day'
),
reached as (
    -- went on: of this step's people, those seen at a later step (the last step and a step outside the list have none).
    select s.step, s.ord, count(*) as people,
           case when s.ord is not null and s.ord < (select cardinality(in_order) from flow)
                then count(*) filter (where exists (select 1 from seen l where l.account_id = s.account_id and l.ord > s.ord)) end as went_on
    from seen s
    group by s.step, s.ord
)
select r.step, case when r.people >= p.min_cell then r.people end as people,
       case when r.people >= p.min_cell then r.went_on end as went_on,
       case when r.people >= p.min_cell then round(100.0 * r.went_on / r.people, 1) end as went_on_pct
from reached r cross join params p
order by r.ord;

\echo '#section sources'
-- ADR-280 #5: the answer to "How did you hear about Next Call?" (each account's latest, in the recent days), then how far each
-- channel's people got. A channel of fewer than keel.min_cell people shows only "under N"; no total row (ADR-081 Ek 1).
with params as (
    select coalesce(nullif(current_setting('keel.report_as_of', true), '')::timestamptz, now()) as as_of,
           coalesce(nullif(current_setting('keel.min_cell', true), '')::int, 5)                  as min_cell,
           coalesce(nullif(current_setting('keel.recent_days', true), '')::int, 30)              as recent_days
),
answered as (
    select distinct on (e.account_id) e.account_id, e.channel, p.as_of
    from telemetry.product_event e cross join params p
    where e.name = 'SOURCE_ANSWERED' and e.channel is not null and e.occurred_at <= p.as_of
      and e.occurred_at > p.as_of - p.recent_days * interval '1 day'
    order by e.account_id, e.occurred_at desc, e.id desc
),
per_account as (
    select a.channel,
           exists (select 1 from profile.profile f where f.account_id = a.account_id and f.onboarded_at is not null and f.onboarded_at <= a.as_of) as onboarded,
           exists (select 1 from decision.weekly_call c where c.account_id = a.account_id and c.decided_at <= a.as_of
                                                          and c.decision -> 'action' ->> 'type' <> 'NO_DECISION_YET')                 as had_a_call,
           exists (select 1 from telemetry.product_event v where v.account_id = a.account_id and v.name = 'PAYWALL_VIEWED'
                                                             and v.occurred_at <= a.as_of)                                            as saw_the_plans,
           exists (select 1 from subscription.subscription s where s.account_id = a.account_id and s.status = 'TRIAL'
                                                               and s.access_until > a.as_of)                                          as in_a_trial,
           exists (select 1 from subscription.subscription s where s.account_id = a.account_id
                                                               and s.status in ('ACTIVE', 'CANCELLED', 'BILLING_ISSUE') and s.access_until > a.as_of) as paying
    from answered a
),
grouped as (
    select channel, count(*) as people,
           count(*) filter (where onboarded) as onboarded, count(*) filter (where had_a_call) as had_a_call,
           count(*) filter (where saw_the_plans) as saw_the_plans, count(*) filter (where in_a_trial) as in_a_trial,
           count(*) filter (where paying) as paying
    from per_account
    group by channel
)
select g.channel,
       case when g.people >= p.min_cell then g.people::text else 'under ' || p.min_cell end as people,
       case when g.people >= p.min_cell then g.onboarded end     as onboarded,
       case when g.people >= p.min_cell then g.had_a_call end    as first_real_call,
       case when g.people >= p.min_cell then g.saw_the_plans end as saw_the_plans,
       case when g.people >= p.min_cell then g.in_a_trial end    as in_a_trial_now,
       case when g.people >= p.min_cell then g.paying end        as paying_now
from grouped g cross join params p
order by g.people desc, g.channel;

\echo '#section before_sign_in'
-- ADR-280 #3: the daily counters before sign-in, summed over the recent days (UTC days up to the report's). They are totals,
-- never people: no account is in them. A total under keel.min_cell shows no figure.
with params as (
    select coalesce(nullif(current_setting('keel.report_as_of', true), '')::timestamptz, now()) as as_of,
           coalesce(nullif(current_setting('keel.min_cell', true), '')::int, 5)                  as min_cell,
           coalesce(nullif(current_setting('keel.recent_days', true), '')::int, 30)              as recent_days
),
totals as (
    select c.name, c.outcome, sum(c.count) as total
    from telemetry.anonymous_count c cross join params p
    where c.day <= (p.as_of at time zone 'UTC')::date and c.day > (p.as_of at time zone 'UTC')::date - p.recent_days
    group by c.name, c.outcome
)
select t.name as step, t.outcome, case when t.total >= p.min_cell then t.total end as total
from totals t cross join params p
order by array_position(array['WELCOME_VIEWED', 'DEMO_CALL_VIEWED', 'SIGN_IN_STARTED', 'SIGN_IN_FINISHED'], t.name), t.outcome nulls first;

\echo '#section features'
with params as (
    select coalesce(nullif(current_setting('keel.report_as_of', true), '')::timestamptz, now()) as as_of,
           coalesce(nullif(current_setting('keel.min_cell', true), '')::int, 5)                  as min_cell,
           coalesce(nullif(current_setting('keel.recent_days', true), '')::int, 30)              as recent_days
),
used as (
    select e.name, coalesce(e.source, e.outcome, '') as detail, count(distinct e.account_id) as people, count(*) as times
    from telemetry.product_event e cross join params p
    where e.name not in ('ONBOARDING_STEP', 'ONBOARDING_FINISHED', 'CALL_FEEDBACK') and e.occurred_at <= p.as_of
      and e.occurred_at > p.as_of - p.recent_days * interval '1 day'
    group by 1, 2
)
select u.name as event, u.detail, case when u.people >= p.min_cell then u.people end as people,
       case when u.people >= p.min_cell then u.times end as times
from used u cross join params p order by u.people desc, u.name, u.detail;

\echo '#section food_search'
with params as (
    select coalesce(nullif(current_setting('keel.report_as_of', true), '')::timestamptz, now()) as as_of,
           coalesce(nullif(current_setting('keel.min_cell', true), '')::int, 5)                  as min_cell,
           coalesce(nullif(current_setting('keel.recent_days', true), '')::int, 30)              as recent_days
),
searches as (
    select e.* from telemetry.product_event e cross join params p
    where e.name = 'FOOD_SEARCHED' and e.occurred_at <= p.as_of and e.occurred_at > p.as_of - p.recent_days * interval '1 day'
),
summary as (
    select count(*) as searches, count(distinct account_id) as people,
           count(*) filter (where outcome = 'EMPTY') as empty, count(*) filter (where outcome in ('FAILED', 'OFFLINE')) as failed,
           percentile_cont(0.5) within group (order by duration_ms) filter (where outcome in ('SUCCESS', 'EMPTY')) as p50,
           percentile_cont(0.95) within group (order by duration_ms) filter (where outcome in ('SUCCESS', 'EMPTY')) as p95
    from searches
)
select case when s.people >= p.min_cell then s.searches end as searches,
       case when s.people >= p.min_cell then s.people end as people,
       case when s.people >= p.min_cell and s.searches > 0 then round(100.0 * s.empty / s.searches, 1) end as empty_pct,
       case when s.people >= p.min_cell and s.searches > 0 then round(100.0 * s.failed / s.searches, 1) end as failed_pct,
       case when s.people >= p.min_cell then round(s.p50::numeric) end as p50_ms,
       case when s.people >= p.min_cell then round(s.p95::numeric) end as p95_ms
from summary s cross join params p;

\echo '#section errors'
with params as (
    select coalesce(nullif(current_setting('keel.report_as_of', true), '')::timestamptz, now()) as as_of,
           coalesce(nullif(current_setting('keel.min_cell', true), '')::int, 5)                  as min_cell,
           coalesce(nullif(current_setting('keel.recent_days', true), '')::int, 30)              as recent_days
),
grouped as (
    select e.app_version, e.error_name, e.message, bool_or(e.fatal) as fatal, count(*) as times, count(distinct e.account_id) as people,
           max(e.screen) as a_screen
    from telemetry.client_error e cross join params p
    where e.received_at <= p.as_of and e.received_at > p.as_of - p.recent_days * interval '1 day'
    group by 1, 2, 3
)
-- An error's text is its cleaned shape (ClientText), so it is shown whatever the group's size; who had it never is.
select g.app_version, g.error_name, g.message, g.fatal, g.times,
       case when g.people >= p.min_cell then g.people::text else 'under ' || p.min_cell end as people, g.a_screen as screen
from grouped g cross join params p order by g.fatal desc, g.times desc limit 25;

\echo '#section call_feedback'
with params as (
    select coalesce(nullif(current_setting('keel.report_as_of', true), '')::timestamptz, now()) as as_of,
           coalesce(nullif(current_setting('keel.min_cell', true), '')::int, 5)                  as min_cell,
           coalesce(nullif(current_setting('keel.recent_days', true), '')::int, 30)              as recent_days
),
answers as (
    select case when e.changed then 'moved the plan' else 'kept the plan' end as call, e.answer, count(*) as answers,
           count(distinct e.account_id) as people
    from telemetry.product_event e cross join params p
    where e.name = 'CALL_FEEDBACK' and e.occurred_at <= p.as_of and e.occurred_at > p.as_of - p.recent_days * interval '1 day'
    group by 1, 2
)
select a.call, a.answer, case when a.people >= p.min_cell then a.answers end as answers
from answers a cross join params p order by a.call, a.answer;

\echo '#section feedback'
with params as (
    select coalesce(nullif(current_setting('keel.report_as_of', true), '')::timestamptz, now()) as as_of,
           coalesce(nullif(current_setting('keel.recent_days', true), '')::int, 30)              as recent_days,
           coalesce(nullif(current_setting('keel.feedback_rows', true), '')::int, 50)            as feedback_rows
)
select (f.sent_at at time zone 'UTC')::date::text as day, f.app_version, f.device_model,
       regexp_replace(f.body, '\s+', ' ', 'g') as text
from telemetry.feedback f cross join params p
where f.sent_at <= p.as_of and f.sent_at > p.as_of - p.recent_days * interval '1 day'
order by f.sent_at desc
limit (select feedback_rows from params);
