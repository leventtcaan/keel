-- What a cardio session was and how it felt (ADR-200 #3, #4): its kind (a bike, a walk outside...) and the talk test as the
-- person found it, and when it was kept. Kind and effort optional: a session without them is still cardio, and the sessions kept before have neither. No
-- incline, speed or level: those differ from machine to machine. Training data, as the session (ADR-007).
alter table training.cardio_session
    add column kind   text check (kind in ('BIKE', 'WALK', 'WALK_OUTSIDE', 'ROWER', 'STAIRS', 'CROSS_TRAINER', 'OTHER')),
    add column effort text check (effort in ('FULL_SENTENCES', 'SHORT_SENTENCES', 'FEW_WORDS')),
    -- When it was kept: the latest kind is the one logged last, also of two sessions on one day (ids are random).
    add column logged_at timestamptz not null default now();
