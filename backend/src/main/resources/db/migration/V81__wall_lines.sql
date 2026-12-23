-- The wall (K-1550, ADR-282): one line a person, kept as the ids of a pattern and a word (data/wall/lines.json), never as text;
-- who nodded at it and who hid it. No exercise, session, weight or language. All three go with the account; a line replaced or
-- taken down takes its nods and hides with it.
create schema wall;

create table wall.line
(
    account_id   uuid primary key,
    id           uuid                     not null unique,
    pattern      text                     not null,
    word         text,
    left_at      timestamp with time zone not null,
    nods_seen_at timestamp with time zone not null
);

create table wall.nod
(
    line_id    uuid                     not null references wall.line (id) on delete cascade,
    account_id uuid                     not null,
    nodded_at  timestamp with time zone not null,
    primary key (line_id, account_id)
);
create index nod_by_account on wall.nod (account_id);

create table wall.hidden_line
(
    line_id    uuid                     not null references wall.line (id) on delete cascade,
    account_id uuid                     not null,
    hidden_at  timestamp with time zone not null,
    primary key (line_id, account_id)
);
create index hidden_line_by_account on wall.hidden_line (account_id);
