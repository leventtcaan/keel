package app.keel.training;

import app.keel.engine.BodyRegion;
import app.keel.engine.LiftKind;
import app.keel.engine.LiftSession;
import app.keel.engine.ParameterKey;
import app.keel.engine.ParameterSet;
import app.keel.engine.Parameters;
import app.keel.engine.Progression;
import app.keel.engine.RepRange;
import app.keel.engine.Sex;
import app.keel.profile.ProfileFacts;
import app.keel.profile.Profiles;
import app.keel.shared.AccountId;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * After a workout of a program day is finished, each planned exercise gets the next session's target (K-217): the
 * engine's double progression on the day's work sets (K-109) and the technique answer (G6 K-31); an added load as the gym
 * in use when the workout is finished can make it (K-414, ADR-032). Load is added only when
 * this week's planned sets (fewer in a lighter week) were all done at the top; a one-sided move follows its weaker side.
 * The target keeps the load it came from, so a hold of the deload ladder (K-110) is applied when the program is read,
 * whenever the hold began.
 */
@Component
class SessionProgress {

    /** A side's target and the load it came from. */
    private record Next(NextTargets.Target target, BigDecimal fromKg) {
    }

    private final ProgramStore programs;
    private final WorkoutStore workouts;
    private final TrainingCalls calls;
    private final ExerciseCatalog catalog;
    private final ParameterSet parameters;
    private final Profiles profiles;
    private final GymStore gyms;
    private final CustomExerciseStore customs;

    SessionProgress(ProgramStore programs, WorkoutStore workouts, TrainingCalls calls, ExerciseCatalog catalog, ParameterSet parameters,
            Profiles profiles, GymStore gyms, CustomExerciseStore customs) {
        this.gyms = gyms;
        this.customs = customs;
        this.programs = programs;
        this.workouts = workouts;
        this.calls = calls;
        this.catalog = catalog;
        this.parameters = parameters;
        this.profiles = profiles;
    }

    /** Finishes the workout and sets the targets it gives, together: a finish is kept with its targets or not at all. */
    @Transactional
    void finish(AccountId account, WorkoutStore.Workout workout, Instant endedAt, String note, Set<String> uncleanExerciseIds,
            Integer pausedSeconds) {
        workouts.finish(account, workout.id(), endedAt, note, uncleanExerciseIds, pausedSeconds);
        retarget(account, workout, Set.copyOf(uncleanExerciseIds));
    }

    /**
     * Closes a session left unfinished (ADR-075 #5, SessionAutoClose) and sets the targets it gives, together — as a finish
     * does; nothing when the user finished it meanwhile. No answer on form was given, so nothing is held for it.
     */
    @Transactional
    void closeUnfinished(AccountId account, WorkoutStore.Workout workout, Instant endedAt) {
        if (workouts.closeIfOpen(account, workout.id(), endedAt)) {
            retarget(account, workout, Set.copyOf(workout.uncleanExerciseIds()));
        }
    }

    /**
     * A finished session's sets were edited (K-432, ADR-037 #48: data corrected, U2), or the session was discarded (K-998):
     * its targets are derived again from what it holds now (nothing, discarded), with the finish's answer on form. A target
     * a newer session set stays (setNext keeps the newest); one this session set for a move none of whose sets are left
     * comes again from the day's newest finished session left, as if this one had not been (ADR-075 #5: a discard leaves
     * nothing). A session under way waits for its finish.
     */
    void edited(AccountId account, WorkoutStore.Workout workout) {
        if (workout.endedAt() != null) {
            retarget(account, workout, Set.copyOf(workout.uncleanExerciseIds()));
            if (workout.programDayId() != null) {
                workouts.latestFinished(account, workout.programDayId(), workout.id())
                        .ifPresent(last -> retarget(account, last, Set.copyOf(last.uncleanExerciseIds())));
            }
        }
    }

