-- widens: adds BODYWEIGHT
-- K-1593 (ADR-289 #8): a program for somebody with no equipment. Every row V84 allows still is, and the server before this one goes on working.
alter table training.program
    drop constraint program_equipment_check,
    add constraint program_equipment_check check (equipment in ('FULL_GYM', 'DUMBBELLS', 'DUMBBELLS_AND_BENCH', 'BODYWEIGHT'));
