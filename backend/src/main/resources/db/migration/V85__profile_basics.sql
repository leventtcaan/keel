-- K-1588 (ADR-287 Ek 1): an account without the health answers. Sex, height and birth year are all there or none is; every row so far has all three.
-- The server before this one can't read a row with none (it answers 500 for that account). No app out today makes one; once one does, roll back no further than this release.
alter table profile.profile
    alter column sex drop not null,
    alter column height_cm drop not null,
    alter column birth_year drop not null,
    add constraint profile_body_whole check (num_nonnulls(sex, height_cm, birth_year) in (0, 3));
