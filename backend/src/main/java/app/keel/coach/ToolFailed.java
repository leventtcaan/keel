package app.keel.coach;

/**
 * A coach tool that failed while it read (K-1479, ADR-277 Ek 1 (f)): a failure of ours, not the model's, so the turn ends in the
 * engine's words and the use is given back, as for a provider that is down (Explanation). Its message names nothing the tool was
 * asked or read (V3); the cause stays for the failure log, which writes its type and place only (SafeLog).
 */
final class ToolFailed extends RuntimeException {

    ToolFailed(RuntimeException cause) {
        super("a coach tool failed", cause);
    }
}
