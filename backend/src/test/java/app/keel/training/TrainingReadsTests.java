package app.keel.training;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Today's plan as the coach reads it (ADR-277 #4, #10): GET /v1/program's today — the sessions dated today and not skipped, their moves
 * in the session's order (today's swaps and the short version applied), each with this week's sets and its swap options.
 */
class TrainingReadsTests {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 3);
    private static final UUID LEGS = UUID.randomUUID();
    private static final UUID PUSH = UUID.randomUUID();

    private static ProgramController.PlannedExercise move(String id, int sets, BigDecimal next, List<String> swaps) {
        return new ProgramController.PlannedExercise(UUID.randomUUID(), id, sets + 1, sets, new ProgramController.Reps(5, 8), 2, next, next == null ? null : 6,
                null, null, null, null, null, null, swaps, null);
    }

    private static ProgramController.WeekSession session(UUID day, LocalDate date, Boolean skipped, List<String> ids, List<ProgramController.TodaySwap> swaps) {
        return new ProgramController.WeekSession(day, date, null, null, null, null, null, skipped, null, ids, swaps);
    }

    private static ProgramController.Program program(List<ProgramController.WeekSession> week) {
        List<ProgramController.ProgramDay> days = List.of(
                new ProgramController.ProgramDay(LEGS, "program.day.legs", null, DayOfWeek.THURSDAY,
                        List.of(move("back_squat", 3, new BigDecimal("100"), List.of("leg_press")), move("leg_curl", 3, null, List.of()),
                                move("calf_raise", 2, null, List.of()))),
                new ProgramController.ProgramDay(PUSH, "program.day.push", null, DayOfWeek.MONDAY, List.of(move("bench_press", 3, null, List.of()))));
        return new ProgramController.Program(UUID.randomUUID(), ProgramStore.Source.GENERATED, days, null, null, null, null, null, null, TODAY,
                TodayChanges.monday(TODAY), week, false, null, null);
    }

    @Test
    void todaysSessionIsItsMovesInOrderWithTheSwapInPlaceAndTheShortVersionsCut() {
        ProgramController.TodaySwap swap = new ProgramController.TodaySwap("leg_curl", move("nordic_curl", 3, null, List.of("leg_curl")));
        ProgramController.Program program = program(List.of(session(PUSH, TODAY.minusDays(3), null, List.of("bench_press"), null),
                session(LEGS, TODAY, null, List.of("back_squat", "nordic_curl"), List.of(swap))));

        assertThat(TrainingReads.today(program)).containsExactly(
                new TrainingReads.PlannedMove("back_squat", 3, 5, 8, 2, new BigDecimal("100"), 6, List.of("leg_press")),
                new TrainingReads.PlannedMove("nordic_curl", 3, 5, 8, 2, null, null, List.of("leg_curl")));
    }

    @Test
    void todaysSwappableMovesAreTheProgramDaysOwnWithTheirOptionsNotOneSwappedInAlready() {
        // K-1481 (draft_swap): what POST /v1/program/swap TODAY takes — the program day, its planned move, one of the move's options.
        ProgramController.TodaySwap swap = new ProgramController.TodaySwap("leg_curl", move("nordic_curl", 3, null, List.of("leg_curl")));
        ProgramController.Program program = program(List.of(session(PUSH, TODAY.minusDays(3), null, List.of("bench_press"), null),
                session(LEGS, TODAY, null, List.of("back_squat", "nordic_curl", "calf_raise"), List.of(swap))));

        assertThat(TrainingReads.swappable(program)).containsExactly(new TrainingReads.Swappable(LEGS, "back_squat", List.of("leg_press")),
                new TrainingReads.Swappable(LEGS, "calf_raise", List.of()));
        assertThat(TrainingReads.swappable(program(List.of(session(LEGS, TODAY, true, List.of("back_squat"), null))))).isEmpty();
    }

    @Test
    void aSkippedSessionOrADayWithoutOneHasNoMoves() {
        assertThat(TrainingReads.today(program(List.of(session(LEGS, TODAY, true, List.of("back_squat"), null))))).isEmpty();
        assertThat(TrainingReads.today(program(List.of(session(LEGS, TODAY.plusDays(1), null, List.of("back_squat"), null))))).isEmpty();
    }
}
