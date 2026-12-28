package app.keel.training;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.engine.Action;
import app.keel.engine.BodyRegion;
import app.keel.engine.CheckIn;
import app.keel.engine.CheckIn.Training;
import app.keel.engine.Decision;
import app.keel.engine.DecisionPipeline;
import app.keel.engine.EnergyBudget;
import app.keel.engine.LiftKind;
import app.keel.engine.LiftSession;
import app.keel.engine.Parameters;
import app.keel.engine.Phase;
import app.keel.engine.Profile;
import app.keel.engine.Progression;
import app.keel.engine.RepRange;
import app.keel.engine.RepositoryParameters;
import app.keel.engine.Sex;
import app.keel.engine.Snapshot;
import app.keel.engine.TrainingTrend;
import app.keel.engine.WeighIn;
import app.keel.engine.WeightSeries;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.Set;
import org.junit.jupiter.api.Test;

/**
 * What the engine decides when "how many more could you do?" is asked once a move, after its last set, instead of after every
 * set (K-1584): the same made-up workouts go through the engine with every answer, with the last two sets' and with the last
 * set's only. Synthetic lifters, a fixed seed; no user's data. The rules are not changed here.
 *
 * <p>The lifter: a true max that moves by a weekly rate, a day's form around it, reps lost from set to set, and an answer that is
 * one rep off now and then (H3 B15: reps left are guessed to about one rep), given on the picker's scale (0, 1, 2+). The person
 * can also leave the question unanswered, for a set or for the whole move. What it shows: asked once, one skipped answer loses the
 * whole session, so the last two sets of a compound move are the fewest that hold up when single answers go missing; the added load
 * hardly depends on it, and the deload ladder never reads it.
 */
class LastSetRirTests {

    private static final Parameters P = RepositoryParameters.forSex(Sex.MALE);
    private static final LocalDate TODAY = LocalDate.of(2026, 10, 26);
    private static final RepRange RANGE = new RepRange(6, 10);
    private static final int PLANNED_RIR = 1;
    private static final double EPLEY = 30;
    private static final int LIFTS = 4;
    private static final int SESSIONS = 8;
    private static final long SEED = 1584;
    /** How far an answer is from the truth: mostly right, one rep off in three of ten, two in one of ten (H3 B15). */
    private static final int[] OFF = {0, 0, 0, 0, 0, 0, -1, 1, 1, 2};

    /** Which sets of a move carry an answer. */
    private enum Asked {
        EVERY_SET(Integer.MAX_VALUE), LAST_TWO(2), LAST(1);

        private final int sets;

        Asked(int sets) {
            this.sets = sets;
        }

        boolean at(int set, int of) {
            return set >= of - sets;
        }
    }

    /** How the lifter ends the sets before the last: at the target reps, all out, or well short with an all-out last set. */
    private enum Style { TO_TARGET, ALL_OUT, LAST_SET_ALL_OUT }

    /**
     * How often the question is left unanswered: set by set, each on its own ({@code set}), or for the whole move of that day
     * ({@code move}). Which of the two people do is not known, and the comparison turns on it.
     */
    private record Skips(double set, double move) {
        private static final Skips NONE = new Skips(0, 0);
    }

    private record Done(BigDecimal kg, int reps, Integer answer) {
    }

    /** What one group of lifters came to under each way of asking. */
    private static final class Tally {
        private int lifters;
        private final Map<Asked, Map<Training, Integer>> read = new EnumMap<>(Asked.class);
        private final Map<Asked, Integer> caloriesCut = new EnumMap<>(Asked.class);
        private final Map<Asked, Integer> effortRead = new EnumMap<>(Asked.class);

        int read(Asked asked, Training training) {
            return read.getOrDefault(asked, Map.of()).getOrDefault(training, 0);
        }

        int caloriesCut(Asked asked) {
            return caloriesCut.getOrDefault(asked, 0);
        }
    }

