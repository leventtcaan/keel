-- K-1501 (ADR-278): the recap a user gave on coming back after unlogged days, one per gap (the gap's last log day); sent again
-- for the same gap the newer replaces the older. Its answers are directions (less, more, the same), session counts and whether
-- the days were the usual plan, kept with each block's days: dated, low-confidence context that makes no log and changes no
-- target. Health data (GDPR Art. 9): behind the HEALTH_DATA consent, deleted with its withdrawal and with the account.
create table decision.gap_recap
(
    id          uuid primary key,
    account_id  uuid                     not null,
    last_log_on date                     not null,
    answered_at timestamp with time zone not null,
    blocks      jsonb                    not null,
    unique (account_id, last_log_on)
);

-- The days a recap said were not the usual plan pause like a declared state (ADR-038 #4), and go with the recap.
alter table decision.declared_state
    add column recap_id uuid references decision.gap_recap (id) on delete cascade;
create index declared_state_by_recap on decision.declared_state (recap_id);

alter table decision.declared_state drop constraint declared_state_kind_check;
alter table decision.declared_state
    add constraint declared_state_kind_check check (kind in ('TRAVELING', 'SICK', 'PAIN', 'BUSY', 'NEW_GYM', 'OFF_ROUTINE'));
