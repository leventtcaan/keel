package app.keel.engine;

import static app.keel.engine.EngineFixtures.parameters;
import static app.keel.engine.EngineFixtures.series;
import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

/**
 * The first call on the scale's own history (K-1450, ADR-053 Ek 1): the plan starts on the window's first day only when every week
 * of the decision window has the full count; anything thinner starts today, as before. And the first call it makes is a real one,
 * through the same chain: a flat history opens the deficit, a fast loss in it raises calories (the safety net reads it).
 */
class HistoryStartTests {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 7); // the first Monday

    private static final Parameters MALE = parameters(Sex.MALE);
    private static final Parameters FEMALE = parameters(Sex.FEMALE);
    /** Before the app there was no plan to miss: the history is the user's own eating, followed by definition (ADR-053 Ek 1 #3). */
    private static final CheckIn OWN_EATING = CheckIn.NONE.withAdherence(java.math.BigDecimal.ONE).withTraining(CheckIn.Training.STABLE);

    @Test
    void theNumbersBelowAssumeTodaysParameters() {
        assertThat(List.of(MALE.wholeNumber(ParameterKey.DECISION_WINDOW_DAYS), FEMALE.wholeNumber(ParameterKey.DECISION_WINDOW_DAYS),
                MALE.wholeNumber(ParameterKey.MIN_WEIGHINS_PER_WEEK))).containsExactly(21, 28, 4);
    }

    @Test
    void fourWeighInsInEachOfHisThreeWeeksStartThePlanThreeWeeksBack() {
        assertThat(HistoryStart.planStart(TODAY, perWeek(4, 3, "84.0"), MALE)).contains(TODAY.minusDays(20));
    }

    @Test
    void sheNeedsFourWeeks() {
        assertThat(HistoryStart.planStart(TODAY, perWeek(4, 3, "64.0"), FEMALE)).as("three weeks are not her window").isEmpty();
        assertThat(HistoryStart.planStart(TODAY, perWeek(4, 4, "64.0"), FEMALE)).contains(TODAY.minusDays(27));
    }

    @Test
    void oneThinWeekAnywhereKeepsTheOldRule() {
        for (int thin = 0; thin < 3; thin++) {
            List<WeighIn> weighIns = new ArrayList<>();
            for (int week = 0; week < 3; week++) {
                int count = week == thin ? 3 : 7;
                for (int day = 0; day < count; day++) {
                    weighIns.add(EngineFixtures.weighIn(TODAY.minusDays(7L * week + day), "84.0"));
                }
            }
            assertThat(HistoryStart.planStart(TODAY, series(weighIns.reversed()), MALE)).as("week %d back with 3", thin).isEmpty();
        }
    }

    @Test
    void noHistoryIsNoStart() {
        assertThat(HistoryStart.planStart(TODAY, series(List.of()), MALE)).isEmpty();
        assertThat(HistoryStart.planStart(TODAY, series(EngineFixtures.daily(TODAY.minusDays(13), TODAY, "84.0")), MALE))
                .as("two weeks, his window is three").isEmpty();
    }

    @Test
    void aFlatHistoryOpensTheDeficitOnTheFirstMonday() {
        WeightSeries flat = perWeek(5, 3, "84.0");
        Snapshot first = new Snapshot(TODAY, Sex.MALE, Phase.CUT, HistoryStart.planStart(TODAY, flat, MALE).orElseThrow(), flat)
                .withObservingMaintenance(true).withCheckIn(OWN_EATING).withEnergy(new EnergyBudget(2600, 300)).withProfile(new Profile(30, 180));

        Decision call = DecisionPipeline.decide(first, MALE);

        assertThat(call.action()).as(call.reasons().toString()).isInstanceOf(Action.AdjustCalories.class);
        assertThat(((Action.AdjustCalories) call.action()).kcalPerDay()).isNegative();
        assertThat(DecisionPipeline.windowRead(first, MALE)).isTrue();
    }

    @Test
    void aFastLossInTheHistoryIsCaughtOnTheFirstMonday() {
        List<WeighIn> weighIns = new ArrayList<>();
        for (int daysAgo = 20; daysAgo >= 0; daysAgo--) {
            weighIns.add(EngineFixtures.weighIn(TODAY.minusDays(daysAgo), String.valueOf(Math.round((82.6 + daysAgo * 1.5 / 7) * 100) / 100.0)));
        }
        WeightSeries fast = series(weighIns);
        Snapshot first = new Snapshot(TODAY, Sex.MALE, Phase.CUT, HistoryStart.planStart(TODAY, fast, MALE).orElseThrow(), fast)
                .withObservingMaintenance(true).withCheckIn(OWN_EATING).withEnergy(new EnergyBudget(2600, 300)).withProfile(new Profile(30, 180));

        assertThat(DecisionPipeline.decide(first, MALE).action()).isInstanceOf(Action.IncreaseCalories.class);
    }

    @Test
    void onAPlanStartedOnHistoryAnOnTrackFirstWeekGivesWayButAWeekToChangeDoesNot() {
        WeightSeries flat = perWeek(5, 3, "84.0");
        Snapshot first = new Snapshot(TODAY, Sex.MALE, Phase.CUT, TODAY.minusDays(20), flat).withObservingMaintenance(true).withCheckIn(OWN_EATING)
                .withEnergy(new EnergyBudget(2600, 300)).withProfile(new Profile(30, 180));
        FirstWeekAdjustment.Week onTrack = new FirstWeekAdjustment.Week(3, 3, 3, List.of(), Optional.empty());
        List<java.time.DayOfWeek> wednesdayAndFriday = List.of(java.time.DayOfWeek.WEDNESDAY, java.time.DayOfWeek.FRIDAY);
        FirstWeekAdjustment.Week missed = new FirstWeekAdjustment.Week(3, 1, 3, wednesdayAndFriday, Optional.empty());

        assertThat(DecisionPipeline.decide(first.withFirstWeek(onTrack), MALE).action()).as("a plan started today: the first week's call")
                .isEqualTo(new Action.Continue());
        assertThat(DecisionPipeline.decide(first.withFirstWeek(onTrack.withHistoryRead()), MALE).action()).isInstanceOf(Action.AdjustCalories.class);
        assertThat(DecisionPipeline.decide(first.withFirstWeek(missed.withHistoryRead()), MALE).action())
                .isEqualTo(new Action.MoveMissedSessions(wednesdayAndFriday));
    }

    /** {@code weeks} weeks back from today, {@code perWeek} weigh-ins in each, the latest days of the week. */
    private static WeightSeries perWeek(int perWeek, int weeks, String kg) {
        List<WeighIn> weighIns = new ArrayList<>();
        for (int week = weeks - 1; week >= 0; week--) {
            for (int day = perWeek - 1; day >= 0; day--) {
                weighIns.add(EngineFixtures.weighIn(TODAY.minusDays(7L * week + day), kg));
            }
        }
        return series(weighIns);
    }
}