    private static Tally lifters(double weeklyPct, int perWeek, Style style, Skips skipped, int count, long seed) {
        Random random = new Random(seed);
        Tally tally = new Tally();
        for (int i = 0; i < count; i++) {
            int sets = 2 + i % 3;
            double lostPerSet = 0.5 + i / 3 % 4 * 0.5;
            List<List<List<Done>>> lifts = new ArrayList<>();
            for (int lift = 0; lift < LIFTS; lift++) {
                lifts.add(sessions(weeklyPct, perWeek, sets, lostPerSet, style, skipped, lift < 2 ? BodyRegion.UPPER : BodyRegion.LOWER, random));
            }
            tally.lifters++;
            for (Asked asked : Asked.values()) {
                List<TrainingTrend.Lift> log = logged(lifts, perWeek, asked);
                TrainingTrend.Reading reading = TrainingTrend.read(log, TODAY, Set.of(), P);
                tally.effortRead.merge(asked, TrainingTrend.efforts(log, TODAY, Set.of(), P).size(), Integer::sum);
                tally.read.computeIfAbsent(asked, key -> new EnumMap<>(Training.class)).merge(reading.training(), 1, Integer::sum);
                Decision call = TrainingTrend.decide(checkIn -> DecisionPipeline.decide(flatCut().withCheckIn(checkIn), P),
                        CheckIn.NONE.withAdherence(new BigDecimal("0.9")).withTraining(Training.STABLE), reading);
                if (call.action() instanceof Action.AdjustCalories(int kcal) && kcal < 0) {
                    tally.caloriesCut.merge(asked, 1, Integer::sum);
                }
            }
        }
        return tally;
    }

    /** A cut whose weight stood still for the whole window, on plan: whether calories go down hangs on training (G7 K-98). */
    private static Snapshot flatCut() {
        List<WeighIn> days = TODAY.minusDays(20).datesUntil(TODAY.plusDays(1)).map(day -> new WeighIn(day, new BigDecimal("80"))).toList();
        return new Snapshot(TODAY, Sex.MALE, Phase.CUT, TODAY.minusDays(20), new WeightSeries(days)).withEnergy(new EnergyBudget(3000, 300))
                .withProfile(new Profile(30, 180));
    }

    private static List<TrainingTrend.Lift> logged(List<List<List<Done>>> lifts, int perWeek, Asked asked) {
        List<TrainingTrend.Lift> read = new ArrayList<>();
        for (int lift = 0; lift < lifts.size(); lift++) {
            List<List<Done>> sessions = lifts.get(lift);
            List<TrainingTrend.Session> log = new ArrayList<>();
            for (int s = 0; s < sessions.size(); s++) {
                List<Done> sets = sessions.get(s);
                List<TrainingTrend.LoggedSet> marked = new ArrayList<>();
                for (int set = 0; set < sets.size(); set++) {
                    Done done = sets.get(set);
                    marked.add(new TrainingTrend.LoggedSet(done.kg(), done.reps(), asked.at(set, sets.size()) ? done.answer() : null));
                }
                log.add(new TrainingTrend.Session(TODAY.minusDays((long) (sessions.size() - 1 - s) * 7 / perWeek + lift % 2), marked));
            }
            read.add(new TrainingTrend.Lift("lift-" + lift, log));
        }
        return read;
    }

    /** Eight sessions of one lift, the load moved by the engine's own double progression. */
    private static List<List<Done>> sessions(double weeklyPct, int perWeek, int sets, double lostPerSet, Style style, Skips skipped, BodyRegion region, Random random) {
        double max = region == BodyRegion.UPPER ? 60 + random.nextInt(60) : 90 + random.nextInt(90);
        BigDecimal load = nearest(max / (1 + (8 + random.nextInt(3)) / EPLEY));
        int target = RANGE.min() + 1;
        List<List<Done>> sessions = new ArrayList<>();
        for (int s = 0; s < SESSIONS; s++) {
            // The change begins with the four sessions the engine compares; before them the max stands still.
            double today = max * Math.pow(1 + weeklyPct / 100, Math.max(0, s - SESSIONS / 2 + 1) / (double) perWeek)
                    * (1 + random.nextGaussian() * 0.015);
            // Too few reps left for the last set: the lifter takes weight off, as people do (the engine never does it for them).
            while (able(today, load, sets - 1, lostPerSet) < RANGE.min() - 2) {
                load = load.subtract(new BigDecimal("2.5"));
            }
            // Rest differs from day to day, and so does what a set takes from the next.
            double lostToday = Math.max(0, lostPerSet + random.nextGaussian() * 0.3);
            List<Done> done = session(today, load, target, sets, lostToday, style, skipped, random);
            sessions.add(done);
            NextTargets.Target next = target(done, region, Asked.EVERY_SET, sets, null);
            load = next.loadKg();
            target = next.reps();
        }
        return sessions;
    }

