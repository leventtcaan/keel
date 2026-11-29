-- ADR-130 (K-1330): the foods to avoid are no longer kept. The stored lists go with the column; nothing reads them.
alter table profile.profile drop column food_avoid;
