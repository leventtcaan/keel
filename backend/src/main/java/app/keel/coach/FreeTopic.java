package app.keel.coach;

/**
 * What a message to the rule-based coach is about, without a subscription (ADR-279 #2; contract CoachFreeTopic). The first eight are the
 * chips the phone offers; the rest are read from the words only: a push on the call (it stands, U2), a doctor's matter (U6), an entry
 * said in words (the subscriber's coach drafts it) and none of these.
 */
enum FreeTopic {
    WHY_CALL(true),
    THIS_WEEK(true),
    WHAT_IF(true),
    PROTEIN(true),
    STEPS(true),
    TRAINING(true),
    WEIGHT(true),
    FOOD_LOGGING(true),
    PUSHBACK(false),
    HEALTH(false),
    LOG(false),
    UNKNOWN(false);

    private final boolean chip;

    FreeTopic(boolean chip) {
        this.chip = chip;
    }

    /** Whether the phone offers it as a ready question. */
    boolean chip() {
        return chip;
    }
}
