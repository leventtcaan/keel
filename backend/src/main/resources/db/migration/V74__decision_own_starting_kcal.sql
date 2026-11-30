-- The calories the user sets before the first check-in (ADR-110 Ek 2, K-1415): there is no plan row yet to hold them, so they are kept
-- with the user's protein and steps until the first plan starts from them (then the plan holds them and this is cleared). Null: the
-- engine's starting target. Health data, like the rest of the table (HEALTH_DATA).
alter table decision.own_target add column kcal int check (kcal > 0);
