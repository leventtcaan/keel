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

    ConsentGate(ConsentEvents events, ConsentProperties properties) {
        this.events = events;
        this.properties = properties;
    }

    /**
     * Given, and to what is true now: the current text (or an earlier one it covers, ConsentProperties.covers), and for the
     * AI the current provider and data. A revised text or a new provider closes the gate until the user agrees again.
     */
    public boolean granted(AccountId account, ConsentKind kind) {
        return events.latest(account, kind).filter(event -> event.action() == ConsentEvents.Action.GRANTED
                && properties.holds(kind, event.textVersion(), event.provider(), event.dataTypes())).isPresent();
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

    /** Whether {@link #requireAi} would let the call go: asked before anything is counted for it (K-508). */
    public boolean grantedAi(AccountId account, String provider, String dataType) {
        return granted(account, ConsentKind.THIRD_PARTY_AI)
                && properties.ai().map(ai -> ai.provider().equals(provider) && ai.dataTypes().contains(dataType)).orElse(false);
    }

    /** CONSENT_REQUIRED unless the consent is given now. */
    public void require(AccountId account, ConsentKind kind) {
        if (!granted(account, kind)) {
            throw new ApiException(ErrorCode.CONSENT_REQUIRED);
        }
    }
}
