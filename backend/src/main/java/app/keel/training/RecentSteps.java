package app.keel.training;

import app.keel.shared.AccountId;
import java.time.LocalDate;
import java.util.List;

/**
 * The steps of the days before today, one count a day that has one (ADR-200 #1): a gaining week's default cardio is left
 * out when they cover it (CardioPrescription.stepsCover, G2 K-42). Steps are measurement's and health data, so training asks
 * through this interface and decision answers (as CurrentPhase): none without the health data consent.
 */
public interface RecentSteps {

    /** The step counts of the {@code days} days before {@code today}, today not included (it is not over). */
    List<Integer> before(AccountId account, LocalDate today, int days);
}
