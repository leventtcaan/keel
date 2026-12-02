package app.keel.decision;

import app.keel.engine.ActionType;
import app.keel.engine.SafetyHold;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.core.io.ClassPathResource;
import org.yaml.snakeyaml.LoaderOptions;
import org.yaml.snakeyaml.Yaml;

/**
 * Which weekly calls the free account may keep (ADR-091 Ek 1, K-1201): logging is free, the call is what the subscription
 * pays for. A <b>full call</b> is one made on a decision window that was read ({@code DecisionPipeline.windowRead}); the first
 * {@code free_full_calls} of an account (data/parameters/quota.yaml: a product limit, K2) are free, the next ones are held
 * back until the account has the subscription. The safety net and the cycle question are never full: never held, never
 * spending the allowance (U6). Nor is any "not yet" (NO_DECISION_YET), whatever its reason: it recommends nothing, so it is never
 * held, its reason is always shown, and it leaves the free call to the first call that recommends something (ADR-091 Ek 8).
 */
record FreeCalls(int allowance) {

    private static final String KEY = "free_full_calls";

    static FreeCalls fromClasspath() {
        LoaderOptions strict = new LoaderOptions();
        strict.setAllowDuplicateKeys(false);
        try (InputStream in = new ClassPathResource("data/parameters/quota.yaml").getInputStream()) {
            Map<String, Object> document = new Yaml(strict).load(in);
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> parameters = (List<Map<String, Object>>) document.get("parameters");
            return new FreeCalls(parameters.stream().filter(parameter -> KEY.equals(parameter.get("key"))).map(parameter -> parameter.get("value"))
                    .filter(value -> value instanceof Integer whole && whole >= 0).map(Integer.class::cast).findFirst()
                    .orElseThrow(() -> new IllegalStateException("quota.yaml: " + KEY + " is missing or not a whole number of at least 0")));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /**
     * The calls that take load off, never held and never spending the allowance (ADR-091 Ek 1; the product owner's nod is pending): a fatigued
     * user is not denied a lighter week, a week off, a hold of the load or the recovery fix.
     */
    private static final Set<String> LOAD_REDUCING = Set.of(ActionType.DELOAD.name(), ActionType.FULL_REST_WEEK.name(),
            ActionType.STOP_LOAD_INCREASE.name(), ActionType.FIX_RECOVERY.name());

    /**
     * Whether the kept call is a full one: the window was read, it recommends something (no "not yet", ADR-091 Ek 8), it rests on
     * neither the safety net nor the cycle question, and it is no call that takes load off.
     */
    @SuppressWarnings("unchecked")
    static boolean full(boolean windowRead, Map<String, Object> kept) {
        Object type = ((Map<String, Object>) kept.getOrDefault("action", Map.of())).get("type");
        return windowRead && !ActionType.NO_DECISION_YET.name().equals(type) && !SafetyCalls.restsOnTheSafetyNet(kept)
                && !waitsForTheCycleQuestion(kept) && !LOAD_REDUCING.contains(type);
    }

    /** What a call just made does to the free allowance: whether it spends one, and whether it is held back (checkIn's one path). */
    record Use(boolean spends, boolean heldBack) {
    }

    /** The {@link Use} of a call just made: full calls spend the allowance; only a full one past it may be held back. */
    Use use(boolean lockAware, boolean windowRead, Map<String, Object> kept, long earlierFull, boolean entitled) {
        boolean full = full(windowRead, kept);
        return new Use(full, heldBack(lockAware, full, earlierFull, entitled));
    }

    @SuppressWarnings("unchecked")
    private static boolean waitsForTheCycleQuestion(Map<String, Object> kept) {
        return ((List<Map<String, Object>>) kept.getOrDefault("reasons", List.of())).stream()
                .anyMatch(reason -> SafetyHold.CYCLE_CHECK_NEEDED.value().equals(reason.get("rule")));
    }

    /**
     * Whether a call just made is held back: full, the account's free ones used up ({@code earlierFull} before it), no
     * subscription now, and a phone that said it can show a locked call ({@code lockAware}). A call from a phone that did not
     * is full all the same (it spends the allowance, the same on every device) but never held back (ADR-091 Ek 1).
     */
    boolean heldBack(boolean lockAware, boolean full, long earlierFull, boolean entitled) {
        return lockAware && full && !entitled && earlierFull >= allowance;
    }
}
