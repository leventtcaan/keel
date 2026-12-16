package app.keel.engine;

import java.math.BigDecimal;
import java.math.MathContext;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

/**
 * The daily number: consistency (U15, product decision 29 Sep). Weekly, cumulative, never reset, one lone missed week
 * tolerated (U7; 04-faz3 §7.3: gym data's one-week tolerance, Lally 2010). Not a streak: the run below is internal and never
 * shown, the user sees only the count that never goes down and the lone off weeks taken in stride (ADR-078 Ek 4).
 */
public final class Consistency {

    /** Weeks run Monday to Sunday: the weekly check-in is on Monday (product decision, 29 Sep). */
    public static final DayOfWeek WEEK_STARTS_ON = DayOfWeek.MONDAY;

    private Consistency() {
    }

    /** Done over planned, each kind of action counted up to its own plan (so never above 1). */
    public static BigDecimal weekRatio(WeekTally week) {
        if (week.planned() == 0) {
            throw new IllegalArgumentException("A week with nothing planned has no ratio");
        }
        return BigDecimal.valueOf(week.done())
                .divide(BigDecimal.valueOf(week.planned()), MathContext.DECIMAL64);
    }

    /**
     * Adherence over a decision window (ADR-020 L-6: the spine's adherence is this ratio): everything done over
     * everything planned in those weeks, each kind capped at its plan; a paused week (K-516) left out. Empty when nothing
     * was planned.
     */
    public static Optional<BigDecimal> windowRatio(List<WeekTally> weeks) {
        return windowCount(weeks).map(WindowCount::ratio);
    }

    /**
     * What a window's ratio is made of (K-526, ADR-041 #63): the actions done and planned over its weeks not paused —
     * "16 of 19", the same sums, so a count shown never disagrees with the ratio the engine read. None when nothing was
     * planned.
     */
    public static Optional<WindowCount> windowCount(List<WeekTally> weeks) {
        List<WeekTally> counted = weeks.stream().filter(week -> !week.paused()).toList();
        int planned = counted.stream().mapToInt(WeekTally::planned).sum();
        if (planned == 0) {
            return Optional.empty();
        }
        return Optional.of(new WindowCount(counted.stream().mapToInt(WeekTally::done).sum(), planned));
    }

    /** Actions done of the ones planned; an overdone one counts as done once (U7), so never more than planned. */
    public record WindowCount(int done, int planned) {

        public WindowCount {
            if (planned < 1 || done < 0 || done > planned) {
                throw new IllegalArgumentException("a count is 0 to planned done of at least 1 planned, was " + done + " of " + planned);
            }
        }

        public BigDecimal ratio() {
            return BigDecimal.valueOf(done).divide(BigDecimal.valueOf(planned), MathContext.DECIMAL64);
        }
    }

    /**
     * The record over weeks given oldest first. A week is on track at on_track_min_ratio or above (coaching experience, G2 K-60:
     * 70 % of the plan is success).
     */
    public static ConsistencyRecord record(List<WeekTally> weeks, Parameters parameters) {
        return walk(weeks, parameters).record();
    }

    /**
     * The record and its weeks, cell by cell, from one walk (K-1016, ADR-078 #2): the last progress_grid_weeks of the weeks given.
     */
    public static Walked walked(List<WeekTally> weeks, Parameters parameters) {
        Walk walk = walk(weeks, parameters);
        int shown = Math.min(weeks.size(), parameters.wholeNumber(ParameterKey.PROGRESS_GRID_WEEKS));
        List<ConsistencyWeek> cells = new ArrayList<>(shown);
        for (int i = weeks.size() - shown; i < weeks.size(); i++) {
            cells.add(new ConsistencyWeek(weeks.get(i).weekStart(), walk.states().get(i)));
        }
        return new Walked(walk.record(), List.copyOf(cells));
    }

    /** The record, and how it read each of the last weeks, oldest first. */
    public record Walked(ConsistencyRecord record, List<ConsistencyWeek> weeks) {
    }

