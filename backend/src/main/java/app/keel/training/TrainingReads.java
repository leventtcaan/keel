package app.keel.training;

import app.keel.shared.AccountId;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Today's plan and the strength reading for another module (ADR-277 #4, #10: the coach's get_today_plan and get_progress): what
 * GET /v1/program shows for today on the person's calendar (today's swaps and the short version applied, this week's sets) and what
 * GET /v1/training-progress counts — the same reading, no date.
 */
@Service
public class TrainingReads {

    /** A move of today's session: this week's sets, the rep range, the reps in reserve, the next target where there is one, its swaps. */
    public record PlannedMove(String exerciseId, int sets, Integer repsMin, Integer repsMax, int targetRir, BigDecimal nextLoadKg, Integer nextReps,
            List<String> swapOptions) {
    }

    /** The program's lifts that got stronger, of those with a line. */
    public record Strength(int strongerLifts, int trackedLifts) {
    }

    /**
     * A planned move of today's session that may be swapped for today (K-1481: the coach's draft_swap, POST /v1/program/swap TODAY): its
     * program day, the move and its swap options, as GET /v1/program shows them. A move swapped in already is not one.
     */
    public record Swappable(UUID programDayId, String exerciseId, List<String> swapOptions) {
    }

    private final ProgramController programs;
    private final ProgressController progress;

    TrainingReads(ProgramController programs, ProgressController progress) {
        this.programs = programs;
        this.progress = progress;
    }

    /** Today's moves, none on a day without a session (or a skipped one); no program: none at all. */
    public Optional<List<PlannedMove>> today(AccountId account) {
        try {
            return Optional.of(today(programs.current(account)));
        } catch (ApiException noProgram) {
            if (noProgram.code() == ErrorCode.NOT_FOUND) {
                return Optional.empty();
            }
            throw noProgram;
        }
    }

    /** Today's planned moves that may be swapped for today, none on a day without a session; no program: none at all. */
    public List<Swappable> swappable(AccountId account) {
        try {
            return swappable(programs.current(account));
        } catch (ApiException noProgram) {
            if (noProgram.code() == ErrorCode.NOT_FOUND) {
                return List.of();
            }
            throw noProgram;
        }
    }

    static List<Swappable> swappable(ProgramController.Program program) {
        return program.week().stream().filter(session -> program.today().equals(session.date()) && session.skipped() == null).flatMap(session -> {
            List<String> swappedIn = Optional.ofNullable(session.swaps()).stream().flatMap(List::stream).map(swap -> swap.exercise().exerciseId()).toList();
            return session.exerciseIds().stream().filter(id -> !swappedIn.contains(id))
                    .flatMap(id -> planned(program, session, id).stream().map(move -> new Swappable(session.programDayId(), id, move.swapOptions())));
        }).toList();
    }

    /** Today on the person's calendar, as the program reads it (K-1481: the day of a cardio session the coach drafts). */
    public java.time.LocalDate day(AccountId account) {
        return programs.today(account);
    }

    public Strength strength(AccountId account) {
        ProgressController.TrainingProgress read = progress.progress(account);
        return new Strength(read.strongerLifts(), read.trackedLifts());
    }

    static List<PlannedMove> today(ProgramController.Program program) {
        return program.week().stream().filter(session -> program.today().equals(session.date()) && session.skipped() == null)
                .flatMap(session -> session.exerciseIds().stream().flatMap(id -> planned(program, session, id).stream()))
                .map(move -> new PlannedMove(move.exerciseId(), move.sets(), move.reps().min(), move.reps().max(), move.targetRir(), move.nextLoadKg(),
                        move.nextReps(), move.swapOptions()))
                .toList();
    }

    /** A move of the session: the one swapped in for today, else the program day's own. */
    private static Optional<ProgramController.PlannedExercise> planned(ProgramController.Program program, ProgramController.WeekSession session, String id) {
        Optional<ProgramController.PlannedExercise> swapped = Optional.ofNullable(session.swaps()).stream().flatMap(List::stream)
                .map(ProgramController.TodaySwap::exercise).filter(move -> move.exerciseId().equals(id)).findFirst();
        UUID day = session.programDayId();
        return swapped.or(() -> program.days().stream().filter(programDay -> programDay.id().equals(day)).flatMap(programDay -> programDay.exercises().stream())
                .filter(move -> move.exerciseId().equals(id)).findFirst());
    }
}
