-- The user's own move carries the muscles it trains, main first (K-1381, ADR-180 #5): with them the engine reads it as a move
-- of its kind and region (the next session's target, the in-session table) and Progress counts it (strength, the muscle map,
-- weekly sets). Names from data/muscles.yaml, checked by the server; empty for a move made before 1.0.2, which stays as it was.
alter table training.custom_exercise add column muscles text[] not null default '{}';
