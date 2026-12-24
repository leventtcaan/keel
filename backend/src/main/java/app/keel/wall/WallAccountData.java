package app.keel.wall;

import app.keel.shared.AccountDataExport;
import app.keel.shared.AccountDeletionRequested;
import app.keel.shared.AccountId;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.stereotype.Component;

/** The wall's part of the user's data (K-214, V6): the line, the finish notes, the nods given and what was hidden go with the account
 * and are in its export. */
@Component
class WallAccountData implements AccountDataExport {

    private final WallStore store;

    WallAccountData(WallStore store) {
        this.store = store;
    }

    @ApplicationModuleListener
    void on(AccountDeletionRequested deletion) {
        store.deleteAccount(deletion.account());
    }

    @Override
    public String section() {
        return "wall";
    }

    @Override
    public Object export(AccountId account) {
        return store.export(account);
    }
}