    private void retarget(AccountId account, WorkoutStore.Workout workout, Set<String> uncleanExerciseIds) {
        if (workout.programDayId() == null) {
            return;
        }
        // Read under the program's row lock, as the review's apply and undo do (K-956): a change of the program waits for this
        // finish's targets, or this finish reads the program the change left; a target is never written to a row being replaced.
        programs.locked(account).flatMap(program -> program.days().stream().filter(day -> workout.programDayId().equals(day.id())).findFirst())
                .ifPresent(day -> {
                    Optional<ProfileFacts> profile = profiles.of(account);
                    Parameters p = parameters.forSex(profile.map(facts -> Sex.valueOf(facts.sex().name())).orElse(Sex.MALE));
                    ZoneId zone = profile.map(ProfileFacts::timeZone).orElse(ZoneOffset.UTC);
                    LocalDate on = workout.startedAt().atZone(zone).toLocalDate();
                    Optional<GymStore.Gym> gym = gyms.current(account);
                    Optional<TrainingChanges.Change> lighter = TrainingChanges.inForce(calls.changes(account), TrainingChanges.Kind.LIGHTER_WEEK, on);
                    Map<String, List<WorkoutStore.LoggedSet>> worked = workouts.sets(workout.id()).stream()
                            .filter(set -> set.setType() == SetType.WORKING)
                            .collect(Collectors.groupingBy(WorkoutStore.LoggedSet::exerciseId));
                    int marksNeeded = p.wholeNumber(ParameterKey.TOO_HEAVY_MARKED_SETS_MIN);
                    // A catalog move, or the user's own that names its muscles (ADR-180 #5): the same rules by kind and region.
                    TrainingMoves moves = customs.moves(account, catalog);
                    for (ProgramStore.PlannedExercise planned : day.exercises()) {
                        moves.find(planned.exerciseId()).ifPresent(exercise -> {
                            LiftKind kind = LiftKind.valueOf(exercise.kind().name());
                            BodyRegion region = BodyRegion.valueOf(catalog.region(exercise.muscles().getFirst()).name());
                            RepRange range = new RepRange(planned.repMin(), planned.repMax());
                            int thisWeeksSets = TrainingChanges.sets(planned.sets(), lighter);
                            // A jump limit only where the set's load is all the load moved (K-430).
                            BigDecimal maxJump = LoadSteps.wholeLoad(exercise.equipment())
                                    ? BigDecimal.valueOf(p.number(ParameterKey.LOAD_JUMP_MAX_STEPS)) : null;
                            // Each side is its own set (SetRules): one session per side; both sides of a two-sided move are one.
                            // "Too heavy?" (K-1262, G1 karar noktası 61): a side gone lighter is read from that load and adds no load.
                            List<Next> sides = worked.getOrDefault(planned.exerciseId(), List.of()).stream()
                                    .collect(Collectors.groupingBy(set -> String.valueOf(set.side()))).values().stream()
                                    .flatMap(sets -> {
                                        Optional<BigDecimal> wentLighterTo = NextTargets.wentLighterTo(sets.stream()
                                                .filter(WorkoutStore.LoggedSet::wentLighter).map(WorkoutStore.LoggedSet::loadKg).toList(), marksNeeded);
                                        return NextTargets.session(kind, region, range, sets.stream().map(set -> new TrainingLog.WorkSet(set.exerciseId(),
                                                                workout.startedAt(), null, set.loadKg(), set.reps(), set.rir(), set.side())).toList(),
                                                        planned.targetRir(), !uncleanExerciseIds.contains(planned.exerciseId()), wentLighterTo)
                                                .flatMap(session -> next(session, p, wentLighterTo.isPresent(), thisWeeksSets, planned.targetRir(),
                                                        load -> gym.map(inUse -> LoadSteps.round(exercise.equipment(), exercise.id(), inUse,
                                                                        session.loadKg(), load, maxJump))
                                                                .orElse(new LoadSteps.Rounding.Unknown())))
                                                .stream();
                                    })
                                    .toList();
                            NextTargets.weaker(sides.stream().map(Next::target).toList())
                                    .flatMap(target -> sides.stream().filter(side -> side.target().equals(target)).findFirst())
                                    .ifPresentOrElse(side -> programs.setNext(account, planned.id(), side.target().loadKg(), side.target().reps(), side.target().rackEnds(),
                                            side.fromKg(), workout.startedAt()), () -> programs.clearNext(account, planned.id(), workout.startedAt()));
                        });
                    }
                });
    }

    /** {@code loadHeld}: the user went lighter in this session (K-1262) — the load is repeated, not added. */
    private static Optional<Next> next(LiftSession session, Parameters parameters, boolean loadHeld, int thisWeeksSets, int plannedRir,
            Function<BigDecimal, LoadSteps.Rounding> rounding) {
        return NextTargets.after(session, Progression.next(session, parameters), loadHeld, thisWeeksSets, plannedRir, rounding, parameters)
                .map(target -> new Next(target, session.loadKg()));
    }
}
