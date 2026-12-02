package app.keel.decision;

import app.keel.engine.ActionTally;
import app.keel.engine.WeekTally;
import app.keel.shared.AccountId;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import app.keel.subscription.LockedCallsClients;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** The contract's check-in answers and call ledger (K-212): /v1/check-ins/current/answers, /v1/decisions/*. */
@RestController
class DecisionController {

    record CheckInAnswers(UUID clientId, LocalDate weekOf, List<Answers.Answer> answers) {
    }

    /** Contract DecisionPage. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record DecisionPage(List<Map<String, Object>> items, String next) {
    }

    private static final int DEFAULT_PAGE = 20;
    private static final int MAX_PAGE = 100;

    private final DecisionService decisions;
    private final ClientFeatures features;
    private final LockedCallsClients clients;
    private final Clock clock;

    DecisionController(DecisionService decisions, ClientFeatures features, LockedCallsClients clients, Clock clock) {
        this.decisions = decisions;
        this.features = features;
        this.clients = clients;
        this.clock = clock;
    }

    @GetMapping("/v1/check-ins/current")
    DecisionService.CheckInView checkIn(AccountId account) {
        return decisions.currentCheckIn(account);
    }

    @PostMapping("/v1/check-ins/current/answers")
    Map<String, Object> answer(AccountId account, @RequestBody CheckInAnswers answers, HttpServletRequest request) {
        require(answers.clientId() != null && answers.weekOf() != null && answers.answers() != null);
        HeldRelease.run(() -> decisions.releaseHeld(account));
        Client client = client(account, request);
        return sent(account, decisions.checkIn(account, answers.clientId(), answers.weekOf(), answers.answers(), client.enforced()), client);
    }

    @GetMapping("/v1/decisions")
    DecisionPage ledger(AccountId account, @RequestParam(required = false) Integer limit, @RequestParam(required = false) UUID before,
            HttpServletRequest request) {
        HeldRelease.run(() -> decisions.releaseHeld(account));
        int size = limit == null ? DEFAULT_PAGE : limit;
        require(size >= 1 && size <= MAX_PAGE);
        // One more than asked tells whether an older page exists.
        List<CallStore.Call> page = decisions.page(account, Optional.ofNullable(before), size + 1);
        List<CallStore.Call> shown = page.subList(0, Math.min(size, page.size()));
        Optional<UUID> latest = decisions.latestId(account);
        Function<CallStore.Call, LocalDate> nextCall = decisions.nextCallDay(account);
        Client client = client(account, request);
        Set<UUID> locked = decisions.lockedIds(account);
        // Each call with the trend weight it read (K-611): the ledger says what came after it, never why. And what followed it, to the
        // next call or today (K-1452, ADR-251): the call just newer is the one before it on this page, or the page's cursor.
        Optional<CallStore.Call> cursor = Optional.ofNullable(before).flatMap(id -> decisions.find(account, id));
        Map<UUID, CallOutcome> outcomes = decisions.outcomes(account, shown, cursor, locked);
        return new DecisionPage(shown.stream().filter(call -> client.showsLock() || !locked.contains(call.id())).map(call -> {
                    if (locked.contains(call.id())) {
                        return lockedView(call, nextCall, client);
                    }
                    Map<String, Object> view = sent(account, call, latest, nextCall);
                    decisions.trendRead(call).ifPresent(kg -> view.put("readTrendKg", kg));
                    Optional.ofNullable(outcomes.get(call.id())).ifPresent(outcome -> view.put("outcome", outcome.view()));
                    return view;
                }).toList(),
                page.size() > size ? shown.getLast().id().toString() : null);
    }

    @GetMapping("/v1/decisions/current")
    Map<String, Object> current(AccountId account, HttpServletRequest request) {
        HeldRelease.run(() -> decisions.releaseHeld(account));
        CallStore.Call call = decisions.current(account).orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND));
        return sent(account, call, client(account, request));
    }

    @GetMapping("/v1/decisions/{id}")
    Map<String, Object> call(AccountId account, @PathVariable UUID id, HttpServletRequest request) {
        HeldRelease.run(() -> decisions.releaseHeld(account));
        return sent(account, decisions.find(account, id).orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND)), client(account, request));
    }

    /** Contract DecisionBasis (K-519): the rows "Why this call" shows — health data, behind the consent like the call. */
    @GetMapping("/v1/decisions/{id}/basis")
    DecisionBasis basis(AccountId account, @PathVariable UUID id, HttpServletRequest request) {
        HeldRelease.run(() -> decisions.releaseHeld(account));
        return decisions.basis(account, id).orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND));
    }

    /**
     * Contract WhatIf (K-610, L3 Y3): the same rules on example data a week from the call — every combination of next
     * week. Not for a safety call: it says nothing of why (ADR-028 #24), and an example would.
     */
    @GetMapping("/v1/decisions/{id}/what-if")
    Map<String, Object> whatIf(AccountId account, @PathVariable UUID id, HttpServletRequest request) {
        HeldRelease.run(() -> decisions.releaseHeld(account));
        return decisions.whatIf(account, id).orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND));
    }

    /**
     * Contract Projection (K-613, U12, ADR-052): where the weight goes in six months if the plan is kept 60 %, 80 % or 95 % of
     * the time — the energy balance model's numbers, each a range, only toward the goal. The phone draws it; it is off by
     * default and behind the SCOFF gate on the phone (ADR-050), which never reaches the server.
     */
    @GetMapping("/v1/projection")
    Map<String, Object> projection(AccountId account) {
        return decisions.projection(account);
    }

    @PostMapping("/v1/decisions/{id}/apply")
    PlanTargets apply(AccountId account, @PathVariable UUID id, HttpServletRequest request) {
        HeldRelease.run(() -> decisions.releaseHeld(account));
        return decisions.apply(account, id);
    }

    @PostMapping("/v1/decisions/{id}/undo")
    PlanTargets undo(AccountId account, @PathVariable UUID id, HttpServletRequest request) {
        return decisions.undo(account, id);
    }

    /** "Keep last week's plan" (K-963, ADR-077 #3); "Use this call" is apply. */
    @PostMapping("/v1/decisions/{id}/decline")
    PlanTargets decline(AccountId account, @PathVariable UUID id, HttpServletRequest request) {
        return decisions.decline(account, id);
    }

    /**
     * Contract Consistency (K-420): this week's four kinds of planned action, the weeks on track, the period's weight change
     * (K-988) and the weeks over cell by cell (K-1016).
     */
    @GetMapping("/v1/consistency")
    Map<String, Object> consistency(AccountId account) {
        DecisionService.ConsistencyNow consistency = decisions.consistency(account);
        WeekLogs.Now now = consistency.now();
        WeekTally week = now.week();
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("weekOf", week.weekStart());
        view.put("training", count(week.training()));
        view.put("protein", count(week.protein()));
        view.put("steps", count(week.steps()));
        view.put("weighIns", count(week.weighIns()));
        view.put("planned", week.planned());
        view.put("done", week.done());
        WeekTallies.percent(week).ifPresent(percent -> view.put("percent", percent));
        if (week.paused()) {
            view.put("paused", true); // a state declared this week (K-516): neither on track nor missed
        }
        // The period's weight change (K-988): only with enough weigh-ins either end; the app writes the sentence.
        consistency.weightChange().ifPresent(change -> view.put("weightChange", Map.of("kg", change.kg(), "direction", change.direction(), "since",
                consistency.since())));
        // The weigh-ins the next call reads, every week after the first call (K-1278, ADR-098 #5): the engine's own block, as FirstWeeks has it before.
        decisions.weighInWeek(account).map(FirstWeeksController.WeighInWeekView::of).ifPresent(block -> view.put("weighInWeek", block));
        // Where the next call stands, every day (K-1453, ADR-252): whether it waits and on what, never what it would say.
        decisions.readiness(account).ifPresent(readiness -> view.put("readiness", readiness.view()));
        view.put("record", Map.of("onTrackWeeks", now.record().onTrackWeeks(), "countedWeeks", now.record().countedWeeks(),
                "currentRun", now.record().currentRun(), "forgivenWeeks", now.record().forgivenWeeks()));
        // The weeks over, oldest first, for the 12 weeks grid (K-1016): states from the record's own walk.
        view.put("weeks", now.weeks().stream().map(cell -> Map.of("weekOf", cell.weekOf(), "state", cell.state())).toList());
        // Progress in four signals (K-1454, ADR-253): how many are on track, each named; no score.
        view.put("signals", consistency.signals().view());
        return view;
    }

    // Done counted up to the plan, as the week's total (K-111).
    private static Map<String, Integer> count(ActionTally tally) {
        return Map.of("planned", tally.planned(), "done", tally.counted());
    }

    @GetMapping("/v1/targets")
    PlanTargets targets(AccountId account) {
        return decisions.targets(account);
    }

    @GetMapping("/v1/targets/starting")
    StartingTarget startingTarget(AccountId account) {
        return decisions.startingTarget(account);
    }

    /** What the calling phone is, as the lock sees it (ADR-091 Ek 1). */
    private record Client(boolean showsLock, boolean enforced) {
    }

    /**
     * The phone that says it shows a locked call (and so marks the account for good) gets the locked view; the lock is on for it,
     * for any account marked so, and for everyone after the cutoff, header or not (the header is the client's word, not a gate).
     */
    private Client client(AccountId account, HttpServletRequest request) {
        boolean shows = features.showsLockedCalls(request);
        if (shows) {
            clients.mark(account);
        }
        return new Client(shows, features.enforced(shows, clients.marked(account), LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC)));
    }

    /** A held call: the reduced view for a phone that shows it; for one that does not (the 1.0) the error it already handles. */
    private static Map<String, Object> lockedView(CallStore.Call call, Function<CallStore.Call, LocalDate> nextCall, Client client) {
        if (!client.showsLock()) {
            throw new ApiException(ErrorCode.ENTITLEMENT_REQUIRED);
        }
        return LockedCall.view(call.id(), call.madeOn(), call.weekOf(), nextCall.apply(call));
    }

    /** Contract Decision as the app reads it: the kept call, and whether "Keep last week's plan" may be offered (K-963). */
    private Map<String, Object> sent(AccountId account, CallStore.Call call, Client client) {
        Function<CallStore.Call, LocalDate> nextCall = decisions.nextCallDay(account);
        if (decisions.locked(account, call)) {
            return lockedView(call, nextCall, client);
        }
        return sent(account, call, decisions.latestId(account), nextCall);
    }

    /**
     * As sent, with the day the next call opens (K-1024: the one function, not the engine's nextReview) and the first week's
     * watch days on the call that closes it (K-1000, ADR-077 #4).
     */
    private Map<String, Object> sent(AccountId account, CallStore.Call call, Optional<UUID> latest,
            Function<CallStore.Call, LocalDate> nextCall) {
        Map<String, Object> view = view(call);
        view.put("declinable", decisions.declinable(account, call, latest.filter(call.id()::equals).isPresent()));
        view.put("nextCallOn", nextCall.apply(call));
        decisions.observationDays(call).ifPresent(days -> view.put("observationDays", days));
        // What it changed, old to new, from the plan before and after it (K-1000); a hold of the load, the move it changes (K-1009).
        view.put("changes", decisions.changes(account, call));
        // The numbers it read, for the line under a call that changes nothing (K-1278).
        decisions.evidence(call).ifPresent(evidence -> view.put("evidence", evidence));
        view.put("reasons", decisions.withFacts(call, castReasons(view.get("reasons"))));
        return view;
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> castReasons(Object reasons) {
        return (List<Map<String, Object>>) reasons;
    }

    /**
     * The kept call as recorded (the export reads it too): the id and the day, the engine's decision field for field — its sources by kind only (K-523) —
     * and whether and when it was applied.
     */
    static Map<String, Object> view(CallStore.Call call) {
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("id", call.id());
        view.put("madeOn", call.madeOn());
        view.putAll(SourceView.sent(call.decision()));
        Map<String, Object> application = new LinkedHashMap<>();
        application.put("state", call.application().name());
        if (call.appliedAt() != null) {
            application.put("appliedAt", call.appliedAt());
        }
        if (call.undoneAt() != null) {
            application.put("undoneAt", call.undoneAt());
        }
        if (call.declinedAt() != null) {
            application.put("declinedAt", call.declinedAt());
        }
        view.put("application", application);
        return view;
    }

    private static void require(boolean valid) {
        if (!valid) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED);
        }
    }
}
