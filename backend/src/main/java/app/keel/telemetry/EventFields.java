package app.keel.telemetry;

/**
 * The contract's closed lists for a product event (ADR-230 #3): TelemetryContractTests keeps each the contract's enum of
 * the same name, value for value. An unknown value is refused when the body is read (400), never stored.
 */
final class EventFields {

    private EventFields() {
    }

    /** Contract ProductEventName. */
    enum ProductEventName {
        APP_OPENED, ONBOARDING_STEP, ONBOARDING_FINISHED, PAYWALL_VIEWED, PURCHASE_STARTED, PURCHASE_FINISHED, PURCHASE_RESTORED,
        WORKOUT_STARTED, WORKOUT_FINISHED, WEIGH_IN_LOGGED, MEAL_LOGGED, FOOD_SEARCHED, BARCODE_SCANNED, PROGRAM_DOCUMENT_READ,
        PROGRAM_IMPORTED, WALK_MAP_OPENED, COACH_MESSAGE_SENT, CALL_VIEWED, CALL_FEEDBACK, FEEDBACK_SENT
    }

    /** Contract OnboardingStep. */
    enum OnboardingStep {
        WELCOME, GOAL, EXPERIENCE, PROGRAM, OWN_PROGRAM, REVIEW, DAYS, CONSENT, ABOUT, ACTIVITY, WEIGHTS, PLAN
    }

    /** Contract EventSource. */
    enum EventSource {
        SETTINGS, LOCKED_CALL, FEATURE, COACH, SEARCH, BARCODE, PHOTO, WORDS, RECENT, FAVORITE, OWN_FOOD, RECIPE, OTHER
    }

    /** Contract EventOutcome. */
    enum EventOutcome {
        SUCCESS, EMPTY, FAILED, CANCELLED, OFFLINE
    }

    /** Contract CallFeedbackAnswer. */
    enum CallFeedbackAnswer {
        HELPED, NOT_SURE, DID_NOT_HELP
    }

    /** Contract PlanPeriod. */
    enum PlanPeriod {
        MONTHLY, YEARLY
    }
}
