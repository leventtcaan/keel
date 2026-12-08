package app.keel.decision;

import app.keel.consent.ConsentGate;
import app.keel.consent.ConsentKind;
import app.keel.engine.Action;
import app.keel.engine.ActivityLevel;
import app.keel.engine.CheckIn;
import app.keel.engine.Consistency;
import app.keel.engine.Decision;
import app.keel.engine.DecisionPipeline;
import app.keel.engine.DeclaredContext;
import app.keel.engine.EnergyBudget;
import app.keel.engine.Experience;
import app.keel.engine.FatEstimate;
import app.keel.engine.FirstWeekAdjustment;
import app.keel.engine.FirstWeeks;
import app.keel.engine.HistoryStart;
import app.keel.engine.InitialTarget;
import app.keel.engine.MacroTargets;
import app.keel.engine.MiniCutGate;
import app.keel.engine.ParameterKey;
import app.keel.engine.ParameterSet;
import app.keel.engine.Parameters;
import app.keel.engine.Phase;
import app.keel.engine.PhaseGate;
import app.keel.engine.Profile;
import app.keel.engine.SafetyNet;
import app.keel.engine.ShapeProjection;
import app.keel.engine.Sex;
import app.keel.engine.Snapshot;
import app.keel.engine.TrainingStatus;
import app.keel.engine.TrainingTrend;
import app.keel.engine.WaistTrend;
import app.keel.engine.WhatIf;
import app.keel.engine.WeekTally;
import app.keel.engine.WeighIn;
import app.keel.engine.WeighInWeek;
import app.keel.engine.WeightSeries;
import app.keel.engine.WeightTrend;
import app.keel.identity.AccountDates;
import app.keel.measurement.Measurements;
import app.keel.profile.Goal;
import app.keel.profile.ProfileFacts;
import app.keel.profile.Profiles;
import app.keel.shared.AccountId;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import app.keel.subscription.Entitlements;
import app.keel.subscription.FreeCallUse;
import app.keel.training.TrainingCalls;
import app.keel.training.TrainingMoveTargets;
import app.keel.training.HeldMove;
import app.keel.training.PhaseCardio;
import app.keel.training.PlannedDays;
import app.keel.training.TrainingStatusReader;
import java.math.BigDecimal;
import java.math.MathContext;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Supplier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The weekly call (K-212, ADR-003): the Snapshot from the modules' APIs — the profile, the daily weights, this week's
 * answers, the plan — never their tables; the engine decides; the call is kept with its Snapshot and the parameters'
 * hash. The week is the user's check-in day in their own time zone (L3 P13).
 *
 * <p>What the data says is read, not asked (K-213): where the waist went over the decision window. The plan's target is in
 * it (K-216), with the exercise burn not known. The fat estimate comes from the waist (K-224; U4: internal only). Where training stands is read from the set log (K-221, TrainingStatusReader); adherence is counted from
 * the logs over the window (K-220, WeekLogs).
 *
 * <p>Applying a call (K-216): only the latest, only what it is about, and only on the plan it judged; the call keeps when
 * it was applied and undone and the plan before and after. Declining it (K-963, ADR-077 #3) keeps last week's plan and
 * the call on record, unchanged (U2); never a call resting on the safety net (U13).
 */
@Service
class DecisionService {

    private final CallStore calls;
    private final Profiles profiles;
    private final Measurements measurements;
    private final ConsentGate consent;
    private final ParameterSet parameters;
    private final QuestionBudget budget;
    private final Clock clock;
    private final WeekLogs logs;
    private final TrainingCalls training;
    private final TrainingMoveTargets moves;
    private final TrainingStatusReader statuses;
    private final PlannedSessions planned;
    private final StateStore states;
    private final AccountDates accounts;
    private final Entitlements entitlements;
    private final FreeCalls freeCalls;
    private final FreeCallUse freeCallUse;
    private final PhaseCardio phaseCardio;
    private final OwnTargets ownTargets;
    private final RecapStore recaps;

    private static final int DAYS_PER_WEEK = 7;

    DecisionService(CallStore calls, Profiles profiles, Measurements measurements, ConsentGate consent, ParameterSet parameters,
            QuestionBudget budget, Clock clock, WeekLogs logs, TrainingCalls training, TrainingStatusReader statuses, StateStore states,
            AccountDates accounts, PlannedSessions planned, TrainingMoveTargets moves, Entitlements entitlements, FreeCalls freeCalls, FreeCallUse freeCallUse,
            PhaseCardio phaseCardio, OwnTargets ownTargets, RecapStore recaps) {
        this.recaps = recaps;
        this.phaseCardio = phaseCardio;
        this.ownTargets = ownTargets;
        this.freeCallUse = freeCallUse;
        this.entitlements = entitlements;
        this.freeCalls = freeCalls;
        this.moves = moves;
        this.planned = planned;
        this.accounts = accounts;
        this.states = states;
        this.statuses = statuses;
        this.logs = logs;
        this.training = training;
        this.calls = calls;
        this.profiles = profiles;
        this.measurements = measurements;
        this.consent = consent;
        this.parameters = parameters;
        this.budget = budget;
        this.clock = clock;
    }

    /** Contract CheckIn: this week, the questions it needs (none once answered), whether it has been answered. */
    record CheckInView(LocalDate weekOf, List<CheckInQuestions.Question> questions, boolean answered) {
    }

    /** What the week's check-in reads: the user's calendar, body and parameters, and what the data already says. */
    private record Week(ProfileFacts profile, LocalDate today, LocalDate weekOf, Sex sex, Parameters parameters, Profile body,
            List<WeighIn> weights, CheckIn dataSays, Optional<FatEstimate.Estimate> fatEstimate, Optional<BigDecimal> fatForEnergy,
            boolean safetyHold, Optional<DeclaredContext> declared, OptionalInt waistSpanDays, Optional<FirstWeekAdjustment.Week> firstWeek,
            Optional<LocalDate> historyStart, boolean beforeFirstCall) {

        /**
         * The same week read as of {@code day}, with the state declared in that day's own seven days: the engine run for the next
         * check-in on the data there is now (K-1453).
         */
        Week on(LocalDate day, Optional<DeclaredContext> declaredThen) {
            return new Week(profile, day, weekOf, sex, parameters, body, weights, dataSays, fatEstimate, fatForEnergy, safetyHold, declaredThen,
                    waistSpanDays, firstWeek, historyStart, beforeFirstCall);
        }

        Week withFirstWeek(Optional<FirstWeekAdjustment.Week> week) {
            return new Week(profile, today, weekOf, sex, parameters, body, weights, dataSays, fatEstimate, fatForEnergy, safetyHold, declared,
                    waistSpanDays, historyStart.isPresent() ? week.map(FirstWeekAdjustment.Week::withHistoryRead) : week, historyStart, beforeFirstCall);
        }
    }

    /** This week's check-in and its questions (K-213): only what the engine would wait for, within the budget. */
    @Transactional(readOnly = true)
    CheckInView currentCheckIn(AccountId account) {
        consent.require(account, ConsentKind.HEALTH_DATA);
        Week read = week(account);
        if (taken(account, read.weekOf())) {
            return new CheckInView(read.weekOf(), List.of(), true);
        }
        if (beforeTheFirstCall(account, read)) {
            throw new ApiException(ErrorCode.NOT_FOUND);
        }
        Week week = closingTheFirstWeek(account, read);
        // Before the first call there is no plan yet: the first one, as the answers would start it, not stored; likewise
        // the estimate a plan without a target would get.
        CallStore.Plan plan = calls.plan(account).map(existing -> withEstimate(existing, week))
                .orElseGet(() -> firstPlan(week, ownTargets.startingKcal(account)));
        // What the set log reads of training and recovery is what the data says (K-1218): where it reads, the question is not asked.
        CheckIn dataSays = recapTraining(account, week,
                TrainingTrend.withLog(dataSays(week, counted(account, week, plan).count()), trainingLog(account, week)));
        Optional<TrainingStatus> training = training(account, week);
        // The cycle question first, outside the budget: a safety question (V4, ADR-020 L-1), asked in the low energy band —
        // and after a hard stop, when this week's call, on the data or on the answers asked for, would open a deficit
        // again and waits for it (K-229).
        Function<CheckIn, Decision> engine = engine(week, plan, training);
        // The data disagreeing with itself, or a risky week of the first eight (K-513), opens the larger budget.
        boolean firstWeeksRisk = firstWeeks(account, week.profile(), week.today(), week.parameters(), () -> week)
                .map(first -> !first.risk().isEmpty()).orElse(false);
        int weekBudget = budget.forWeek(CheckInQuestions.largerBudget(dataSays, plan.phase(), firstWeeksRisk));
        List<Answers.Kind> spine = CheckInQuestions.needed(engine, dataSays, weekBudget);
        List<Answers.Kind> asked = new ArrayList<>();
        Snapshot unanswered = snapshot(week, plan, dataSays, false, false, training);
        if (CheckInQuestions.asksAboutTheCycle(week.sex(), SafetyNet.energyAvailability(unanswered, week.parameters()))
                || CheckInQuestions.cycleAwaited(engine, dataSays, spine)) {
            asked.add(Answers.Kind.CYCLE_STOPPED);
        }
        asked.addAll(spine);
        // The third paused week running (K-516, ADR-038 #5): once, inside the budget.
        if (spine.size() < weekBudget && CheckInQuestions.asksWhetherStillSo(states.current(account, week.today()).isPresent(),
                states.declaredDays(account, week.today().minusWeeks(budget.stillAfterPausedWeeks()), week.today()), week.today(),
                budget.stillAfterPausedWeeks(), states.lastStillSo(account))) {
            asked.add(Answers.Kind.STATE_STILL);
        }
        // A question the engine stops needing after an earlier answer says so (U1: the phone reads it, it does not know the tree).
        Map<Answers.Kind, CheckInQuestions.OnlyAfter> onlyAfter = CheckInQuestions.onlyAfter(engine, dataSays, spine, weekBudget);
        return new CheckInView(week.weekOf(), asked.stream().map(kind -> CheckInQuestions.describe(kind, onlyAfter.get(kind))).toList(), false);
    }

    /**
     * This week's call from these answers. A clientId sent again gets the call it made (the engine does not run twice);
     * another week's answers, or a second call this week, are CONFLICT; an answer the engine never waits for is refused.
     */
    @Transactional
    CallStore.Call checkIn(AccountId account, UUID clientId, LocalDate weekOf, List<Answers.Answer> answered) {
        return checkIn(account, clientId, weekOf, answered, false);
    }

    /** {@code enforced}: the lock applies to this client (ClientFeatures.enforced, ADR-091 Ek 1); only then may the call be held back. */
    @Transactional
    CallStore.Call checkIn(AccountId account, UUID clientId, LocalDate weekOf, List<Answers.Answer> answered, boolean enforced) {
        calls.lockTargets(account);
        consent.require(account, ConsentKind.HEALTH_DATA);
        Optional<CallStore.Call> replay = calls.byClient(account, clientId);
        if (replay.isPresent()) {
            return replay.get();
        }
        Week read = week(account);
        if (!weekOf.equals(read.weekOf()) || taken(account, weekOf) || beforeTheFirstCall(account, read)) {
            throw new ApiException(ErrorCode.CONFLICT);
        }
        Week week = closingTheFirstWeek(account, read);
        Answers.Read answers;
        try {
            answers = Answers.read(answered, week.sex());
        } catch (IllegalArgumentException unreadable) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, unreadable);
        }
        // What the data says (the waist) is not overwritten by an answer. A question the engine can wait for is taken
        // even if this moment's data would not ask it: data can change between asking and answering (K-213 review).
        if (!answered.stream().map(Answers.Answer::kind).allMatch(CheckInQuestions::answerable)) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED);
        }
        CallStore.Plan plan = calls.plan(account).map(existing -> {
            CallStore.Plan estimated = withEstimate(existing, week);
            if (!estimated.equals(existing)) {
                calls.replace(account, estimated);
            }
            return estimated;
        }).orElseGet(() -> {
            // The first plan starts from the user's own calories where they set them (ADR-110 Ek 2); from here the plan holds them.
            Optional<Integer> own = ownTargets.startingKcal(account);
            CallStore.Plan first = calls.start(account, firstPlan(week, own));
            // Only once the plan holds it (review of #1109: with no weigh-in left the plan starts without a target, as before, and the
            // user's number waits for the estimate).
            if (own.isPresent() && own.get().equals(first.targetKcal())) {
                ownTargets.saveStartingKcal(account, null);
            }
            return first;
        });
        // Not still so (K-516): the state ends yesterday; this week, declared, still waits.
        if (answers.stateOver()) {
            states.end(account, week.today());
        }
        // Still so (K-525): the question waits as many weeks from today.
        if (answers.stillSo()) {
            states.stillSo(account, week.today());
        }
        WeekLogs.Counted window = counted(account, week, plan);
        Optional<Consistency.WindowCount> counted = window.count();
        CheckIn dataSays = dataSays(week, counted);
        // Appetite and how the first week felt are the user's answers (K-227, ADR-077 #4): no data says them.
        // A recap's "no sessions" is the week's "haven't trained" where no answer said otherwise (ADR-278 #4).
        CheckIn answeredIn = recapTraining(account, week, new CheckIn(answers.checkIn().training(), answers.checkIn().recovery(), dataSays.waist(),
                dataSays.adherence(), answers.checkIn().appetite(), week1Feel(answers.checkIn().week1Feel(), week.firstWeek().isPresent())));
        // The set log wins where it reads (K-1218, ADR-091 Ek 7): the call is made on it, kept with it, and says it beside the answer.
        TrainingTrend.Reading log = trainingLog(account, week);
        CheckIn checkIn = TrainingTrend.withLog(answeredIn, log);
        Optional<TrainingStatus> status = training(account, week);
        Snapshot snapshot = snapshot(week, plan, checkIn, answers.menstrualLossReported(), answers.cycleResolved(), status);
        Decision decision = TrainingTrend.decide(tried -> DecisionPipeline.decide(
                snapshot(week, plan, tried,answers.menstrualLossReported(), answers.cycleResolved(), status), week.parameters()), answeredIn, log);
        Map<String, Object> kept = DecisionJson.of(decision);
        // Logging free, the call paid (ADR-091 Ek 1): a full call past the free allowance of an account without the subscription is
        // kept, so subscribing shows it, but not applied: the plan stays as it was. The safety net is never full, so never held (U6);
        // nor is a "not yet", whatever its reason (ADR-091 Ek 8): it spends nothing and its reason is always shown.
        FreeCalls.Use use = freeCalls.use(enforced, DecisionPipeline.windowRead(snapshot, week.parameters()), kept, freeCallUse.used(account),
                entitlements.active(account, clock.instant()));
        boolean held = use.heldBack();
        CallStore.Call call = new CallStore.Call(UUID.randomUUID(), clientId, weekOf, week.today(), clock.instant(), parameters.versionHash(),
                StoredSnapshot.of(snapshot, counted, week.waistSpanDays(), window.kinds()), kept, application(decision));
        if (!calls.keep(account, call, held, use.spends())) {
            // The same clientId or this week, stored at the same moment by another request.
            return calls.byClient(account, clientId).orElseThrow(() -> new ApiException(ErrorCode.CONFLICT));
        }
        if (use.spends()) {
            freeCallUse.record(account); // outside the health data: wiping the calls does not give the free one back
        }
        return held ? call : appliedByDefault(account, call);
    }

    /**
     * Applied by default (ADR-077 #3, B11; K-1000): a call that moves the plan is applied as it is made, through the one
     * apply path ("Use this call" later is the same path). A safety call too (U13); it is never declinable. When the apply
     * cannot move the plan now (another call moved it meanwhile, a program call without a program), the call stays
     * PENDING, kept as made, and the app offers "Use this call". The first week's day calls are NOT_NEEDED: the days are
     * the user's to pick (Ek 1).
     */
    private CallStore.Call appliedByDefault(AccountId account, CallStore.Call call) {
        if (call.application() != CallStore.Application.PENDING) {
            return call;
        }
        return appliedAsMade(() -> apply(account, call.id())) ? calls.byId(account, call.id()).orElse(call) : call;
    }

    /**
     * Runs the apply of a call just made: true when it moved the plan; false when it could not now (CONFLICT: the call stays
     * PENDING as made, nothing changed); anything else (not found, no consent) is not swallowed.
     */
    static boolean appliedAsMade(Runnable apply) {
        try {
            apply.run();
            return true;
        } catch (ApiException notNow) {
            if (notNow.code() != ErrorCode.CONFLICT) {
                throw notNow;
            }
            return false;
        }
    }

    /** The profile, today and the week on the user's calendar, the body, the weights, and what the data says (the waist). */
    private Week week(AccountId account) {
        return week(account, ErrorCode.CONFLICT);
    }

    private Week week(AccountId account, ErrorCode unreadable) {
        // The Snapshot needs the user's sex, height, birth year and check-in day.
        ProfileFacts profile = profiles.of(account).orElseThrow(() -> new ApiException(unreadable));
        LocalDate today = LocalDate.now(clock.withZone(profile.timeZone()));
        int age = today.getYear() - profile.birthYear();
        if (age < 1) {
            // Born this year (or next, on a calendar behind UTC): no body the engine can read (K-212 review).
            throw new ApiException(unreadable);
        }
        Sex sex = Sex.valueOf(profile.sex().name());
        Parameters p = parameters.forSex(sex);
        LocalDate evaluationFrom = today.minusDays(p.wholeNumber(ParameterKey.EVALUATION_WINDOW_DAYS) - 1L);
        Optional<LocalDate> historyStart = historyStart(account, today, evaluationFrom, p);
        List<WeighIn> weights = historyStart.map(start -> measurements.dailyWeightsWithHistory(account, evaluationFrom, today, start,
                calls.firstMadeOn(account).orElse(today.plusDays(1)))).orElseGet(() -> measurements.dailyWeights(account, evaluationFrom, today));
        // The waist over the decision window.
        LocalDate weekOf = CheckInWeek.weekOf(today, profile.checkInDay());
        List<WaistTrend.Reading> waists = measurements.waists(account, today.minusDays(p.wholeNumber(ParameterKey.DECISION_WINDOW_DAYS) - 1L), today);
        CheckIn.Waist waist = WaistTrend.direction(waists, p);
        CheckIn dataSays = new CheckIn(CheckIn.Training.UNKNOWN, CheckIn.Recovery.UNKNOWN, waist, Optional.empty(), CheckIn.Appetite.UNKNOWN);
        Optional<BigDecimal> fromWaist = fatFromWaist(account, profile, today, p);
        return new Week(profile, today, weekOf, sex, p, new Profile(age, profile.heightCm()), weights, dataSays,
                FatEstimate.of(fromWaist), FatEstimate.forEnergy(fromWaist, p),
                SafetyHolds.from(calls.outcomes(account)),
                // A state declared on a day of this check-in week (K-516, ADR-038).
                states.latest(account, today.minusDays(DAYS_PER_WEEK - 1L), today), WaistTrend.spanDays(waists), Optional.empty(), historyStart,
                calls.firstMadeOn(account).isEmpty());
    }

    /**
     * The day the plan starts on the scale's own history (K-1450, ADR-053 Ek 1). Before the first call: the decision window's first day,
     * when the window read with the imported weigh-ins has the full count every week (HistoryStart); else none, and the plan starts on
     * the first call's day as before. Once calls are made: the plan's start, while it is a day before the first call (the plan the first
     * call started on its history); a later plan (a new direction) starts on its own day and reads no history.
     */
    private Optional<LocalDate> historyStart(AccountId account, LocalDate today, LocalDate evaluationFrom, Parameters p) {
        Optional<LocalDate> firstCall = calls.firstMadeOn(account);
        if (firstCall.isPresent()) {
            return calls.plan(account).map(CallStore.Plan::planStart).filter(start -> start.isBefore(firstCall.get()));
        }
        LocalDate windowFrom = today.minusDays(p.wholeNumber(ParameterKey.DECISION_WINDOW_DAYS) - 1L);
        List<WeighIn> withHistory = measurements.dailyWeightsWithHistory(account, evaluationFrom, today, windowFrom, today.plusDays(1));
        // The scale's history (ADR-053 Ek 1): only a window the imported weigh-ins fill in. The app's own weigh-ins alone (a first call
        // made weeks late) keep the observation, as before.
        if (withHistory.size() == measurements.dailyWeights(account, evaluationFrom, today).size()) {
            return Optional.empty();
        }
        return HistoryStart.planStart(today, new WeightSeries(withHistory), p);
    }

    /**
     * How the first week felt, as the call reads it: only the check-in that closes the first week reads it; sent in any
     * other week it is taken (a question shown is never refused) but neither read nor kept.
     */
    static CheckIn.Week1Feel week1Feel(CheckIn.Week1Feel answered, boolean closesTheFirstWeek) {
        return closesTheFirstWeek ? answered : CheckIn.Week1Feel.UNKNOWN;
    }

    /**
     * The week with the first week's facts when its check-in closes it (K-962, ADR-077 #4): the program's weekdays, the
     * profile's when it puts none on a weekday (K-527); the sessions from the logs; the experience from the profile.
     */
    private Week closingTheFirstWeek(AccountId account, Week week) {
        ZoneId zone = week.profile().timeZone();
        LocalDate began = firstDay(account, zone);
        if (!week.weekOf().equals(FirstWeekFacts.closingCheckIn(began, week.profile().checkInDay()))) {
            return week;
        }
        Set<DayOfWeek> programDays = statuses.programDays(account);
        Set<DayOfWeek> trainingDays = programDays.isEmpty() ? week.profile().trainingDays() : programDays;
        // A session moved in its week is planned where it was moved, not on its weekday (K-964).
        PlannedDays plannedDays = programDays.isEmpty() ? PlannedDays.weekly(trainingDays)
                : statuses.plannedDays(account, began, week.weekOf()).orElse(PlannedDays.weekly(trainingDays));
        // On the plan's training weekdays: the days the call suggests are none of them (K-1000, ADR-077 Ek 4).
        return week.withFirstWeek(FirstWeekFacts.of(began, week.profile().checkInDay(), week.weekOf(), plannedDays::on,
                logs.sessionDays(account, zone, began, week.weekOf()), planned.perWeek(account, week.profile()),
                week.profile().experience().map(experience -> Experience.valueOf(experience.name()))).map(first -> first.withWeekdays(trainingDays)));
    }

    /**
     * The engine's internal fat estimate (K-224, ADR-027 #11; U4: it leaves the engine as nothing but its decisions): the
     * latest waist day in the evaluation window, and for the low-energy rule the waist's band read cautiously (K-230); a waist
     * no body could have gives none (H8 A4).
     */
    private Optional<BigDecimal> fatFromWaist(AccountId account, ProfileFacts profile, LocalDate today, Parameters p) {
        LocalDate from = today.minusDays(p.wholeNumber(ParameterKey.EVALUATION_WINDOW_DAYS) - 1L);
        List<WaistTrend.Reading> waists = measurements.waists(account, from, today);
        return waists.stream().map(WaistTrend.Reading::day).max(LocalDate::compareTo).flatMap(last -> {
            List<BigDecimal> onLastDay = waists.stream().filter(reading -> reading.day().equals(last)).map(WaistTrend.Reading::cm).toList();
            BigDecimal cm = onLastDay.stream().reduce(BigDecimal.ZERO, BigDecimal::add).divide(BigDecimal.valueOf(onLastDay.size()), MathContext.DECIMAL64);
            return FatEstimate.rfm(profile.heightCm(), cm, p);
        });
    }

    /**
     * The first day on the user's calendar (K-993, ADR-077 Ek 3): the day the plan was first shown; else the day onboarding
     * finished (K-990, Ek 2); for a profile saved before that was kept, the first sign-in. The first week, the first call's day and the first eight weeks all count from it.
     */
    private LocalDate firstDay(AccountId account, ZoneId zone) {
        return FirstWeekFacts.firstDay(profiles.planSeenAt(account), calls.firstMadeOn(account), profiles.onboardedAt(account), () -> accounts.began(account),
                zone);
    }

    /**
     * No call yet and the first call's day not come (K-990): the first week is watched, not decided on (U8) — the same rule
     * for offering the check-in and for taking its answers. Once a call is made, the weeks turn as they always did.
     */
    private boolean beforeTheFirstCall(AccountId account, Week week) {
        return calls.firstMadeOn(account).isEmpty()
                && !FirstWeekFacts.firstCallOpen(firstDay(account, week.profile().timeZone()), week.profile().checkInDay(), week.today());
    }

    /** One call a week (K-212): the same rule for offering the check-in and for taking its answers. */
    private boolean taken(AccountId account, LocalDate weekOf) {
        return CheckInWeek.taken(weekOf, calls.newestFirst(account, Optional.empty(), 1).stream().findFirst().map(CallStore.Call::weekOf));
    }

    /** The engine on this week's data with the answers tried, before any cycle answer (the questions are found with it). */
    private Function<CheckIn, Decision> engine(Week week, CallStore.Plan plan, Optional<TrainingStatus> training) {
        return checkIn -> DecisionPipeline.decide(snapshot(week, plan, checkIn, false, false, training), week.parameters());
    }

    /**
     * What the data says, with how the plan was followed over the window, counted from the logs (K-220). The first call on the scale's
     * own history (K-1450, ADR-053 Ek 1 #3) reads weeks that had no plan in them: the plan there was the user's own eating, followed by
     * definition, so without a whole week in the app to count it reads as followed; a counted week always wins.
     */
    private CheckIn dataSays(Week week, Optional<Consistency.WindowCount> counted) {
        if (counted.isEmpty() && week.beforeFirstCall() && week.historyStart().isPresent()) {
            return week.dataSays().withAdherence(BigDecimal.ONE);
        }
        return counted.map(count -> week.dataSays().withAdherence(count.ratio())).orElse(week.dataSays());
    }

    /**
     * A recap said no sessions on every day of the check-in week before today and the log has none in it (ADR-278 #4): the week's
     * "haven't trained" (ADR-077 Ek 12, a fact), so the question is not asked again. Only where nothing said the training yet: an
     * answer or the set log wins. It never moves a call toward a change (RecapNeverMovesTowardAChangeProperties).
     */
    private CheckIn recapTraining(AccountId account, Week week, CheckIn checkIn) {
        if (checkIn.training() != CheckIn.Training.UNKNOWN) {
            return checkIn;
        }
        LocalDate today = week.today();
        boolean session = !logs.sessionDays(account, week.profile().timeZone(), today.minusDays(DAYS_PER_WEEK - 1L), today.plusDays(1)).isEmpty();
        boolean notTrained = GapRecap.notTrained(recaps.noSessionDays(account, today.minusDays(DAYS_PER_WEEK - 1L), today), today, session);
        return notTrained ? checkIn.withTraining(CheckIn.Training.NOT_TRAINED) : checkIn;
    }

    /** The window's count from the logs (K-220): its ratio is the adherence the engine reads; its numbers are kept (K-526). */
    private WeekLogs.Counted counted(AccountId account, Week week, CallStore.Plan plan) {
        return logs.counted(account, week.profile(), week.today(), countedFrom(account, week, plan), bodyweight(account, week), week.body().ageYears(),
                week.parameters());
    }

    /**
     * The plan as the count reads it. A phase started on the scale's history (K-1450) is counted from the first day in the app, not over
     * the history's weeks, which had no plan to follow (ADR-053 Ek 1 #3): the history read before the first call, or a phase that began
     * before the first call's day. Every other plan is read as it is.
     */
    private CallStore.Plan countedFrom(AccountId account, Week week, CallStore.Plan plan) {
        Optional<LocalDate> firstCall = calls.firstMadeOn(account);
        boolean fromHistory = firstCall.map(day -> plan.phaseStart().isBefore(day)).orElse(week.historyStart().isPresent());
        if (!fromHistory) {
            return plan;
        }
        LocalDate first = firstDay(account, week.profile().timeZone());
        return first.isAfter(plan.phaseStart()) ? new CallStore.Plan(plan.phase(), first, plan.planStart().isAfter(first) ? plan.planStart() : first,
                plan.targetKcal(), plan.observingMaintenance(), plan.stepsPerDay(), plan.miniCutUntil()) : plan;
    }

    // Today's trend weight, or the last weight known however old (K-216 review).
    private Optional<BigDecimal> bodyweight(AccountId account, Week week) {
        return WeightTrend.at(new WeightSeries(week.weights()), week.today(), week.parameters().wholeNumber(ParameterKey.TREND_DISPLAY_DAYS))
                .or(() -> measurements.latestWeightKg(account));
    }

    /** Where training stands, from the set log (K-221): read once per check-in, only where the engine runs. */
    private Optional<TrainingStatus> training(AccountId account, Week week) {
        // A week with a declared day is neither kept nor missed (K-516, ADR-038).
        return statuses.status(account, week.today(), week.profile().timeZone(), week.profile().checkInDay(),
                states.declaredDaysUpTo(account, week.today()));
    }

    /** What the set log says about training and recovery (K-1218): nothing where it is thin, in a declared or lighter week, or without a program. */
    private TrainingTrend.Reading trainingLog(AccountId account, Week week) {
        return statuses.trend(account, week.today(), week.profile().timeZone(), bodyweight(account, week), states.declaredDaysUpTo(account, week.today()),
                week.parameters());
    }

    private Snapshot snapshot(Week week, CallStore.Plan plan, CheckIn checkIn, boolean menstrualLossReported, boolean cycleResolved,
            Optional<TrainingStatus> training) {
        if (plan.planStart().isAfter(week.today())) {
            // The plan began on a later date than today on the user's calendar now (a time zone moved west).
            throw new ApiException(ErrorCode.CONFLICT);
        }
        // The plan's target is what the calorie ladder moves (K-216); what training burns is not known yet.
        Snapshot snapshot = new Snapshot(week.today(), week.sex(), plan.phase(), plan.planStart(), new WeightSeries(week.weights()),
                week.fatEstimate().map(FatEstimate.Estimate::lowerPct), Optional.ofNullable(plan.targetKcal()).map(EnergyBudget::exerciseUnknown),
                menstrualLossReported, checkIn, Optional.of(week.body()), plan.observingMaintenance(), plan.phaseStart(), training,
                week.fatEstimate().map(FatEstimate.Estimate::higherPct), week.safetyHold(), cycleResolved, Optional.ofNullable(plan.miniCutUntil()),
                week.fatForEnergy(), week.declared());
        // The check-in that closes the first week: its call comes from the sessions (K-962).
        return week.firstWeek().map(snapshot::withFirstWeek).orElse(snapshot);
    }

    /**
     * The first plan: the direction the user chose, and the starting target — the maintenance estimate, watched before
     * it is judged (K-114). Without a weigh-in there is no estimate yet; the engine says there is not enough data. The user's own
     * calories, set before the first check-in, are the target instead (ADR-110 Ek 2: "your number, the engine goes on"), not watched as
     * maintenance (ADR-110 Ek 1 #2: the user's number is not the formula's estimate).
     */
    private CallStore.Plan firstPlan(Week week, Optional<Integer> own) {
        Phase phase = startingPhase(week.profile(), week.fatEstimate(), week.parameters());
        Integer estimate = estimate(week);
        // The user's number needs a weigh-in too (review of #1109): the plan's targets are read at a bodyweight; without one the plan
        // starts without a target, as it always did, and the number is kept for when there is one.
        // On the scale's own history the plan starts where that history's window does (K-1450): the call reads it as its window.
        // The phase starts there too: a plan never starts before its phase (V11's phase_start <= plan_start); what is counted as followed
        // still starts on the first day in the app (counted).
        LocalDate planStart = week.historyStart().orElse(week.today());
        return own.filter(kcal -> estimate != null).map(kcal -> new CallStore.Plan(phase, planStart, planStart, kcal, false, null))
                .orElseGet(() -> new CallStore.Plan(phase, planStart, planStart, estimate, true, null));
    }

    /**
     * The engine's own starting calories (K-114's estimate), before any number of the user's (ADR-110 Ek 2): what Daily targets says is
     * suggested before the first check-in. None without a weigh-in, or a profile the engine cannot read.
     */
    @Transactional(readOnly = true)
    Optional<Integer> suggestedStartingKcal(AccountId account) {
        try {
            return Optional.ofNullable(estimate(week(account)));
        } catch (ApiException unreadable) {
            return Optional.empty();
        }
    }

    /** The direction the user chose; "Decide for me", the phase gate on the fat estimate — without one, a cut (ADR-027 #17, G4 K-4). */
    private static Phase startingPhase(ProfileFacts profile, Optional<FatEstimate.Estimate> fat, Parameters p) {
        return phaseFor(profile.goal(), fat, p);
    }

    /** The phase a goal asks for: the user's direction, or "Decide for me"'s phase gate on the fat estimate (ADR-027 #17). */
    private static Phase phaseFor(Goal goal, Optional<FatEstimate.Estimate> fat, Parameters p) {
        return switch (goal) {
            case LOSE_FAT -> Phase.CUT;
            case BUILD_MUSCLE -> Phase.BULK;
            case DECIDE_FOR_ME -> PhaseGate.startingPhase(fat.map(FatEstimate.Estimate::lowerPct), fat.map(FatEstimate.Estimate::higherPct), p);
        };
    }

    /**
     * The phase in force, for training's cardio (K-959, ADR-074 #1, through CurrentPhase): the plan's, or before the first
     * call the one the first plan would start with, as the check-in would start it. None without a profile. No consent
     * check: without the health data consent there is no plan nor measurement to read (K-231), and the goal decides.
     */
    @Transactional(readOnly = true)
    Optional<Phase> phaseNow(AccountId account) {
        Optional<CallStore.Plan> plan = calls.plan(account);
        if (plan.isPresent()) {
            return Optional.of(plan.get().phase());
        }
        return profiles.of(account).map(profile -> {
            Parameters p = parameters.forSex(Sex.valueOf(profile.sex().name()));
            Optional<BigDecimal> fromWaist = fatFromWaist(account, profile, LocalDate.now(clock.withZone(profile.timeZone())), p);
            return startingPhase(profile, FatEstimate.of(fromWaist), p);
        });
    }

    /** What changing the goal to {@code goal} would do now (K-1340, ADR-140 #4): nothing is written. */
    @Transactional(readOnly = true)
    Direction direction(AccountId account, Goal goal) {
        return turn(account, goal, false);
    }

    /**
     * The goal changed, and the plan with it, in one go (ADR-140): the engine's own change of direction (PlanChange, from today
     * at the maintenance estimate, watched); a goal whose phase is the plan's, or no plan, writes the goal alone. Answers what
     * a change to the same goal would do now, which is nothing.
     */
    @Transactional
    Direction changeDirection(AccountId account, Goal goal) {
        turn(account, goal, true);
        return turn(account, goal, false);
    }

    private Direction turn(AccountId account, Goal goal, boolean write) {
        ProfileFacts profile = profiles.of(account).orElseThrow(() -> new ApiException(ErrorCode.CONFLICT));
        // Without the health data consent there is no plan to read (K-231): the goal is the first plan's, as before it.
        if (write) {
            // A change of goal moves the plan's calories as a target edit would: one at a time (ADR-110 Ek 1, the same lock first).
            calls.lockTargets(account);
        }
        Optional<CallStore.Plan> plan = !consent.granted(account, ConsentKind.HEALTH_DATA) ? Optional.empty()
                : write ? calls.lockedPlan(account) : calls.plan(account);
        if (plan.isEmpty()) {
            if (write) {
                profiles.changeGoal(account, goal);
            }
            return Direction.nothing(goal, Optional.empty());
        }
        Week week = week(account);
        Parameters p = week.parameters();
        CallStore.Plan before = plan.get();
        Phase to = phaseFor(goal, week.fatEstimate(), p);
        if (to == before.phase()) {
            if (write) {
                profiles.changeGoal(account, goal);
            }
            return Direction.nothing(goal, Optional.of(to));
        }
        CallStore.Plan after = PlanChange.after(before, new app.keel.engine.Action.ChangePhase(to), week.today(), p, maintenance(account, week))
                .orElseThrow();
        if (write) {
            profiles.changeGoal(account, goal);
            calls.replace(account, after);
            // The new direction's calories are the engine's again, not the user's own (ADR-110 Ek 1 #1, ADR-140): kept as a change.
            if (before.targetKcal() != null && after.targetKcal() != null && !before.targetKcal().equals(after.targetKcal())) {
                ownTargets.record(account, clock.instant(), OwnTargets.Field.CALORIES, before.targetKcal(), after.targetKcal(), false);
            }
            return Direction.nothing(goal, Optional.of(to));
        }
        Optional<PlanTargets> old = planTargets(account, week, before);
        Optional<PlanTargets> now = planTargets(account, week, after);
        Optional<ActivityLevel> activity = profile.activity().map(level -> ActivityLevel.valueOf(level.name()));
        Optional<Direction.CardioWeek> cardioBefore = cardioWeek(account, before.phase(), profile, activity, week.today(), p);
        Optional<Direction.CardioWeek> cardioAfter = cardioWeek(account, to, profile, activity, week.today(), p);
        // This week's call was judged on the old direction: once the plan turns it cannot be used (apply: CONFLICT).
        boolean callPassed = calls.newestFirst(account, Optional.empty(), 1).stream().findFirst()
                .filter(call -> call.application() == CallStore.Application.PENDING || call.application() == CallStore.Application.DECLINED)
                .isPresent();
        Optional<Direction.TurnBack> turnsBack = PhaseGate.check(snapshot(week, after, CheckIn.NONE, false, false, Optional.empty()), p)
                .filter(decision -> decision.action() instanceof app.keel.engine.Action.ChangePhase)
                .map(decision -> new Direction.TurnBack(((app.keel.engine.Action.ChangePhase) decision.action()).to(),
                        decision.reasons().getFirst().rule().value()));
        return new Direction(goal, Optional.of(before.phase()), Direction.Change.of(before.phase(), to), Direction.Change.of(before.targetKcal(), after.targetKcal()),
                Direction.Change.of(old.map(PlanTargets::proteinG).orElse(null), now.map(PlanTargets::proteinG).orElse(null)),
                Direction.Change.of(old.map(PlanTargets::carbsG).orElse(null), now.map(PlanTargets::carbsG).orElse(null)),
                Direction.Change.of(old.map(PlanTargets::fatG).orElse(null), now.map(PlanTargets::fatG).orElse(null)),
                Direction.Change.of(cardioBefore.orElse(null), cardioAfter.orElse(null)),
                after.observingMaintenance() ? Optional.of(p.wholeNumber(ParameterKey.MAINTENANCE_OBSERVATION_DAYS)) : Optional.empty(),
                callPassed, turnsBack);
    }

    /** The targets a plan has at today's bodyweight (PlanTargets, the one computation); none without a target or a weight. */
    private Optional<PlanTargets> planTargets(AccountId account, Week week, CallStore.Plan plan) {
        return bodyweight(account, week).flatMap(kg -> PlanTargets.of(plan, kg, week.sex(), week.body().ageYears(),
                planned.perWeek(account, week.profile()), week.parameters()));
    }

    /** The week's cardio on a phase as the program would show it (training's PhaseCardio). */
    private Optional<Direction.CardioWeek> cardioWeek(AccountId account, Phase phase, ProfileFacts profile, Optional<ActivityLevel> activity,
            LocalDate today, Parameters p) {
        return phaseCardio.on(account, phase, profile.trainingDays(), activity, today, p)
                .map(week -> new Direction.CardioWeek(week.minutes(), week.sessions().size()));
    }

    /**
     * Whether the plan turned since an applied call (K-1340, ADR-140 #5): taken back, the call would put the old direction back
     * over the user's own change of goal.
     */
    private boolean turnedSince(AccountId account, CallStore.Call call) {
        return call.planAfter() != null && calls.plan(account).map(CallStore.Plan::phase).filter(phase -> phase != call.planAfter().phase()).isPresent();
    }

    /** The maintenance estimate at the last weigh-in of the window (K-114); none without one. */
    private Integer estimate(Week week) {
        return startingEstimate(week).map(InitialTarget.Estimate::maintenanceKcal).orElse(null);
    }

    /** The engine's estimate the first plan's target is (K-114), with its range (U5); none without a weigh-in in the window. */
    private Optional<InitialTarget.Estimate> startingEstimate(Week week) {
        return week.weights().isEmpty() ? Optional.empty() : Optional.of(InitialTarget.estimate(week.sex(), week.weights().getLast().kg(),
                week.body(), week.profile().activity().map(activity -> ActivityLevel.valueOf(activity.name())), week.parameters()));
    }

    /**
     * The plan-ready screen's food row (K-989, ADR-072 #6): the first plan as the first call would start it on today's
     * inputs — the same computation, not a second formula (U1) — and nothing stored, as it is not a call. Once the plan has
     * begun, its targets are the plan's (CONFLICT); without a weigh-in the first call would start without one (NOT_FOUND).
     */
    @Transactional(readOnly = true)
    StartingTarget startingTarget(AccountId account) {
        consent.require(account, ConsentKind.HEALTH_DATA);
        if (calls.plan(account).isPresent()) {
            throw new ApiException(ErrorCode.CONFLICT);
        }
        Week week = week(account);
        Starting starting = starting(account, week).orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND));
        PlanTargets targets = startingPlanTargets(account, week, starting).orElseThrow(() -> new ApiException(ErrorCode.CONFLICT));
        return StartingTarget.of(starting.plan(), starting.estimate(), targets, week.parameters());
    }

    /** The first plan as the first call would start it, and the estimate its target comes from (K-989). */
    private record Starting(CallStore.Plan plan, InitialTarget.Estimate estimate) {
    }

    /**
     * The one computation of the starting target (K-989, K-997): GET /v1/targets/starting and the first week's budget read
     * it alike. None without a weigh-in in the evaluation window.
     */
    private Optional<Starting> starting(AccountId account, Week week) {
        return startingEstimate(week).map(estimate -> new Starting(firstPlan(week, ownTargets.startingKcal(account)), estimate));
    }

    /**
     * The maintenance estimate a new direction or the hard stop starts from: at today's trend weight, or the last weight
     * known however old (K-222 review — without it, a hard stop would keep the cut target). None before any weigh-in.
     */
    private Optional<Integer> maintenance(AccountId account, Week week) {
        return bodyweight(account, week).map(kg -> InitialTarget.estimate(week.sex(), kg, week.body(),
                week.profile().activity().map(activity -> ActivityLevel.valueOf(activity.name())), week.parameters()).maintenanceKcal());
    }

    /**
     * A plan begun before any weigh-in has no target: once there is a weight, the estimate starts, watched (K-114) from
     * today — else it would stay without one for good (K-216 review).
     */
    private CallStore.Plan withEstimate(CallStore.Plan plan, Week week) {
        Integer estimate = estimate(week);
        if (plan.targetKcal() != null || estimate == null) {
            return plan;
        }
        LocalDate start = week.today().isAfter(plan.planStart()) ? week.today() : plan.planStart();
        return new CallStore.Plan(plan.phase(), plan.phaseStart(), start, estimate, true, plan.stepsPerDay());
    }

    /**
     * Whether the call changes the plan (applied by K-216): a pause, "continue" or advice changes nothing; nor do the first
     * week's training-day calls, whose day the user picks.
     */
    static CallStore.Application application(Decision decision) {
        return switch (decision.action()) {
            case app.keel.engine.Action.NoDecisionYet _, app.keel.engine.Action.Continue _, app.keel.engine.Action.FixTraining _,
                 app.keel.engine.Action.FixRecovery _, app.keel.engine.Action.FixAdherence _ -> CallStore.Application.NOT_NEEDED;
            // The first week's training days: the user picks the day (ADR-077 #4), with the training days, not through apply.
            case app.keel.engine.Action.AddTrainingDay _, app.keel.engine.Action.MoveMissedSessions _ -> CallStore.Application.NOT_NEEDED;
            default -> CallStore.Application.PENDING;
        };
    }

    /**
     * Applies the current call (K-216): only the one thing it is about moves (U3), and the call keeps when and the plan
     * before and after. A declined call is applied the same way ("Use this call", K-963): its plan is last week's again.
     * Applied twice, nothing more changes; a call that changes nothing, one undone, one not the latest, or one whose kind
     * is not applied here is CONFLICT.
     */
    @Transactional
    PlanTargets apply(AccountId account, UUID id) {
        calls.lockTargets(account);
        consent.require(account, ConsentKind.HEALTH_DATA);
        CallStore.Call call = latest(account, id);
        if (call.application() == CallStore.Application.APPLIED) {
            return targetsAfter(account);
        }
        if (call.application() != CallStore.Application.PENDING && call.application() != CallStore.Application.DECLINED) {
            throw new ApiException(ErrorCode.CONFLICT);
        }
        Week week = week(account);
        CallStore.Plan before = calls.lockedPlan(account).orElseThrow(() -> new ApiException(ErrorCode.CONFLICT));
        // A call made for another direction is past: the user turned the plan since (K-1340, ADR-140 #5).
        if (call.snapshot().phase() != before.phase()) {
            throw new ApiException(ErrorCode.CONFLICT);
        }
        // The call judged a target; if the plan holds another one now (a call applied while this one was being made), its
        // step would land on top of that one (K-216 review).
        Integer judged = call.snapshot().energy() == null ? null : call.snapshot().energy().targetKcal();
        if (!Objects.equals(judged, before.targetKcal())) {
            throw new ApiException(ErrorCode.CONFLICT);
        }
        Action action = DecisionJson.action(call.decision());
        Optional<Integer> maintenance = maintenance(account, week);
        // A hold of the load keeps the move whose target it changes, read from the program before the hold is in force and kept
        // with the call as the plan before and after it are (K-1009, ADR-077 Ek 7). Applied again ("Use this call") it is read again.
        HeldMove held = action instanceof Action.StopLoadIncrease ? moves.heldMove(account).orElse(null) : null;
        CallStore.Plan after = (onTheProgram(account, id, action, week.today(), LocalDate.parse((String) call.decision().get("nextReview")))
                ? Optional.of(before)
                : PlanChange.after(before, action, week.today(), week.parameters(), maintenance, miniCutTarget(action, week, before, maintenance)))
                .orElseThrow(() -> new ApiException(ErrorCode.CONFLICT));
        // A manual edit restarts the wait even when it leaves the same number in force.
        if (!Objects.equals(before.targetKcal(), after.targetKcal()) && ownTargets.caloriesChangedAfter(account, call.decidedAt())) {
            throw new ApiException(ErrorCode.CONFLICT);
        }
        // Only the request that moved the call from PENDING (or DECLINED) changes the plan; another one at the same moment reads it.
        Instant appliedAt = clock.instant();
        if (calls.markApplied(account, id, appliedAt, before, after, held)) {
            calls.replace(account, after);
            if (action instanceof Action.ChangeMovement) {
                var own = ownTargets.values(account);
                int raised = PlanChange.steps(after, week.parameters());
                if (own.stepsPerDay() != null && own.stepsPerDay() < raised) {
                    ownTargets.save(account, new OwnTargets.Values(own.proteinG(), null));
                    ownTargets.record(account, appliedAt, OwnTargets.Field.STEPS, own.stepsPerDay(), raised, false);
                }
            }
        }
        return targetsAfter(account);
    }

    /**
     * The mini cut's target (K-227): from maintenance — or the plan's own target without an estimate — under today's data
     * and the engine's floors. Empty for any other call, and with neither.
     */
    private Optional<Integer> miniCutTarget(Action action, Week week, CallStore.Plan before, Optional<Integer> maintenance) {
        if (!(action instanceof Action.MiniCut)) {
            return Optional.empty();
        }
        Snapshot today = snapshot(week, before, CheckIn.NONE, false, false, Optional.empty());
        return maintenance.or(() -> Optional.ofNullable(before.targetKcal())).map(kcal -> MiniCutGate.target(today, kcal, week.parameters()));
    }

    /**
     * Puts the plan back as it was before the call (kept in the audit trail). Undone twice, nothing more changes. The hard
     * stop and any call resting on the safety net are CONFLICT: not taken back (ADR-020 L-1, U13).
     */
    @Transactional
    PlanTargets undo(AccountId account, UUID id) {
        calls.lockTargets(account);
        consent.require(account, ConsentKind.HEALTH_DATA);
        CallStore.Call call = latest(account, id);
        if (call.application() == CallStore.Application.UNDONE) {
            return targetsAfter(account);
        }
        if (call.application() != CallStore.Application.APPLIED || !undoable(call) || turnedSince(account, call) || caloriesChangedSince(account, call)) {
            throw new ApiException(ErrorCode.CONFLICT);
        }
        if (calls.markUndone(account, id, clock.instant())) {
            calls.replace(account, call.planBefore());
            training.undo(account, id);
            restoreOwnSteps(account, call);
        }
        return targetsAfter(account);
    }

    /**
     * Taking back a "more movement" call that cleared the user's lower step number (ADR-110 Ek 1 #4) puts that number back, as the
     * plan before goes back: the user is where they were before the call.
     */
    private void restoreOwnSteps(AccountId account, CallStore.Call call) {
        if (call.appliedAt() == null || !(DecisionJson.action(call.decision()) instanceof Action.ChangeMovement)) {
            return;
        }
        ownTargets.clearedAt(account, OwnTargets.Field.STEPS, call.appliedAt()).ifPresent(cleared -> {
            OwnTargets.Values own = ownTargets.values(account);
            ownTargets.save(account, new OwnTargets.Values(own.proteinG(), cleared.beforeValue()));
            ownTargets.record(account, clock.instant(), OwnTargets.Field.STEPS, cleared.afterValue(), cleared.beforeValue(), true);
        });
    }

    /**
     * Whether an applied call can be taken back: the hard stop never (ADR-020 L-1), nor any call resting on the safety net
     * (U13). A safety call is applied by default (K-1000) and is not declined; an undo would be a decline by another name.
     */
    static boolean undoable(CallStore.Call call) {
        return PlanChange.undoable(DecisionJson.action(call.decision())) && !SafetyCalls.restsOnTheSafetyNet(call.decision());
    }

    /**
     * "Keep last week's plan" (K-963, ADR-077 #3): the call stays on record, unchanged (U2), and is not applied — a pending
     * one changes nothing; one applied (the default) is taken back exactly as an undo would: the plan before it and the
     * program change it made. The next week's call reads the plan as it is, so the declined one as not applied. Declined
     * twice, nothing more changes. A call resting on the safety net is never declined (U13), nor one that changes nothing,
     * one undone, or one not the latest: CONFLICT.
     */
    @Transactional
    PlanTargets decline(AccountId account, UUID id) {
        calls.lockTargets(account);
        consent.require(account, ConsentKind.HEALTH_DATA);
        CallStore.Call call = latest(account, id);
        // Kept over once applied, the plan before goes back: never over a calorie number the user set since (ADR-110 Ek 1 #5).
        // A pending call writes nothing back, so it can be kept over whatever the user set.
        if (SafetyCalls.restsOnTheSafetyNet(call.decision())
                || (call.application() == CallStore.Application.APPLIED && caloriesChangedSince(account, call))) {
            throw new ApiException(ErrorCode.CONFLICT);
        }
        switch (call.application()) {
            case DECLINED -> {
                return targetsAfter(account);
            }
            case PENDING -> calls.markDeclined(account, id, clock.instant());
            case APPLIED -> {
                // The hard stop is the only call not taken back (ADR-020 L-1), and it rests on the safety net: kept as a guard.
                if (!PlanChange.undoable(DecisionJson.action(call.decision())) || turnedSince(account, call)) {
                    throw new ApiException(ErrorCode.CONFLICT);
                }
                if (calls.markDeclined(account, id, clock.instant())) {
                    calls.replace(account, call.planBefore());
                    training.undo(account, id);
                    restoreOwnSteps(account, call);
                }
            }
            case NOT_NEEDED, UNDONE -> throw new ApiException(ErrorCode.CONFLICT);
        }
        return targetsAfter(account);
    }

    /**
     * Whether "Keep last week's plan" may be offered on this call now (K-963, contract Decision.declinable): the latest
     * call, PENDING or APPLIED, not resting on the safety net (U13). The phone reads this; it never learns the safety
     * net's rules (K2).
     */
    static boolean declinable(CallStore.Call call, boolean latest) {
        boolean open = call.application() == CallStore.Application.PENDING || call.application() == CallStore.Application.APPLIED;
        return latest && open && !SafetyCalls.restsOnTheSafetyNet(call.decision());
    }

    boolean declinable(AccountId account, CallStore.Call call, boolean latest) {
        return declinable(call, latest) && !(call.application() == CallStore.Application.APPLIED && caloriesChangedSince(account, call));
    }

    private boolean caloriesChangedSince(AccountId account, CallStore.Call call) {
        return ownTargets.caloriesChangedAfter(account, call.appliedAt() == null ? call.decidedAt() : call.appliedAt());
    }

    /**
     * The sent reasons with their facts (K-1000): the numbers each rule read, from the call's own kept data. A reason with
     * none goes as it was.
     */
    @SuppressWarnings("unchecked")
    List<Map<String, Object>> withFacts(CallStore.Call call, List<Map<String, Object>> reasons) {
        if (call.snapshot() == null || reasons == null) {
            return reasons;
        }
        DecisionBasis basis = DecisionBasis.of(call.snapshot(), parameters.forSex(call.snapshot().sex()));
        return reasons.stream().map(reason -> {
            Map<String, Object> facts = ReasonFacts.of((String) reason.get("rule"), basis, call.snapshot().firstWeek(), call.decision());
            if (facts.isEmpty()) {
                return reason;
            }
            Map<String, Object> sent = new java.util.LinkedHashMap<>(reason);
            sent.put("facts", facts);
            return sent;
        }).toList();
    }

    /** The numbers the call read, from its kept data (K-1278, contract Decision.evidence); none for a call kept before them. */
    Optional<Map<String, Object>> evidence(CallStore.Call call) {
        return call.snapshot() == null ? Optional.empty() : CallEvidence.of(call.snapshot(), parameters.forSex(call.snapshot().sex()));
    }

    /**
     * What the call changed in the plan, old to new (K-1000), the step target read as the plan holds it (the starting one before
     * any is set), and for a hold of the load the move whose target it changed (K-1009), as kept when the call was applied.
     */
    List<Map<String, Object>> changes(AccountId account, CallStore.Call call) {
        if (call.snapshot() == null) {
            return List.of();
        }
        CallChanges.StepOverrides steps = call.appliedAt() != null && DecisionJson.action(call.decision()) instanceof Action.ChangeMovement
                ? ownTargets.stepOverrides(account, call) : null;
        return CallChanges.of(call, parameters.forSex(call.snapshot().sex()), steps);
    }

    /** The first week's watch days, on the call that closes it (K-1000, ADR-077 #4): the user's sex's, as the call read it. */
    Optional<Integer> observationDays(CallStore.Call call) {
        return CallChanges.observationDays(call.snapshot(), parameters);
    }

    /** The id of the account's latest call, the only one that can be applied, undone or declined; the caller has checked consent. */
    Optional<UUID> latestId(AccountId account) {
        return calls.newestFirst(account, Optional.empty(), 1).stream().findFirst().map(CallStore.Call::id);
    }

    /**
     * The deload ladder's calls go to the program (K-217): hold the load from today; a lighter week or a week off from
     * today until the day before the call's next review, when the next call decides again. CONFLICT without a program.
     * False for any other call: it is the plan's.
     */
    private boolean onTheProgram(AccountId account, UUID id, Action action, LocalDate today, LocalDate nextReview) {
        boolean applied = switch (action) {
            case Action.StopLoadIncrease _ -> training.holdLoad(account, id, today);
            case Action.Deload(BigDecimal setsFactor) -> training.lighterWeek(account, id, setsFactor, today, lastDayBefore(today, nextReview));
            case Action.FullRestWeek _ -> training.restWeek(account, id, today, lastDayBefore(today, nextReview));
            default -> {
                yield false;
            }
        };
        boolean programs = action instanceof Action.StopLoadIncrease || action instanceof Action.Deload || action instanceof Action.FullRestWeek;
        if (programs && !applied) {
            throw new ApiException(ErrorCode.CONFLICT);
        }
        return programs;
    }

    private static LocalDate lastDayBefore(LocalDate today, LocalDate nextReview) {
        LocalDate last = nextReview.minusDays(1);
        return last.isBefore(today) ? today : last;
    }

    /** The moves' efforts and the days they were read over (trend_window_days). */
    record Efforts(List<TrainingStatusReader.MoveEffort> moves, int windowDays) {
    }

    /** Each program move's effort and workouts gone lighter over the trend window, read as the recovery reads the log (K-1265). */
    @Transactional(readOnly = true)
    Efforts efforts(AccountId account) {
        consent.require(account, ConsentKind.HEALTH_DATA);
        Week week = week(account);
        return new Efforts(statuses.efforts(account, week.today(), week.profile().timeZone(), bodyweight(account, week),
                states.declaredDaysUpTo(account, week.today()), week.parameters()), week.parameters().wholeNumber(ParameterKey.TREND_WINDOW_DAYS));
    }

    /**
     * This week's consistency and the record since the first call (K-420): health data (weigh-ins, protein), so with the
     * consent; NOT_FOUND before the first call, when nothing is planned yet.
     */
    @Transactional(readOnly = true)
    ConsistencyNow consistency(AccountId account) {
        consent.require(account, ConsentKind.HEALTH_DATA);
        CallStore.Plan plan = calls.plan(account).orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND));
        Week week = week(account);
        LocalDate firstCall = calls.firstMadeOn(account).orElse(plan.phaseStart());
        WeekLogs.Now now = logs.consistency(account, week.profile(), week.today(), plan, firstCall, bodyweight(account, week), week.body().ageYears(),
                week.parameters());
        // The period's weight change (K-988, ADR-078 Ek 1): from the trend window ending on the record's first day to today's.
        int window = week.parameters().wholeNumber(ParameterKey.TREND_DISPLAY_DAYS);
        // The two windows only, not the whole period (#522): the one ending on the record's first day and today's.
        List<WeighIn> windows = new ArrayList<>(measurements.dailyWeights(account, firstCall.minusDays(window - 1L), firstCall));
        measurements.dailyWeights(account, week.today().minusDays(window - 1L), week.today()).stream()
                .filter(weighIn -> weighIn.date().isAfter(firstCall)).forEach(windows::add);
        WeightSeries weights = new WeightSeries(windows);
        return new ConsistencyNow(now, firstCall, WeightChange.of(weights, firstCall, week.today(), week.parameters()),
                signals(account, week, plan, now));
    }

    /**
     * Where the next call stands (K-1453, ADR-252): the engine, as the check-in would run it with no answer yet, on the data there is now,
     * as of the next check-in day. Only whether it waits and on what (Readiness); its call is never said. Empty before the first call
     * (the first weeks say theirs) and without the health data consent.
     */
    @Transactional(readOnly = true)
    Optional<Readiness> readiness(AccountId account) {
        if (!consent.granted(account, ConsentKind.HEALTH_DATA) || calls.firstMadeOn(account).isEmpty()) {
            return Optional.empty();
        }
        Optional<CallStore.Plan> plan = calls.plan(account);
        if (plan.isEmpty()) {
            return Optional.empty();
        }
        Week now = week(account);
        LocalDate on = nextCallOn(account, now.profile(), now.today()).filter(day -> !day.isBefore(now.today())).orElse(now.today());
        // As the check-in of that day reads them: its seven days' declared state, its training windows (the logs end today either way).
        Week then = now.on(on, states.latest(account, on.minusDays(DAYS_PER_WEEK - 1L), on));
        CallStore.Plan inForce = withEstimate(plan.get(), then);
        if (inForce.planStart().isAfter(on)) {
            return Optional.empty(); // a plan that starts later on the user's calendar now (a time zone moved west): nothing to say yet
        }
        CheckIn dataSays = recapTraining(account, then,
                TrainingTrend.withLog(dataSays(then, counted(account, then, inForce).count()), trainingLog(account, then)));
        Decision call = DecisionPipeline.decide(snapshot(then, inForce, dataSays, false, false, training(account, then)), then.parameters());
        return Optional.of(Readiness.of(call, on));
    }

    /**
     * Progress in four signals (K-1454, ADR-253): the weight trend over the decision window against the phase, what the set log reads of
     * strength, last whole week's sessions and its protein and step days. Each from a rule with its source; no score.
     */
    private ProgressSignals signals(AccountId account, Week week, CallStore.Plan plan, WeekLogs.Now now) {
        Parameters p = week.parameters();
        int windowDays = p.wholeNumber(ParameterKey.DECISION_WINDOW_DAYS);
        int trend = p.wholeNumber(ParameterKey.TREND_DISPLAY_DAYS);
        // The window's first week against its last, on the weigh-ins the call reads (the history a first call started on included, ADR-053 Ek 1).
        LocalDate firstWeekEnd = week.today().minusDays(windowDays - trend);
        WeightSeries weights = new WeightSeries(week.weights());
        Optional<WeightChange.Change> change = WeightChange.of(weights, firstWeekEnd, week.today(), p);
        // Down faster than the weekly loss cap (G2 K-17, H3 Ç1: min(cap kg, cap % of the trend weight)) is not on track, whatever its direction.
        boolean tooFast = change.filter(c -> c.direction() == WeightChange.Direction.DOWN).flatMap(c -> WeightTrend.at(weights, week.today(), trend)
                .map(kg -> c.kg().abs().divide(BigDecimal.valueOf((windowDays - trend) / (double) DAYS_PER_WEEK), java.math.MathContext.DECIMAL64)
                        .compareTo(BigDecimal.valueOf(p.number(ParameterKey.WEEKLY_LOSS_CAP_KG))
                                .min(kg.multiply(BigDecimal.valueOf(p.number(ParameterKey.WEEKLY_LOSS_CAP_PCT_BODYWEIGHT))))) > 0))
                .orElse(false);
        // Last whole calendar week, read on its own (the record starts at the first call; a week before it still has its logs).
        LocalDate lastMonday = week.today().with(java.time.temporal.TemporalAdjusters.previousOrSame(Consistency.WEEK_STARTS_ON)).minusWeeks(1);
        List<WeekTally> over = logs.consistency(account, week.profile(), week.today(), plan, lastMonday, bodyweight(account, week), week.body().ageYears(), p)
                .weeksOver();
        Optional<WeekTally> lastWeek = over.isEmpty() ? Optional.empty() : Optional.of(over.getLast());
        return ProgressSignals.of(plan.phase(), change, tooFast, trainingLog(account, week).training(), lastWeek,
                BigDecimal.valueOf(p.number(ParameterKey.ON_TRACK_MIN_RATIO)));
    }

    /** This week's consistency and the record (K-420), the period's weight change since the record began (K-988), the four signals (K-1454). */
    record ConsistencyNow(WeekLogs.Now now, LocalDate since, Optional<WeightChange.Change> weightChange, ProgressSignals signals) {
    }

    /**
     * The first call's day the app names (K-990, contract FirstWeeks.firstCallOn) until the first call is made: the check-in
     * day that closes the first week, or today once it has come.
     */
    @Transactional(readOnly = true)
    Optional<LocalDate> firstCallOn(AccountId account) {
        consent.require(account, ConsentKind.HEALTH_DATA);
        ProfileFacts profile = profiles.of(account).orElseThrow(() -> new ApiException(ErrorCode.CONFLICT));
        if (calls.firstMadeOn(account).isPresent()) {
            return Optional.empty();
        }
        LocalDate today = LocalDate.now(clock.withZone(profile.timeZone()));
        return Optional.of(FirstWeekFacts.firstCallOn(firstDay(account, profile.timeZone()), profile.checkInDay(), today));
    }

    /**
     * This check-in week's weigh-ins against what the next call needs (ADR-089, contract FirstWeeks.weighInWeek), every week
     * (K-1278, ADR-098 #5: the count goes on after a call has read the scale; it starts again only when the next call's block does). The block is the engine's: the seven days ending on the day of
     * the next call ({@link #nextCallOn}, the day the Hero names); the days are the ones the call reads — a day's first weigh-in,
     * none imported (ADR-053) — and the plan's start is the one the call judges by, or the first call's day while there is no
     * plan, as the plan the first call starts. It never changes a call (U1).
     */
    @Transactional(readOnly = true)
    Optional<WeighInWeek> weighInWeek(AccountId account) {
        consent.require(account, ConsentKind.HEALTH_DATA);
        ProfileFacts profile = profiles.of(account).orElseThrow(() -> new ApiException(ErrorCode.CONFLICT));
        LocalDate today = LocalDate.now(clock.withZone(profile.timeZone()));
        Parameters p = parameters.forSex(Sex.valueOf(profile.sex().name()));
        LocalDate checkIn = nextCallOn(account, profile, today).orElseThrow();
        // The weigh-ins the call reads: the evaluation window, as the check-in's Snapshot has them (week()).
        List<WeighIn> weights = measurements.dailyWeights(account, today.minusDays(p.wholeNumber(ParameterKey.EVALUATION_WINDOW_DAYS) - 1L), today);
        Optional<CallStore.Plan> plan = calls.plan(account);
        LocalDate planStart = plan.map(CallStore.Plan::planStart).orElse(checkIn);
        return Optional.of(WeighInWeek.of(today, checkIn, planStart, plan.map(CallStore.Plan::phase).orElse(Phase.BULK),
                plan.map(CallStore.Plan::observingMaintenance).orElse(false), new WeightSeries(weights), p));
    }

    /**
     * The day of the next call on the user's calendar (K-1020, ADR-077 Ek 8 and 9), the one the Hero names: none without the
     * HEALTH_DATA consent (there is no call to name); the first call's day until it is made; else the day the latest call's
     * check-in week opens the next ({@link CheckInWeek#nextCallOn}, the same as {@code Decision.nextCallOn}), or today once
     * it has. Not a refusal without the consent: the caller still answers what needs none.
     */
    @Transactional(readOnly = true)
    Optional<LocalDate> nextCallOn(AccountId account, ProfileFacts profile, LocalDate today) {
        if (!consent.granted(account, ConsentKind.HEALTH_DATA)) {
            return Optional.empty();
        }
        Optional<LocalDate> first = calls.firstMadeOn(account).isPresent() ? Optional.empty()
                : Optional.of(FirstWeekFacts.firstCallOn(firstDay(account, profile.timeZone()), profile.checkInDay(), today));
        Optional<LocalDate> latestNext = calls.newestFirst(account, Optional.empty(), 1).stream().findFirst()
                .map(call -> CheckInWeek.nextCallOn(call.weekOf(), profile.checkInDay()));
        return Optional.of(ReturnGap.nextCallOn(first, latestNext, today));
    }

    /**
     * The day the call after each of the user's calls opens (K-1024, contract Decision.nextCallOn): the check-in day a week
     * on from the call's own check-in week, with the check-in day the user has now. A call made late in its week does not move it.
     */
    Function<CallStore.Call, LocalDate> nextCallDay(AccountId account) {
        Optional<DayOfWeek> checkInDay = profiles.of(account).map(ProfileFacts::checkInDay);
        // Without a profile (a call outlives none): the call's own weekday, so a week on.
        return call -> CheckInWeek.nextCallOn(call.weekOf(), checkInDay.orElse(call.weekOf().getDayOfWeek()));
    }

    /** The first eight weeks (K-513, ADR-040): this week of the flow; empty before the first day and once it is over. */
    @Transactional(readOnly = true)
    Optional<FirstWeeks.Week> firstWeeks(AccountId account) {
        consent.require(account, ConsentKind.HEALTH_DATA);
        ProfileFacts profile = profiles.of(account).orElseThrow(() -> new ApiException(ErrorCode.CONFLICT));
        LocalDate today = LocalDate.now(clock.withZone(profile.timeZone()));
        // The whole week (weights, waist) only when the risk reads consistency's weeks: not for a week that says nothing.
        return firstWeeks(account, profile, today, parameters.forSex(Sex.valueOf(profile.sex().name())), () -> week(account));
    }

    /**
     * The flow's week on the user's calendar. Nothing is read once the flow is over, and nothing of the week just over
     * before the risk reads it (ADR-040 #5). Then: the user's week just over and the one before it, from the logs; the
     * ladder's week off pauses it as a declared state does (K-435: a week of rest is quiet); consistency's weeks from the
     * record, none before a plan.
     */
    private Optional<FirstWeeks.Week> firstWeeks(AccountId account, ProfileFacts profile, LocalDate today, Parameters p, Supplier<Week> week) {
        ZoneId zone = profile.timeZone();
        LocalDate began = firstDay(account, zone);
        boolean trainingPlanned = planned.perWeek(account, profile) > 0;
        if (!FirstWeeks.readsRisk(began, today, p)) {
            return FirstWeeks.of(new FirstWeeks.Facts(today, began, trainingPlanned, new FirstWeeks.UserWeek(0, 0, false), 0, List.of()), p);
        }
        LocalDate lastWeek = FirstWeeks.weekStart(began, today).minusWeeks(1);
        FirstWeeks.UserWeek last = logs.userWeek(account, zone, lastWeek);
        boolean rested = !statuses.breaks(account, lastWeek, lastWeek.plusDays(DAYS_PER_WEEK - 1L)).rest().isEmpty();
        List<WeekTally> calendar = calls.plan(account).map(plan -> {
            Week read = week.get();
            return logs.consistency(account, profile, today, plan, calls.firstMadeOn(account).orElse(plan.phaseStart()), bodyweight(account, read),
                    read.body().ageYears(), p).weeksOver();
        }).orElse(List.of());
        // The week just over is judged by what it asked (K-535): a program made since asks nothing of it.
        boolean askedLastWeek = trainingPlanned && planned.askedSince(account, profile, lastWeek);
        return FirstWeeks.of(new FirstWeeks.Facts(today, began, trainingPlanned, askedLastWeek,
                new FirstWeeks.UserWeek(last.sessions(), last.loggedDays(), last.paused() || rested),
                logs.loggedDays(account, lastWeek.minusWeeks(1)), calendar), p);
    }

    /** The targets the user follows today; NOT_FOUND before the first estimate. */
    @Transactional(readOnly = true)
    PlanTargets targets(AccountId account) {
        consent.require(account, ConsentKind.HEALTH_DATA);
        return targetsOf(account);
    }

    record TargetInputs(LocalDate today, Sex sex, Parameters parameters, Profile body, Optional<BigDecimal> weight) {
        int proteinG() {
            return MacroTargets.proteinG(requiredWeight(), sex, body.ageYears(), parameters);
        }

        int bmrKcal() {
            return InitialTarget.restingKcal(sex, requiredWeight(), body, parameters);
        }

        private BigDecimal requiredWeight() {
            return weight.orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND));
        }
    }

    TargetInputs targetInputs(AccountId account) {
        Week week = week(account, ErrorCode.NOT_FOUND);
        return new TargetInputs(week.today(), week.sex(), week.parameters(), week.body(), bodyweight(account, week));
    }

    /** The day's targets for the food budget (DailyTargets); the caller has checked consent. Empty before the first estimate. */
    @Transactional(readOnly = true)
    Optional<PlanTargets> targetsNow(AccountId account) {
        Optional<CallStore.Plan> plan = calls.plan(account).filter(p -> p.targetKcal() != null);
        if (plan.isEmpty()) {
            return Optional.empty();
        }
        Week week = week(account);
        // Today's trend weight, or the last weight known however old: a user who stopped weighing in can still read the
        // targets and take a call back (K-216 review). A target exists only after a weigh-in, so there is always one.
        BigDecimal bodyweight = bodyweight(account, week).orElseThrow(() -> new ApiException(ErrorCode.CONFLICT));
        return Optional.of(PlanTargets.of(plan.get(), bodyweight, week.sex(), week.body().ageYears(), planned.perWeek(account, week.profile()),
                week.parameters(), ownTargets.values(account))
                .orElseThrow(() -> new ApiException(ErrorCode.CONFLICT)));
    }

    /**
     * The food budget's targets (K-209's DailyTargets, K-997), in one read so a first call written meanwhile is seen whole:
     * the targets in force; before the first call (no plan made), the ones the first plan would start with — the starting
     * target (as GET /v1/targets/starting) and its protein, on today's inputs. None without them: no weigh-in, or a profile
     * the engine cannot read (none, or born this year: the budget's documented NOT_FOUND, not a conflict).
     */
    @Transactional(readOnly = true)
    Optional<PlanTargets> targetsOrStarting(AccountId account) {
        return PlanDailyTargets.choose(targetsNow(account), calls.plan(account).isPresent(), () -> startingTargets(account));
    }

    private Optional<PlanTargets> startingTargets(AccountId account) {
        Week week;
        try {
            week = week(account);
        } catch (ApiException unreadable) {
            return Optional.empty();
        }
        return starting(account, week).flatMap(first -> startingPlanTargets(account, week, first));
    }

    /**
     * The targets the first plan has at today's bodyweight (K-1017): the budget's and GET /v1/targets/starting's one
     * computation — the protein and the steps the first call plans are these, not a second formula (U1).
     */
    private Optional<PlanTargets> startingPlanTargets(AccountId account, Week week, Starting first) {
        return bodyweight(account, week).flatMap(kg -> PlanTargets.of(first.plan(), kg, week.sex(), week.body().ageYears(),
                planned.perWeek(account, week.profile()), week.parameters(), ownTargets.values(account)));
    }

    /**
     * The targets after an apply or undo: without a calorie target yet (a training call on a plan that has none, K-217
     * review), what is known — the steps and the training days — rather than NOT_FOUND for a call that was applied.
     */
    private PlanTargets targetsAfter(AccountId account) {
        return targetsNow(account).orElseGet(() -> {
            Week week = week(account);
            return PlanTargets.withoutCalories(calls.plan(account).orElseThrow(() -> new ApiException(ErrorCode.CONFLICT)), planned.perWeek(account, week.profile()),
                    week.parameters(), ownTargets.values(account));
        });
    }

    private PlanTargets targetsOf(AccountId account) {
        return targetsNow(account).orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND));
    }

    /** The call, if it is the latest: an older one is history (CONFLICT), a missing one NOT_FOUND. */
    private CallStore.Call latest(AccountId account, UUID id) {
        CallStore.Call call = calls.lockedById(account, id).orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND));
        // Never applied, undone or declined while held back, whatever the client says (ADR-091 Ek 1).
        requireUnlocked(account, call);
        boolean latest = calls.newestFirst(account, Optional.empty(), 1).stream().findFirst().map(newest -> newest.id().equals(id)).orElse(false);
        if (!latest) {
            throw new ApiException(ErrorCode.CONFLICT);
        }
        return call;
    }

    /**
     * The calls held back for want of the subscription, as this account reads them now (ADR-091 Ek 1): none once it has one.
     * Cheap for the many accounts with no held call: one indexed query, no entitlement read.
     */
    Set<UUID> lockedIds(AccountId account) {
        Set<UUID> held = calls.heldBack(account);
        return held.isEmpty() || entitlements.active(account, clock.instant()) ? Set.of() : held;
    }

    boolean locked(AccountId account, CallStore.Call call) {
        return lockedIds(account).contains(call.id());
    }

    private void requireUnlocked(AccountId account, CallStore.Call call) {
        if (locked(account, call)) {
            throw new ApiException(ErrorCode.ENTITLEMENT_REQUIRED);
        }
    }

    /**
     * Subscribing opens what was held (ADR-091 Ek 1), at the next read of the calls: every hold is lifted, so older calls read
     * as history; the latest call, if it is this week's, gets what any call made with the subscription gets: applied by default
     * when it moves the plan. An older call is never applied after the fact. A no-op for an account with no held call or none paid.
     */
    @Transactional
    void releaseHeld(AccountId account) {
        Set<UUID> held = calls.heldBack(account);
        if (held.isEmpty() || !entitlements.active(account, clock.instant())) {
            return;
        }
        calls.lockTargets(account);
        consent.require(account, ConsentKind.HEALTH_DATA);
        Optional<CallStore.Call> newest = calls.newestFirst(account, Optional.empty(), 1).stream().findFirst().filter(call -> held.contains(call.id()));
        calls.releaseHeldBack(account);
        if (newest.isPresent() && newest.get().weekOf().equals(week(account).weekOf())) {
            appliedByDefault(account, newest.get());
        }
    }

    Optional<CallStore.Call> current(AccountId account) {
        consent.require(account, ConsentKind.HEALTH_DATA);
        return calls.newestFirst(account, Optional.empty(), 1).stream().findFirst();
    }

    Optional<CallStore.Call> find(AccountId account, UUID id) {
        consent.require(account, ConsentKind.HEALTH_DATA);
        return calls.byId(account, id);
    }

    /** The trend weight a kept call read (K-611); none when it read no window. */
    /**
     * What came after each call of a ledger page, for the ledger (K-1452, ADR-251): to the next call or today. {@code shown} is newest
     * first; the call just newer than the page's first is {@code cursor} (the page's `before`). The weigh-ins (with the imported ones, as
     * the trend the user sees) and the steps are read once for the page's whole span. A locked next call bounds the span but its reading of
     * training is not shown (ADR-091: what a locked call read stays behind the lock). Nothing is judged.
     */
    @Transactional(readOnly = true)
    Map<UUID, CallOutcome> outcomes(AccountId account, List<CallStore.Call> shown, Optional<CallStore.Call> cursor, Set<UUID> locked) {
        if (shown.isEmpty()) {
            return Map.of();
        }
        Parameters p = parameters.forSex(shown.getFirst().snapshot().sex());
        int trendDays = p.wholeNumber(ParameterKey.TREND_DISPLAY_DAYS);
        LocalDate today = LocalDate.now(clock.withZone(profiles.of(account).map(ProfileFacts::timeZone).orElse(java.time.ZoneOffset.UTC)));
        LocalDate from = shown.getLast().madeOn().minusDays(Math.max(trendDays, DAYS_PER_WEEK));
        LocalDate to = cursor.map(CallStore.Call::madeOn).orElse(today);
        List<WeighIn> weights = measurements.dailyWeightsWithImported(account, from, to);
        Map<LocalDate, Integer> steps = measurements.stepsByDay(account, from, to);
        Map<UUID, CallOutcome> outcomes = new java.util.HashMap<>();
        for (int at = 0; at < shown.size(); at++) {
            CallStore.Call call = shown.get(at);
            Optional<CallStore.Call> newer = at > 0 ? Optional.of(shown.get(at - 1)) : cursor;
            Optional<CheckIn.Training> training = newer.filter(next -> !locked.contains(next.id())).map(next -> next.snapshot().checkIn().training());
            outcomes.put(call.id(), CallOutcome.of(call.madeOn(), newer.map(CallStore.Call::madeOn), today, weights, steps, training, trendDays,
                    p.wholeNumber(ParameterKey.MIN_LOGGED_DAYS_PER_WEEK)));
        }
        return outcomes;
    }

    Optional<BigDecimal> trendRead(CallStore.Call call) {
        return DecisionBasis.trendRead(call.snapshot(), parameters.forSex(call.snapshot().sex()));
    }

    /**
     * "What would change the call" (K-610): example weeks from today, run through the pipeline — for the latest call only,
     * and from the plan in force now (an applied call has changed it: the call's own snapshot would be stale). The data says
     * what it says today; recovery and appetite are the latest call's answers (the examples set training and the plan).
     * None for a safety call (ADR-028 #24) or an older one.
     */
    Optional<Map<String, Object>> whatIf(AccountId account, UUID id) {
        Optional<CallStore.Call> latest = current(account).filter(call -> call.id().equals(id))
                .filter(call -> !Boolean.TRUE.equals(call.decision().get("safety")));
        latest.ifPresent(call -> requireUnlocked(account, call));
        Optional<CallStore.Plan> plan = calls.plan(account);
        if (latest.isEmpty() || plan.isEmpty()) {
            return Optional.empty();
        }
        Week week = week(account);
        CallStore.Plan inForce = withEstimate(plan.get(), week);
        CheckIn dataSays = dataSays(week, counted(account, week, inForce).count());
        StoredSnapshot.Answered answered = latest.get().snapshot().checkIn();
        CheckIn now = new CheckIn(CheckIn.Training.UNKNOWN, answered.recovery(), dataSays.waist(), dataSays.adherence(),
                answered.appetite());
        Snapshot today = snapshot(week, inForce, now, false, false, training(account, week));
        List<Map<String, Object>> scenarios = WhatIf.scenarios(today, week.parameters()).stream()
                .map(scenario -> Map.<String, Object>of("when", Map.of("trend", scenario.when().trend().name(),
                        "adherence", scenario.when().adherence().name(), "training", scenario.when().training().name()),
                        "decision", SourceView.sent(DecisionJson.of(scenario.decision()))))
                .toList();
        return Optional.of(Map.of("example", true, "scenarios", scenarios));
    }

    /**
     * The shape projection (K-613, ADR-052): the engine's numbers on today's trend weight and the plan in force — health data,
     * behind the consent. Before a plan with a calorie target there is nothing to project yet. Not shown: the reason by name.
     */
    Map<String, Object> projection(AccountId account) {
        consent.require(account, ConsentKind.HEALTH_DATA);
        Optional<CallStore.Plan> plan = calls.plan(account);
        if (plan.isEmpty()) {
            return notShown(ShapeProjection.Closed.TOO_EARLY);
        }
        Week week = week(account);
        CallStore.Plan inForce = withEstimate(plan.get(), week);
        if (inForce.targetKcal() == null) {
            return notShown(ShapeProjection.Closed.TOO_EARLY);
        }
        // Held: a hard stop applied (SafetyHolds), or the latest call a safety call not yet applied — the plan still holds the
        // cut, but the call says stop (K-613 review, U13).
        boolean held = week.safetyHold() || current(account).filter(call -> Boolean.TRUE.equals(call.decision().get("safety"))).isPresent();
        ShapeProjection.Facts facts = new ShapeProjection.Facts(week.today(), week.sex(), week.body(),
                week.profile().activity().map(activity -> ActivityLevel.valueOf(activity.name())), inForce.phase(), new WeightSeries(week.weights()),
                inForce.targetKcal(), held);
        return switch (ShapeProjection.of(facts, week.parameters())) {
            case ShapeProjection.NotShown(ShapeProjection.Closed why) -> notShown(why);
            case ShapeProjection.Shown shown -> Map.of("shown", true, "todayKg", shown.todayKg(), "direction", shown.direction().name(),
                    "on", shown.on().toString(), "scenarios", shown.scenarios().stream()
                            .map(scenario -> Map.<String, Object>of("adherence", scenario.adherence(), "lowKg", scenario.lowKg(), "kg", scenario.kg(),
                                    "highKg", scenario.highKg()))
                            .toList());
        };
    }

    private static Map<String, Object> notShown(ShapeProjection.Closed why) {
        return Map.of("shown", false, "reason", why.name());
    }

    /** What the call read, from its own stored snapshot (K-519): read with the parameters for the sex it was made for. */
    Optional<DecisionBasis> basis(AccountId account, UUID id) {
        return find(account, id).map(call -> {
            requireUnlocked(account, call);
            return DecisionBasis.of(call.snapshot(), parameters.forSex(call.snapshot().sex()));
        });
    }

    List<CallStore.Call> page(AccountId account, Optional<UUID> before, int limit) {
        consent.require(account, ConsentKind.HEALTH_DATA);
        Optional<CallStore.Call> cursor = before.map(id -> calls.byId(account, id).orElseThrow(() -> new ApiException(ErrorCode.VALIDATION_FAILED)));
        return calls.newestFirst(account, cursor, limit);
    }
}
