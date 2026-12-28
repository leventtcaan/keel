package app.keel.shared;

/**
 * The kinds of request that are limited (K-817, keel.rate-limit.groups.*): each is counted per account, or per address where
 * there is no account yet (sign-in). The numbers are configuration (K2); which routes belong to which group is the
 * {@link RateLimited} on the route.
 */
public enum RateLimitGroup {

    /** POST /v1/auth/apple: no session yet, so the connection's address. */
    SIGN_IN(Scope.ADDRESS),
    /** POST /v1/account/apple-revocation: each call is an ES256 signature and two calls to Apple (ADR-062). */
    APPLE_REVOCATION(Scope.ACCOUNT),
    /** The coach's words to the language model: a question and a meal in words, which cost a model call each. */
    COACH(Scope.ACCOUNT),
    /** POST /v1/meals/photo: decoded, cleaned and sent to the language model. */
    MEAL_PHOTO(Scope.ACCOUNT),
    /** POST /v1/telemetry/events and /errors (ADR-230): a phone's queued batches; a loop, not a person, runs past it. */
    TELEMETRY(Scope.ACCOUNT),
    /** POST /v1/feedback (ADR-230): a person writes a few, a script many. */
    FEEDBACK(Scope.ACCOUNT),
    /**
     * What a phone sends before it has an account, counted together by the address, like sign-in: POST /v1/auth/steps (ADR-280
     * #3) and POST /v1/auth/plan-preview (ADR-287 #5).
     */
    ANONYMOUS_TELEMETRY(Scope.ADDRESS),
    /** The wall's writes (ADR-282): a line, a nod, a hide; a person makes a handful a workout. */
    WALL(Scope.ACCOUNT);

    /** Who a count belongs to. */
    public enum Scope {
        /** The signed-in account (the session token's subject). */
        ACCOUNT,
        /** The connection's address, for a route anyone can call. */
        ADDRESS
    }

    private final Scope scope;

    RateLimitGroup(Scope scope) {
        this.scope = scope;
    }

    public Scope scope() {
        return scope;
    }
}
