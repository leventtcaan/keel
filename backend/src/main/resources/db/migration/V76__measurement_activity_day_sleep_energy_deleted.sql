-- Health data text 8 no longer names sleep and active energy (ADR-276, the product owner's decision of 3 Dec 2026): what an
-- earlier app sent of them is deleted for good. The app stopped reading them (K-1271); the 1.0.0 app still sends them, and the
-- server now takes them and keeps none. A day keeps its steps; a day without steps held nothing else, so it goes. The columns
-- stay, empty: the previous image runs on them unchanged after a rollback.
update measurement.activity_day
set sleep_minutes      = null,
    active_energy_kcal = null
where sleep_minutes is not null
   or active_energy_kcal is not null;

delete from measurement.activity_day where steps is null;
