-- The user's own daily targets (ADR-110, K-1310). A change is kept with when it was made, as a call is, so a day is judged
-- against the target it had (steps, protein) and an undo cannot put an older number back over the user's: `target_change`.
-- Calories are the plan's own number (decision.plan.target_kcal, moved by a change as by a calorie call); protein and steps
-- the user set are here (null: the engine's suggestion), as they can be set before the plan exists.
create table decision.target_change
(
    id           uuid primary key,
    account_id   uuid                     not null,
    changed_at   timestamp with time zone not null,
    field        text                     not null check (field in ('CALORIES', 'PROTEIN', 'STEPS')),
    before_value int check (before_value > 0),
    after_value  int check (after_value > 0),
    own          boolean                  not null
);
create index target_change_by_time on decision.target_change (account_id, changed_at desc);

create table decision.own_target
(
    account_id    uuid primary key,
    protein_g     int check (protein_g > 0),
    steps_per_day int check (steps_per_day > 0)
);
