-- Health data text 8 no longer names active energy (ADR-276, the product owner's decision of 3 Dec 2026): the watch's energy an
-- earlier app kept with a cardio session read from Apple Health is deleted for good. The session itself is training data and
-- stays (ADR-007). The column stays, empty: the previous image runs on it unchanged after a rollback.
update training.cardio_session
set active_energy_kcal = null
where active_energy_kcal is not null;
