-- K-1583 (ADR-288): what the program was made for, so an added day, a swap and the review keep to it. Null: never said, a full
-- gym, as every program before this and every one an earlier version of the app asks for.
alter table training.program
    add column equipment text check (equipment in ('FULL_GYM', 'DUMBBELLS'));
