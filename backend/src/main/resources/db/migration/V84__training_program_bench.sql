-- widens: adds DUMBBELLS_AND_BENCH
-- K-1583 (ADR-289): a program for dumbbells and a bench. Only widens what V83 allows, so the server before this one goes on working.
alter table training.program
    drop constraint program_equipment_check,
    add constraint program_equipment_check check (equipment in ('FULL_GYM', 'DUMBBELLS', 'DUMBBELLS_AND_BENCH'));
