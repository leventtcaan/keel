package app.keel.subscription;

import app.keel.shared.AccountId;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * The introductory coach questions an account without a subscription asked while there were any (ADR-092 #7; gone with ADR-279 #1:
 * no question without a subscription reaches the model). Only read now, for the person's export; gone with the account.
 */
@Service
public class CoachTrialUse {

    private final JdbcClient jdbc;

    CoachTrialUse(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public int used(AccountId account) {
        return jdbc.sql("select used from subscription.coach_trial_use where account_id = :account").param("account", account.value()).query(Integer.class)
                .optional().orElse(0);
    }
}
