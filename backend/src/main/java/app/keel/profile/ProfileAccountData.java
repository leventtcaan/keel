package app.keel.profile;

import app.keel.shared.AccountDataExport;
import app.keel.shared.AccountDeletionRequested;
import app.keel.shared.AccountId;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Profile's part of the user's data (K-214): the whole stored profile (the right of access covers what is kept, GDPR Art. 15).
 * It holds no health data since the foods to avoid went (ADR-130), so a consent's withdrawal leaves it as it is.
 */
@Component
class ProfileAccountData implements AccountDataExport {

    private final JdbcClient jdbc;
    private final ProfileStore store;
    private final JsonMapper json;

    ProfileAccountData(JdbcClient jdbc, ProfileStore store, JsonMapper json) {
        this.json = json;
        this.jdbc = jdbc;
        this.store = store;
    }

    @ApplicationModuleListener
    void on(AccountDeletionRequested deletion) {
        jdbc.sql("delete from profile.profile where account_id = :account").param("account", deletion.account().value()).update();
    }

    @Override
    public String section() {
        return "profile";
    }

    /**
     * The stored profile (its basics, when there is no more), with when onboarding finished and when the plan was first seen (K-990, K-993): kept for the
     * account, so exported (the inventory's onboarded_at, plan_seen_at).
     */
    @Override
    public Object export(AccountId account) {
        return store.find(account).<Object>map(profile -> profile).or(() -> store.basics(account)).<Object>map(profile -> {
            Map<String, Object> exported = new LinkedHashMap<>(json.convertValue(profile, new TypeReference<Map<String, Object>>() {
            }));
            store.onboardedAt(account).ifPresent(at -> exported.put("onboardedAt", at));
            store.planSeenAt(account).ifPresent(at -> exported.put("planSeenAt", at));
            return exported;
        }).orElse(Map.of());
    }
}
