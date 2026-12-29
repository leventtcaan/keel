package app.keel.training;

/**
 * What the person trains with, as the contract's ProgramEquipment (K-1583, ADR-289). Anything but a full gym is a kit of
 * data/program-kits.yaml, named there in lower case.
 */
public enum ProgramEquipment { FULL_GYM, DUMBBELLS, DUMBBELLS_AND_BENCH, BODYWEIGHT }
