-- K-1588 (ADR-287 Ek 1): an account without the health answers. Sex, height and birth year are all there or none is; every row so far has all three.
alter table profile.profile
    alter column sex drop not null,
    alter column height_cm drop not null,
    alter column birth_year drop not null,
    add constraint profile_body_whole check (num_nonnulls(sex, height_cm, birth_year) in (0, 3));
