package app.keel.decision;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.keel.decision.GapRecap.Block;
import app.keel.decision.GapRecap.BlockAnswer;
import app.keel.decision.GapRecap.Kind;
import app.keel.decision.GapRecap.UsualPlan;
import app.keel.engine.ParameterKey;
import app.keel.engine.Parameters;
import app.keel.engine.Sex;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

/**
 * The recap's rules (K-1501, ADR-278 #2 and #4), pure: the unlogged days after the last log up to yesterday, cut into blocks by
 * the gap's length (never one block for a long gap), which answers are taken, the days a PARTLY or NO pauses, and when a
 * count of no sessions is the week's "haven't trained". The thresholds are the parameter files'; the blocks are literal.
 */
class GapRecapTests {

    private static final Parameters P = RepositoryParameters.set().forSex(Sex.MALE);
    // A Tuesday: the days before it run back over a weekend.
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 8);

    private static LocalDate ago(int days) {
        return TODAY.minusDays(days);
    }

    @Test
    void theBandsAreTheProductsChoice() {
        // ADR-278 #2: windows.yaml, tag urun.
        assertThat(P.wholeNumber(ParameterKey.RECAP_MIN_UNLOGGED_DAYS)).isEqualTo(2);
        assertThat(P.wholeNumber(ParameterKey.RECAP_DAY_BY_DAY_MAX_DAYS)).isEqualTo(3);
        assertThat(P.wholeNumber(ParameterKey.RECAP_TWO_BLOCKS_MAX_DAYS)).isEqualTo(14);
        assertThat(P.wholeNumber(ParameterKey.RECAP_RECENT_DAYS)).isEqualTo(7);
        assertThat(DayOfWeek.of(P.wholeNumber(ParameterKey.RECAP_WEEKEND_FIRST_DAY))).isEqualTo(DayOfWeek.SATURDAY);
        assertThat(P.wholeNumber(ParameterKey.RECAP_WEEKEND_DAYS)).isEqualTo(2);
    }

    @Test
    void theUnloggedDaysAreTheWholeDaysBetweenTheLastLogAndToday() {
        assertThat(GapRecap.unloggedDays(ago(1), TODAY)).isZero(); // logged yesterday
        assertThat(GapRecap.unloggedDays(ago(2), TODAY)).isEqualTo(1);
        assertThat(GapRecap.unloggedDays(ago(3), TODAY)).isEqualTo(2);
        assertThat(GapRecap.unloggedDays(TODAY, TODAY)).isZero();
        assertThat(GapRecap.unloggedDays(TODAY.plusDays(1), TODAY)).as("a calendar moved west").isZero();
        assertThat(GapRecap.offered(ago(2), TODAY, P)).isFalse();
        assertThat(GapRecap.offered(ago(3), TODAY, P)).isTrue();
    }

    @Test
    void twoAndThreeDaysAreAskedDayByDay() {
        assertThat(GapRecap.blocks(ago(3), TODAY, P)).containsExactly(day(ago(2)), day(ago(1)));
        assertThat(GapRecap.blocks(ago(4), TODAY, P)).containsExactly(day(ago(3)), day(ago(2)), day(ago(1)));
    }

    @Test
    void fourToFourteenDaysAreWeekdaysAndTheWeekend() {
        // Last log Wednesday 2 Dec: Thursday 3, Friday 4 are weekdays, Saturday 5 and Sunday 6 the weekend, Monday 7 a weekday.
        assertThat(GapRecap.blocks(ago(6), TODAY, P)).containsExactly(
                new Block(Kind.WEEKDAYS, ago(5), ago(1), List.of(ago(5), ago(4), ago(1))),
                new Block(Kind.WEEKEND, ago(3), ago(2), List.of(ago(3), ago(2))));
        // Fourteen days: two weekends in one block, the weekdays in the other; every day in exactly one.
        List<Block> fourteen = GapRecap.blocks(ago(15), TODAY, P);
        assertThat(fourteen).extracting(Block::kind).containsExactly(Kind.WEEKDAYS, Kind.WEEKEND);
        assertThat(fourteen.get(0).days()).hasSize(10);
        assertThat(fourteen.get(1).days()).hasSize(4).allMatch(day -> day.getDayOfWeek().getValue() >= 6);
        // Four weekdays and no weekend between: one block, not an empty one.
        LocalDate friday = LocalDate.of(2026, 12, 11);
        assertThat(GapRecap.blocks(friday.minusDays(5), friday, P)).containsExactly(
                new Block(Kind.WEEKDAYS, friday.minusDays(4), friday.minusDays(1), List.of(friday.minusDays(4), friday.minusDays(3),
                        friday.minusDays(2), friday.minusDays(1))));
    }

    @Test
    void aLongGapIsTheLastWeekAndTheOneBeforeAndOlderDaysStayBlank() {
        List<Block> blocks = GapRecap.blocks(ago(40), TODAY, P);

        assertThat(blocks).containsExactly(
                new Block(Kind.LAST_WEEK, ago(7), ago(1), ago(7).datesUntil(TODAY).toList()),
                new Block(Kind.BEFORE, ago(14), ago(8), ago(14).datesUntil(ago(7)).toList()));
        // Fifteen days: the oldest one is left out.
        assertThat(GapRecap.blocks(ago(16), TODAY, P)).extracting(Block::from).containsExactly(ago(7), ago(14));
    }

    @Test
    void anAnswerNamesABlockOnceAndGivesItNoMoreSessionsThanItHasDays() {
        List<Block> blocks = GapRecap.blocks(ago(4), TODAY, P);

        assertThat(GapRecap.checked(blocks, List.of(answer(ago(2), 1, UsualPlan.YES)))).hasSize(1);
        assertThat(GapRecap.checked(blocks, List.of())).isEmpty();
        assertThatThrownBy(() -> GapRecap.checked(blocks, List.of(answer(ago(9), 0, null)))).as("no such block").isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> GapRecap.checked(blocks, List.of(new BlockAnswer(Kind.WEEKEND, ago(2), null, null, null, null))))
                .as("the day, named as another kind").isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> GapRecap.checked(blocks, List.of(answer(ago(2), null, null), answer(ago(2), null, null))))
                .as("twice").isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> GapRecap.checked(blocks, List.of(answer(ago(2), 2, null)))).as("two sessions in a day")
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> GapRecap.checked(blocks, List.of(answer(ago(2), -1, null)))).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void partlyAndNoPauseTheirBlocksDaysAndNothingElse() {
        List<Block> blocks = GapRecap.blocks(ago(6), TODAY, P);
        LocalDate weekdays = ago(5);
        LocalDate weekend = ago(3);

        // The weekdays not as usual: Thursday and Friday one run, Monday another; the weekend as usual is not paused.
        assertThat(GapRecap.paused(blocks, List.of(new BlockAnswer(Kind.WEEKDAYS, weekdays, null, null, null, UsualPlan.NO),
                new BlockAnswer(Kind.WEEKEND, weekend, null, null, null, UsualPlan.YES)), Set.of()))
                .containsExactly(new GapRecap.Run(ago(5), ago(4)), new GapRecap.Run(ago(1), ago(1)));
        // Partly pauses too; a day another state already holds is left to it.
        assertThat(GapRecap.paused(blocks, List.of(new BlockAnswer(Kind.WEEKEND, weekend, null, null, null, UsualPlan.PARTLY)), Set.of(ago(3))))
                .containsExactly(new GapRecap.Run(ago(2), ago(2)));
        // Not said, or said only about food: nothing paused.
        assertThat(GapRecap.paused(blocks, List.of(new BlockAnswer(Kind.WEEKEND, weekend, GapRecap.Food.LESS, null, null, null)), Set.of())).isEmpty();
    }

    @Test
    void onlyAGapOfThreeDaysOrMorePausesItsDays() {
        // ADR-278 Ek 1 (the owner's decision): two unlogged days keep the answer as context and pause nothing; the week's call is not held.
        assertThat(P.wholeNumber(ParameterKey.RECAP_PAUSE_MIN_GAP_DAYS)).isEqualTo(3);
        assertThat(GapRecap.pauses(ago(3), TODAY, P)).as("two unlogged days").isFalse();
        assertThat(GapRecap.pauses(ago(4), TODAY, P)).as("three unlogged days").isTrue();
        assertThat(GapRecap.pauses(ago(20), TODAY, P)).isTrue();
    }

    @Test
    void noSessionsOnEveryPastDayOfTheWeekIsHavingNotTrained() {
        Set<LocalDate> sixDays = new HashSet<>(ago(6).datesUntil(TODAY).toList());

        assertThat(GapRecap.notTrained(sixDays, TODAY, false)).isTrue();
        assertThat(GapRecap.notTrained(sixDays, TODAY, true)).as("the log has a session this week").isFalse();
        sixDays.remove(ago(1));
        assertThat(GapRecap.notTrained(sixDays, TODAY, false)).as("a past day the recap does not say").isFalse();
        assertThat(GapRecap.notTrained(Set.of(), TODAY, false)).isFalse();
    }

    private static Block day(LocalDate day) {
        return new Block(Kind.DAY, day, day, List.of(day));
    }

    private static BlockAnswer answer(LocalDate day, Integer sessions, UsualPlan usual) {
        return new BlockAnswer(Kind.DAY, day, null, null, sessions, usual);
    }
}