    private static List<Done> session(double max, BigDecimal load, int target, int sets, double lostPerSet, Style style, Skips skipped, Random random) {
        List<Done> done = new ArrayList<>();
        boolean moveSkipped = random.nextDouble() < skipped.move();
        for (int set = 0; set < sets; set++) {
            int able = able(max, load, set, lostPerSet);
            boolean last = set == sets - 1;
            int reps = Math.max(1, switch (style) {
                case TO_TARGET -> Math.min(able, target);
                case ALL_OUT -> able;
                case LAST_SET_ALL_OUT -> last ? able : Math.min(able - 2, target);
            });
            int answer = Math.clamp((long) able - reps + OFF[random.nextInt(OFF.length)], 0, 2);
            boolean unanswered = random.nextDouble() < skipped.set() || moveSkipped;
            done.add(new Done(load, reps, unanswered ? null : (Integer) answer));
        }
        return done;
    }

    /** The reps the lifter has in this set: Epley turned round, less what the sets before took. */
    private static int able(double max, BigDecimal load, int set, double lostPerSet) {
        return (int) Math.floor(EPLEY * (max / load.doubleValue() - 1) - set * lostPerSet);
    }

    private static BigDecimal nearest(double kg) {
        return BigDecimal.valueOf(kg / 2.5).setScale(0, RoundingMode.HALF_UP).multiply(new BigDecimal("2.5"));
    }

    /** The next target; {@code farLoad}: the only heavier load of a sparse rack, null where the gym makes every step. */
    private static NextTargets.Target target(List<Done> done, BodyRegion region, Asked asked, int sets, BigDecimal farLoad) {
        List<TrainingLog.WorkSet> work = new ArrayList<>();
        for (int set = 0; set < done.size(); set++) {
            Done d = done.get(set);
            work.add(new TrainingLog.WorkSet("lift", Instant.EPOCH, ExerciseCatalog.Load.EXTERNAL, d.kg(), d.reps(),
                    asked.at(set, done.size()) ? d.answer() : null, null));
        }
        LiftSession session = NextTargets.session(LiftKind.COMPOUND, region, RANGE, work, PLANNED_RIR, true, Optional.empty()).orElseThrow();
        return NextTargets.after(session, Progression.next(session, P), false, sets, PLANNED_RIR,
                kg -> farLoad == null ? new LoadSteps.Rounding.To(kg) : new LoadSteps.Rounding.TooFar(farLoad), P).orElseThrow();
    }

    /** The jumps taken to a sparse rack's next load, and those the lifter could not do the range's fewest reps at. */
    private record Jumps(int taken, int tooHeavy) {
    }

    private static Jumps jumps(Asked asked, int count, long seed) {
        Random random = new Random(seed);
        int taken = 0;
        int tooHeavy = 0;
        for (int i = 0; i < count; i++) {
            int sets = 2 + i % 3;
            double lost = 0.5 + i / 3 % 4 * 0.5;
            Style style = Style.values()[i / 12 % 3];
            BigDecimal load = BigDecimal.valueOf(12 + 2L * random.nextInt(15));
            BigDecimal far = load.add(BigDecimal.valueOf(6 + 2L * random.nextInt(3)));
            double max = load.doubleValue() * (1 + (10 + random.nextInt(10)) / EPLEY);
            List<Done> done = session(max, load, RANGE.max() + random.nextInt(6), sets, lost, style, Skips.NONE, random);
            double nextDay = 1 + random.nextGaussian() * 0.015;
            if (target(done, BodyRegion.UPPER, asked, sets, far).loadKg().compareTo(load) > 0) {
                taken++;
                tooHeavy += able(max * nextDay, far, 0, lost) < RANGE.min() ? 1 : 0;
            }
        }
        return new Jumps(taken, tooHeavy);
    }

