-- What the app counts, the JavaScript errors it catches and what a person writes in Send feedback (K-1430, ADR-230). First
-- party, kept with the account (its random id, no name, no address) and deleted with it (V6); each row goes after its keep
-- (keel.telemetry.*, TelemetryCleanup). An event's columns are the contract's closed fields only: names and enums, a boolean,
-- a bounded duration. No weight, no calorie, no food, no search text (V3) — there is no column that could hold one.
create schema if not exists telemetry;

create table telemetry.product_event
(
    id          bigint generated always as identity primary key,
    account_id  uuid                     not null,
    name        text                     not null,
    occurred_at timestamp with time zone not null,
    received_at timestamp with time zone not null,
    app_version text                     not null,
    os_version  text                     not null,
    step        text,
    source      text,
    outcome     text,
    duration_ms int check (duration_ms between 0 and 600000),
    answer      text,
    changed     boolean,
    plan        text
);
create index product_event_by_time on telemetry.product_event (account_id, occurred_at);
create index product_event_by_name on telemetry.product_event (name, occurred_at);

-- A caught error, its text cleaned twice (the phone, then ClientText): a shape, not what a person typed.
create table telemetry.client_error
(
    id          bigint generated always as identity primary key,
    account_id  uuid                     not null,
    occurred_at timestamp with time zone not null,
    received_at timestamp with time zone not null,
    app_version text                     not null,
    os_version  text                     not null,
    fatal       boolean                  not null,
    error_name  text                     not null,
    message     text                     not null,
    frames      text[]                   not null,
    screen      text
);
create index client_error_by_time on telemetry.client_error (account_id, occurred_at);
create index client_error_by_received on telemetry.client_error (received_at);

create table telemetry.feedback
(
    id           uuid primary key,
    account_id   uuid                     not null,
    sent_at      timestamp with time zone not null,
    body         text                     not null check (length(body) between 1 and 2000),
    app_version  text                     not null,
    os_version   text                     not null,
    device_model text                     not null
);
create index feedback_by_time on telemetry.feedback (account_id, sent_at);