    /**
     * Whether the last of the weeks, given oldest first, is the one missed week the run forgave (04 §7.3): a miss right
     * after a week on track. A miss with no run before it forgives nothing; a paused or unplanned week is skipped between,
     * and is never itself forgiven. Its use is the leading sign of dropping off (I1 F3; K-513).
     */
    public static boolean lastWeekForgiven(List<WeekTally> weeks, Parameters parameters) {
        return walk(weeks, parameters).lastForgiven();
    }

    /** The run walked once, for every reader: the totals, the last week's forgiveness and each week's state (K-1016). */
    private record Walk(int onTrack, int counted, int run, boolean lastForgiven, int forgivenWeeks, List<ConsistencyWeek.State> states) {

        ConsistencyRecord record() {
            return new ConsistencyRecord(onTrack, counted, run, forgivenWeeks);
        }
    }

    private static Walk walk(List<WeekTally> weeks, Parameters parameters) {
        Objects.requireNonNull(weeks, "weeks");
        for (int i = 1; i < weeks.size(); i++) {
            // Consecutive weeks: a week left out would silently count as "nothing planned" and flatter a user who
            // stopped for weeks. The caller passes an empty week explicitly.
            if (!weeks.get(i).weekStart().equals(weeks.get(i - 1).weekStart().plusWeeks(1))) {
                throw new IllegalArgumentException("Weeks must be consecutive, oldest first: " + weeks.get(i - 1).weekStart()
                        + " then " + weeks.get(i).weekStart());
            }
        }
        BigDecimal onTrackLine = BigDecimal.valueOf(parameters.number(ParameterKey.ON_TRACK_MIN_RATIO));
        int onTrack = 0;
        int counted = 0;
        int run = 0;
        int missesInARow = 0;
        boolean forgiven = false;
        int forgivenWeeks = 0;
        List<ConsistencyWeek.State> states = new ArrayList<>(weeks.size());
        for (WeekTally week : weeks) {
            forgiven = false;
            if (week.planned() == 0 || week.paused()) {
                // PAUSED is the declared state (K-516). A week with nothing planned is skipped the same way, but by construction
                // it is not reached from the app: a weigh-in is planned every week (min_weighins_per_week). Should a week
                // ever ask nothing, it needs a state of its own: an ADR first (K-1016 review).
                states.add(ConsistencyWeek.State.PAUSED);
                continue; // nothing planned, or paused by a declared state (K-516): neither a success nor a miss
            }
            counted++;
            if (weekRatio(week).compareTo(onTrackLine) >= 0) {
                onTrack++;
                run++;
                missesInARow = 0;
                states.add(ConsistencyWeek.State.ON_TRACK);
            } else if (++missesInARow >= 2) {
                run = 0; // a second missed week in a row ends the run; the cumulative count stays
                states.add(ConsistencyWeek.State.MISSED);
            } else {
                forgiven = run > 0; // a lone miss keeps a run going; with no run there is nothing to forgive
                // Used when it is forgiven, as the user is told then: a second miss ends the run, it does not take this
                // back (K-608 review, U7: the count never goes down).
                forgivenWeeks += forgiven ? 1 : 0;
                states.add(forgiven ? ConsistencyWeek.State.SPARE : ConsistencyWeek.State.MISSED);
            }
        }
        return new Walk(onTrack, counted, run, forgiven, forgivenWeeks, List.copyOf(states));
    }

    /**
     * The Monday that starts the week containing {@code moment} in the user's home time zone. The home zone, not the
     * phone's current zone, so a trip never moves a week (L3 P13); the engine never reads the machine's zone.
     */
    public static LocalDate weekStartOf(Instant moment, ZoneId homeZone) {
        return moment.atZone(homeZone).toLocalDate().with(TemporalAdjusters.previousOrSame(WEEK_STARTS_ON));
    }
}
