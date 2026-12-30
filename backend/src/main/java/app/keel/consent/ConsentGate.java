package app.keel.consent;

import app.keel.shared.AccountId;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import org.springframework.stereotype.Service;

/**
 * Whether a feature may run for an account (K-204): a feature that needs a consent asks here first, every time, so a
 * withdrawal stops it at once. {@link ConsentWithdrawn} tells modules that keep something running (a sync, say).
 */
@Service
public class ConsentGate {

    private final ConsentEvents events;
    private final ConsentProperties properties;
    private final AppBuild app;

    ConsentGate(ConsentEvents events, ConsentProperties properties, AppBuild app) {
        this.events = events;
        this.properties = properties;
        this.app = app;
    }

    /**
     * Given, and to what is true now: the current text (or an earlier one it covers, ConsentProperties.covers), and for the
     * AI the current provider and data. A revised text or a new provider closes the gate until the user agrees again. Not
     * the app's build: the withdrawal sweep asks this outside any request before it deletes (ConsentWithdrawalSweep).
     */
    public boolean granted(AccountId account, ConsentKind kind) {
        return events.latest(account, kind).filter(event -> event.action() == ConsentEvents.Action.GRANTED
                && properties.holds(kind, event.textVersion(), event.provider(), event.dataTypes())).isPresent();
    }

    /**
     * Whether the person took this consent back and has not given it again. Not the opposite of {@link #granted}: a consent never
     * asked for, or given to a text that has since been revised, was not taken back, so nothing is deleted for it.
     */
    public boolean withdrawn(AccountId account, ConsentKind kind) {
        return events.latest(account, kind).filter(event -> event.action() == ConsentEvents.Action.WITHDRAWN).isPresent();
    }

    /**
     * Whether a yes to {@code textVersion} would stand now (K-1582): for a request made before there is an account to keep the
     * consent for. Never the AI's: that one is to a provider and data, and is only ever given by an account.
     */
    public boolean stands(ConsentKind kind, String textVersion) {
        return kind != ConsentKind.THIRD_PARTY_AI && textVersion != null && properties.holds(kind, textVersion, null, null);
    }

    /**
     * The AI consent, to this very provider and this data (V2, K-503, K-505): given now, to the provider and the data the
     * server states — and those are the call's. A call to another provider, or with data the user did not agree to send,
     * is refused like no consent at all.
     */
    public void requireAi(AccountId account, String provider, String dataType) {
        if (!grantedAi(account, provider, dataType)) {
            throw new ApiException(ErrorCode.CONSENT_REQUIRED);
        }
    }

    /**
     * Whether {@link #requireAi} would let the call go: asked before anything is counted for it (K-508). Only for an app the AI
     * is offered to (K-1487, ADR-277 Ek 10): from an older build, as on a server without a provider, no call goes.
     */
    public boolean grantedAi(AccountId account, String provider, String dataType) {
        return granted(account, ConsentKind.THIRD_PARTY_AI)
                && properties.offered(app.current()).map(ai -> ai.provider().equals(provider) && ai.dataTypes().contains(dataType)).orElse(false);
    }

    /** CONSENT_REQUIRED unless the consent is given now. */
    public void require(AccountId account, ConsentKind kind) {
        if (!granted(account, kind)) {
            throw new ApiException(ErrorCode.CONSENT_REQUIRED);
        }
    }
}
