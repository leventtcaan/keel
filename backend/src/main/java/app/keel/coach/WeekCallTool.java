package app.keel.coach;

import app.keel.decision.CallFacts;
import app.keel.decision.CallReader;
import app.keel.shared.AccountId;
import java.util.Optional;
import java.util.function.Function;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * get_week_call (ADR-277 #4): this week's call through decision's open reader — the action, the rules with their numbers, how sure it
 * is and this week's counts (CoachFacts.weekCall), no date. No call, or one only the engine tells (the safety net, the cycle question:
 * CallFacts.tellable), is none.
 */
@Component
class WeekCallTool implements CoachTool {

    private static final String NONE = "{\"call\":null}";

    private final Function<AccountId, Optional<CallFacts>> calls;

    @Autowired
    WeekCallTool(CallReader reader) {
        this(account -> reader.call(account, Optional.empty()));
    }

    WeekCallTool(Function<AccountId, Optional<CallFacts>> calls) {
        this.calls = calls;
    }

    @Override
    public String name() {
        return "get_week_call";
    }

    @Override
    public String run(AccountId account, String arguments) {
        return calls.apply(account).filter(CallFacts::tellable).map(CoachFacts::weekCall).orElse(NONE);
    }
}
