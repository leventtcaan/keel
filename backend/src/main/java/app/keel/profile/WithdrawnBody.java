package app.keel.profile;

import app.keel.consent.ConsentGate;
import app.keel.consent.ConsentKind;
import app.keel.consent.ConsentWithdrawn;
import app.keel.shared.AccountId;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sex, height, birth year and activity go with the health data consent (ADR-130 Ek 1); the basics stay, so training goes on. Only at the
 * word of a phone that can live with the basics alone ({@link BasicsPhones}): 1.0.4 would throw the person out to its first question,
 * and take the same answers again to let them back in. An account that withdrew there keeps the four until a newer app opens it.
 */
@Component
class WithdrawnBody {

    private static final BasicsPhones PHONES = BasicsPhones.fromClasspath();

    private final ProfileStore store;
    private final ConsentGate consents;

    WithdrawnBody(ProfileStore store, ConsentGate consents) {
        this.store = store;
        this.consents = consents;
    }

    /** In the withdrawal's own transaction (K-231). Its second pass runs outside a request, so it takes nothing here. */
    @EventListener
    void on(ConsentWithdrawn withdrawn) {
        if (withdrawn.kind() == ConsentKind.HEALTH_DATA && PHONES.knowBasics()) {
            store.clearBody(withdrawn.account());
        }
    }

    /**
     * What an earlier app's withdrawal left, when a newer one opens the account: it reads the profile at every start. The row is locked
     * before the consent is asked about, so answers being saved under a consent given again are seen with that consent, never deleted.
     */
    @Transactional
    public void clearIfWithdrawn(AccountId account) {
        if (PHONES.knowBasics() && consents.withdrawn(account, ConsentKind.HEALTH_DATA) && store.lockBody(account)
                && consents.withdrawn(account, ConsentKind.HEALTH_DATA)) {
            store.clearBody(account);
        }
    }
}
