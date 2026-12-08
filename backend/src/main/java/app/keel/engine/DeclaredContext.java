package app.keel.engine;

/**
 * What life brought, as the user declared it for the week (K-516, ADR-038, L3 §4.2). Sickness and pain are health data
 * (GDPR Art. 9): an engine input only, never printed. Which of them are health data: {@link #isHealthData()}.
 */
public enum DeclaredContext {
    TRAVELING,
    SICK,
    PAIN,
    BUSY,
    NEW_GYM,
    /** The days a recap said were not the usual plan (ADR-278 #4): never declared, always over before today. */
    OFF_ROUTINE;

    /**
     * Whether the state is health data (K-1021, ADR-077 Ek 6): sickness and pain are, so they wait for the HEALTH_DATA consent
     * and go with it; traveling, a busy week and a new gym are calendar facts, kept without it. Spelled out per state, so a
     * state added later fails to compile here until someone decides which it is.
     */
    public boolean isHealthData() {
        return switch (this) {
            case SICK, PAIN -> true;
            case TRAVELING, BUSY, NEW_GYM, OFF_ROUTINE -> false;
        };
    }

    /**
     * Whether the user declares it through /v1/state (K-516): a recap's days are not declared, they come with the recap and go with
     * it (ADR-278 #4). Spelled out per state, as {@link #isHealthData()}.
     */
    public boolean declarable() {
        return switch (this) {
            case TRAVELING, SICK, PAIN, BUSY, NEW_GYM -> true;
            case OFF_ROUTINE -> false;
        };
    }
}
