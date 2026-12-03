package app.keel.coach;

import app.keel.shared.AccountId;

/**
 * A tool the coach's model may call in a turn (ADR-277 #4): it reads, for the account, through a module's open reader, or
 * prepares a draft — it never writes (#3). Its name is its definition's in data/coach/tools.json, which says to the model what it
 * is for (K2); tier 2 (the call, targets, check-ins, program changes, deletions, subscription, consents, account) has none.
 */
interface CoachTool {

    String name();

    /** What the tool read, as the JSON text the model is given; the arguments are the model's JSON text, for the tool to check. */
    String run(AccountId account, String arguments);
}
