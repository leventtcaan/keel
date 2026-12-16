-- Marketing measurement (K-1528, ADR-280). An event gets two more closed fields: the answer to How did you hear about us?
-- (channel) and which share card was handed to the share sheet (kind); both are names from the contract's lists, never text.
alter table telemetry.product_event
    add column channel text,
    add column kind    text;

-- The steps before sign-in (ADR-280 #3): there is no account yet, so each is only a counter of the server's UTC day, the app
-- version, the name and, for the sign-in's end, its outcome. No account, no device identifier, no address, no phone time: a
-- count can never be tied to a person. Removed with the events' keep (keel.telemetry.events-keep, TelemetryCleanup).
create table telemetry.anonymous_count
(
    day         date    not null,
    app_version text    not null,
    name        text    not null,
    outcome     text,
    count       integer not null check (count > 0),
    constraint anonymous_count_key unique nulls not distinct (day, app_version, name, outcome)
);
