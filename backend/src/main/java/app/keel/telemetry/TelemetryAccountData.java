package app.keel.telemetry;

import app.keel.shared.AccountDataExport;
import app.keel.shared.AccountDeletionRequested;
import app.keel.shared.AccountId;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.stereotype.Component;

/** Telemetry's part of the user's data (K-214, V6): every event, caught error and feedback goes with the account and is in its export. */
@Component
class TelemetryAccountData implements AccountDataExport {

    private final TelemetryStore store;

    TelemetryAccountData(TelemetryStore store) {
        this.store = store;
    }

    @ApplicationModuleListener
    void on(AccountDeletionRequested deletion) {
        store.deleteAccount(deletion.account());
    }

    @Override
    public String section() {
        return "telemetry";
    }

    @Override
    public Object export(AccountId account) {
        return store.export(account);
    }
}
