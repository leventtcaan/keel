package app.keel.decision;

import app.keel.engine.ParameterKey;
import app.keel.engine.Parameters;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

/**
 * The recap's rules (K-1501, ADR-278 #2 and #4), pure: days come in, nothing is read. The days asked about are the whole days
 * after the last log up to yesterday (today is not over). They are cut by the gap's length, never into one block for every
 * day: each day its own up to recap_day_by_day_max_days; weekdays and the weekend up to recap_two_blocks_max_days; beyond, the
 * last recap_recent_days days and as many before them, older days left blank. The answers make nothing (U1): a PARTLY or NO
 * pauses its block's days, and a block of no sessions can say the week was not trained.
 */
final class GapRecap {

    /** Contract RecapBlockKind. */
    enum Kind { DAY, WEEKDAYS, WEEKEND, LAST_WEEK, BEFORE }

    /** Contract RecapFood: a direction, never an amount. */
    enum Food { SAME, LESS, MORE, VARIED, NOT_SURE }

    /** Contract RecapSteps. */
    enum Steps { USUAL, LESS, MORE, NOT_SURE }

    /** Contract RecapUsualPlan. */
    enum UsualPlan { YES, PARTLY, NO }

    /** A block of the gap: its first and last day and the days it holds between them (the weekdays hold no weekend). */
    record Block(Kind kind, LocalDate from, LocalDate to, List<LocalDate> days) {

        Block {
            days = List.copyOf(days);
        }

        static Block of(Kind kind, List<LocalDate> days) {
            return new Block(kind, days.getFirst(), days.getLast(), days);
        }
    }

    /** Contract RecapBlockAnswer: each of its answers may be left out; {@code sessions} absent is "not sure". */
    record BlockAnswer(Kind kind, LocalDate from, Food food, Steps steps, Integer sessions, UsualPlan usualPlan) {
    }

    /** Days a recap pauses in a row, first and last included. */
    record Run(LocalDate from, LocalDate to) {
    }

    private static final int CHECK_IN_WEEK_DAYS = 7;

    private GapRecap() {
    }

    /** The whole days without a log after the last one, up to yesterday; never negative (a calendar that moved west). */
    static int unloggedDays(LocalDate lastLog, LocalDate today) {
        return (int) Math.max(0, ChronoUnit.DAYS.between(lastLog, today) - 1);
    }

    /** A recap is offered from recap_min_unlogged_days such days. */
    static boolean offered(LocalDate lastLog, LocalDate today, Parameters parameters) {
        return unloggedDays(lastLog, today) >= parameters.wholeNumber(ParameterKey.RECAP_MIN_UNLOGGED_DAYS);
    }

    static List<Block> blocks(LocalDate lastLog, LocalDate today, Parameters parameters) {
        List<LocalDate> days = lastLog.plusDays(1).datesUntil(today).toList();
        if (days.isEmpty()) {
            return List.of();
        }
        if (days.size() <= parameters.wholeNumber(ParameterKey.RECAP_DAY_BY_DAY_MAX_DAYS)) {
            return days.stream().map(day -> Block.of(Kind.DAY, List.of(day))).toList();
        }
        List<Block> blocks = new ArrayList<>();
        if (days.size() <= parameters.wholeNumber(ParameterKey.RECAP_TWO_BLOCKS_MAX_DAYS)) {
            List<LocalDate> weekend = days.stream().filter(day -> weekend(day, parameters)).toList();
            List<LocalDate> weekdays = days.stream().filter(day -> !weekend(day, parameters)).toList();
            if (!weekdays.isEmpty()) {
                blocks.add(Block.of(Kind.WEEKDAYS, weekdays));
            }
            if (!weekend.isEmpty()) {
                blocks.add(Block.of(Kind.WEEKEND, weekend));
            }
            return blocks;
        }
        int recent = parameters.wholeNumber(ParameterKey.RECAP_RECENT_DAYS);
        blocks.add(Block.of(Kind.LAST_WEEK, days.subList(days.size() - recent, days.size())));
        List<LocalDate> before = days.subList(Math.max(0, days.size() - 2 * recent), days.size() - recent);
        if (!before.isEmpty()) {
            blocks.add(Block.of(Kind.BEFORE, before));
        }
        return blocks;
    }

    /** The weekend is recap_weekend_days from recap_weekend_first_day (ISO, 1 Monday … 7 Sunday): a parameter, not a country's (U11). */
    private static boolean weekend(LocalDate day, Parameters parameters) {
        int first = parameters.wholeNumber(ParameterKey.RECAP_WEEKEND_FIRST_DAY);
        return Math.floorMod(day.getDayOfWeek().getValue() - first, CHECK_IN_WEEK_DAYS) < parameters.wholeNumber(ParameterKey.RECAP_WEEKEND_DAYS);
    }

    /**
     * The answers as taken: each names a block of the plan by its kind and first day, once, with no more sessions than the block has
     * days. IllegalArgumentException otherwise.
     */
    static List<BlockAnswer> checked(List<Block> blocks, List<BlockAnswer> answers) {
        Set<Block> named = new HashSet<>();
        for (BlockAnswer answer : answers) {
            Block block = blockOf(blocks, answer);
            if (!named.add(block)) {
                throw new IllegalArgumentException("a block answered twice");
            }
            if (answer.sessions() != null && (answer.sessions() < 0 || answer.sessions() > block.days().size())) {
                throw new IllegalArgumentException("more sessions than days");
            }
        }
        return List.copyOf(answers);
    }

    /**
     * Whether a PARTLY or NO pauses anything (ADR-278 Ek 1, the owner's decision): only a gap of recap_pause_min_gap_days unlogged days or
     * more; a shorter one keeps the answer as context and holds no call.
     */
    static boolean pauses(LocalDate lastLog, LocalDate today, Parameters parameters) {
        return unloggedDays(lastLog, today) >= parameters.wholeNumber(ParameterKey.RECAP_PAUSE_MIN_GAP_DAYS);
    }

    /** The days a PARTLY or NO pauses, those another state holds left out, in runs of days in a row. */
    static List<Run> paused(List<Block> blocks, List<BlockAnswer> answers, Set<LocalDate> declared) {
        TreeSet<LocalDate> days = new TreeSet<>();
        answers.stream().filter(answer -> answer.usualPlan() == UsualPlan.PARTLY || answer.usualPlan() == UsualPlan.NO)
                .forEach(answer -> days.addAll(blockOf(blocks, answer).days()));
        days.removeAll(declared);
        List<Run> runs = new ArrayList<>();
        for (LocalDate day : days) {
            if (!runs.isEmpty() && runs.getLast().to().plusDays(1).equals(day)) {
                runs.set(runs.size() - 1, new Run(runs.getLast().from(), day));
            } else {
                runs.add(new Run(day, day));
            }
        }
        return runs;
    }

    /**
     * The check-in week was not trained (ADR-077 Ek 12's NOT_TRAINED, a fact): a recap says no sessions on every day of it before
     * today, and the log has none in it. Today is not over: a session logged today is in the log.
     */
    static boolean notTrained(Set<LocalDate> noSessionDays, LocalDate today, boolean sessionThisWeek) {
        return !sessionThisWeek && today.minusDays(CHECK_IN_WEEK_DAYS - 1L).datesUntil(today).allMatch(noSessionDays::contains);
    }

    /** The block an answer names, by its kind and first day; IllegalArgumentException with none. */
    static Block blockOf(List<Block> blocks, BlockAnswer answer) {
        return blocks.stream().filter(block -> block.kind() == answer.kind() && block.from().equals(answer.from())).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("no such block"));
    }
}
