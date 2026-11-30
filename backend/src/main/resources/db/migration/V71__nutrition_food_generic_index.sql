-- The generic foods (USDA's analysed and survey foods, the home dishes: every food not a product) by their own index (K-1410, ADR-210).
-- A query of short words only (et, su, un) is read in them alone: the trigram index cannot serve two letters, and a read of the
-- whole table for et took 32 s on production. About 14 thousand of 2.1 million rows, so the index is small; no data changes.
create index food_generic on nutrition.food (id) where source <> 'BRANDED';
