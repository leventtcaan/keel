package app.keel.engine;

import java.time.LocalDate;
import java.util.Optional;

/**
 * The first call on the scale's own history (K-1450, ADR-053 Ek 1): someone whose smart scale already wrote weeks of weigh-ins to
 * Apple Health does not wait three or four weeks for the window to fill again inside the app. At the first call ever, the plan starts
 * on the first day of the decision window ({@code decision_window_days}, men 21, women 28: J1 D1) when every whole week of that window,
 * read with the history, has {@code min_weighins_per_week} weigh-ins (H1 §3.4, the same count the first deficit's observation needs,
 * K-1203). The engine then reads that window as it reads any other: the safety net, the observation's end, the spine and the ladder
 * with all their floors. Anything thinner and the plan starts today, as before (ADR-053 #1): sparse history is still seen, not decided on.
 *
 * <p>The window is the decision window itself, not the shorter maintenance observation: a history is the user's own eating, not the
 * starting estimate being watched, so it is read over the full window the call would read anyway (J1 D1's 28 days for her cancel the cycle).
 */
public final class HistoryStart {

    private static final int DAYS_PER_WEEK = 7;

    private HistoryStart() {
    }

    /**
     * The day a first plan starts from the history: {@code today} minus the decision window plus one, when each of the window's whole
     * weeks holds {@code min_weighins_per_week} of {@code weights} (counted back from today); empty when any week holds fewer.
     */
    public static Optional<LocalDate> planStart(LocalDate today, WeightSeries weights, Parameters parameters) {
        int window = parameters.wholeNumber(ParameterKey.DECISION_WINDOW_DAYS);
        int full = parameters.wholeNumber(ParameterKey.MIN_WEIGHINS_PER_WEEK);
        for (int count : DecisionWindow.weekCounts(weights, today, window / DAYS_PER_WEEK)) {
            if (count < full) {
                return Optional.empty();
            }
        }
        return Optional.of(today.minusDays(window - 1L));
    }
}
