package app.keel.decision;

import app.keel.engine.CheckIn;
import app.keel.engine.WeighIn;
import app.keel.engine.WeightSeries;
import app.keel.engine.WeightTrend;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * What came after a call, for the call ledger (K-1452, ADR-251): measured, never judged (U2: the data, not the call, is what changes; U7:
 * no blame for a call not used). From the day the call was made to the next call, or to today while it is the latest:
 * <ul>
 *   <li>the trend weight on each end (the same trend the app shows, trend_display_days);</li>
 *   <li>the mean daily steps of the week before it and of the days after it (from the day after), each only on a week's worth of days with a count
 *       (min_logged_days_per_week, H1 §3.4);</li>
 *   <li>what the next call read of training (the set log where it reads, else the answer), when it read one.</li>
 * </ul>
 * Nothing is inferred from these and no line says whether the call "worked": the ledger puts the call and what followed side by side.
 */
record CallOutcome(LocalDate until, int days, boolean settled, Optional<BigDecimal> weightFromKg, Optional<BigDecimal> weightToKg,
        Optional<Integer> stepsBefore, Optional<Integer> stepsAfter, Optional<CheckIn.Training> training) {

    private static final int DAYS_PER_WEEK = 7;

    /**
     * @param madeOn the call's day
     * @param nextMadeOn the next call's day; empty while this call is the latest
     * @param weights the weigh-ins from the trend window before {@code madeOn} to the end, one a day
     * @param steps the step count of each day that has one, over the week before {@code madeOn} and after it
     * @param nextTraining what the next call read of training; UNKNOWN or NOT_TRAINED say nothing here
     */
    static CallOutcome of(LocalDate madeOn, Optional<LocalDate> nextMadeOn, LocalDate today, List<WeighIn> weights, Map<LocalDate, Integer> steps,
            Optional<CheckIn.Training> nextTraining, int trendDays, int minDaysWithSteps) {
        LocalDate until = nextMadeOn.orElse(today);
        int days = (int) Math.max(0, ChronoUnit.DAYS.between(madeOn, until));
        WeightSeries series = new WeightSeries(weights);
        Optional<BigDecimal> from = WeightTrend.at(series, madeOn, trendDays).map(CallOutcome::tenth);
        // The end's trend reads only weigh-ins after the call: a week just begun is not the call's week again.
        Optional<BigDecimal> to = days == 0 ? Optional.empty()
                : WeightTrend.at(new WeightSeries(series.between(madeOn.plusDays(1), until)), until, Math.min(trendDays, days)).map(CallOutcome::tenth);
        Optional<Integer> before = meanSteps(steps, madeOn.minusDays(DAYS_PER_WEEK), madeOn.minusDays(1), minDaysWithSteps);
        // From the day after: the call's own day is mostly lived before it was made.
        Optional<Integer> after = days == 0 ? Optional.empty()
                : meanSteps(steps, madeOn.plusDays(1), until.minusDays(nextMadeOn.isPresent() ? 1 : 0), minDaysWithSteps);
        Optional<CheckIn.Training> training = nextTraining.filter(read -> read == CheckIn.Training.IMPROVING || read == CheckIn.Training.STABLE
                || read == CheckIn.Training.DECLINING);
        return new CallOutcome(until, days, nextMadeOn.isPresent(), from.filter(kg -> to.isPresent()), to.filter(kg -> from.isPresent()),
                before.filter(mean -> after.isPresent()), after.filter(mean -> before.isPresent()), training);
    }

    /** The contract's CallOutcome: what is known, nothing else. */
    Map<String, Object> view() {
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("until", until);
        view.put("days", days);
        view.put("settled", settled);
        weightFromKg.ifPresent(kg -> view.put("weightFromKg", kg));
        weightToKg.ifPresent(kg -> view.put("weightToKg", kg));
        stepsBefore.ifPresent(mean -> view.put("stepsBefore", mean));
        stepsAfter.ifPresent(mean -> view.put("stepsAfter", mean));
        training.ifPresent(read -> view.put("training", read.name()));
        return view;
    }

    private static Optional<Integer> meanSteps(Map<LocalDate, Integer> steps, LocalDate from, LocalDate to, int minDays) {
        List<Integer> counts = steps.entrySet().stream().filter(day -> !day.getKey().isBefore(from) && !day.getKey().isAfter(to))
                .map(Map.Entry::getValue).toList();
        if (counts.size() < minDays) {
            return Optional.empty();
        }
        return Optional.of((int) Math.round(counts.stream().mapToInt(Integer::intValue).average().orElse(0)));
    }

    private static BigDecimal tenth(BigDecimal kg) {
        return kg.setScale(1, RoundingMode.HALF_UP);
    }
}