    /** The share of lifters whose training reads DECLINING, in percent, each move trained once a week. */
    private static double declining(Asked asked, double weeklyPct, Skips skips) {
        int count = 300;
        int declining = 0;
        for (Style style : Style.values()) {
            declining += lifters(weeklyPct, 1, style, skips, count, SEED).read(asked, Training.DECLINING);
        }
        return 100.0 * declining / (count * Style.values().length);
    }

    @Test
    void everyQuestionAnsweredTheLastSetAloneStillSeesAClearDecline() {
        assertThat(Asked.values()).allSatisfy(asked -> assertThat(declining(asked, -3, Skips.NONE)).as(asked.name()).isGreaterThan(95));
    }

    @Test
    void withSetsSkippedHereAndThereTheLastTwoStillSeeAClearDeclineAndTheLastAloneDoesNot() {
        // One set in five left unanswered, a move done once a week: the window holds four sessions and the reading needs all four.
        // With one question a move, a skip loses the session; the log then says nothing and the person's own answer stands.
        Skips setBySet = new Skips(0.2, 0);
        assertThat(declining(Asked.EVERY_SET, -3, setBySet)).isGreaterThan(95);
        assertThat(declining(Asked.LAST_TWO, -3, setBySet)).isGreaterThan(90);
        assertThat(declining(Asked.LAST, -3, setBySet)).isLessThan(60);
    }

    @Test
    void whereAWholeMoveIsLeftUnansweredNoWayOfAskingSeesTheDeclineBetter() {
        // The limit of the finding above: a person who passes over the question for the move that day loses the session however many
        // sets ask, today too.
        Skips moveByMove = new Skips(0, 0.2);
        double every = declining(Asked.EVERY_SET, -3, moveByMove);
        assertThat(every).isLessThan(60);
        assertThat(declining(Asked.LAST_TWO, -3, moveByMove)).isBetween(every - 3, every + 3);
        assertThat(declining(Asked.LAST, -3, moveByMove)).isBetween(every - 3, every + 3);
    }

    @Test
    void fewerAnswersReadMoreDeclinesThatAreNotThere() {
        // The careful side: calories are not lowered for somebody whose training holds.
        assertThat(declining(Asked.EVERY_SET, 0, Skips.NONE)).isLessThan(4);
        assertThat(declining(Asked.LAST_TWO, 0, Skips.NONE)).isLessThan(6);
        assertThat(declining(Asked.LAST, 0, Skips.NONE)).isBetween(5.0, 12.0);
    }

    @Test
    void oneAnswerAMoveLeavesTheCoachAlmostNoEffortToRead() {
        // The effort (TrainingTrend.efforts) compares the same load and reps over four sessions; no rule of a call reads it.
        Tally tally = lifters(0, 1, Style.TO_TARGET, Skips.NONE, 600, SEED);
        assertThat(tally.effortRead.get(Asked.LAST) * 3).isLessThan(tally.effortRead.get(Asked.EVERY_SET));
    }

    @Test
    void caloriesAreLoweredForADecliningLifterOnlyWhereTheLogMissedTheDecline() {
        // Why a missed decline matters (G7 K-98): the person said training holds, so the cut steps down unless the log says no.
        for (Asked asked : Asked.values()) {
            Tally tally = lifters(-3, 1, Style.TO_TARGET, new Skips(0.2, 0), 600, SEED);
            assertThat(tally.caloriesCut(asked)).as(asked.name()).isEqualTo(tally.lifters - tally.read(asked, Training.DECLINING));
        }
    }

    @Test
    void fewerAnswersRarelyMakeASparseRacksJumpTooHeavyOnTheNextDay() {
        for (Asked asked : Asked.values()) {
            Jumps jumps = jumps(asked, 36_000, SEED);
            assertThat(jumps.taken()).as(asked.name()).isGreaterThan(1000);
            assertThat(jumps.tooHeavy() * 100).as(asked.name()).isLessThan(jumps.taken());
        }
    }
}
