-- The floor (K-1562, ADR-284): finish notes beside the lines, and hiding a person instead of one line. Only new tables and
-- indexes: the image before this one still runs on them.
-- A finish note is the id of one sentence (data/wall/lines.json, notes), never text and nothing of the workout; one a UTC day an
-- account, gone after keel.wall.note-keep. Its nods and hides go with it, as a line's do.
create table wall.note
(
    id         uuid primary key,
    account_id uuid                     not null,
    note       text                     not null,
    shared_on  date                     not null,
    shared_at  timestamp with time zone not null,
    unique (account_id, shared_on)
);
create index note_by_time on wall.note (shared_at);

create table wall.note_nod
(
    note_id    uuid                     not null references wall.note (id) on delete cascade,
    account_id uuid                     not null,
    nodded_at  timestamp with time zone not null,
    primary key (note_id, account_id)
);
create index note_nod_by_account on wall.note_nod (account_id);
create index note_nod_by_time on wall.note_nod (nodded_at);

create table wall.hidden_note
(
    note_id    uuid                     not null references wall.note (id) on delete cascade,
    account_id uuid                     not null,
    hidden_at  timestamp with time zone not null,
    primary key (note_id, account_id)
);
create index hidden_note_by_account on wall.hidden_note (account_id);

-- Who never wants to see anything by whom. The reader is never told the second account; it goes when either account does.
create table wall.hidden_person
(
    account_id        uuid                     not null,
    hidden_account_id uuid                     not null,
    hidden_at         timestamp with time zone not null,
    primary key (account_id, hidden_account_id),
    check (account_id <> hidden_account_id)
);
create index hidden_person_by_hidden on wall.hidden_person (hidden_account_id);

-- Newest first, and the nods of this week.
create index line_by_time on wall.line (left_at);
create index nod_by_time on wall.nod (nodded_at);
