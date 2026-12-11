package app.keel.coach;

import app.keel.consent.ConsentGate;
import app.keel.consent.ConsentKind;
import app.keel.decision.CallFacts;
import app.keel.decision.CallReader;
import app.keel.measurement.WeeklyWeight;
import app.keel.nutrition.FoodDay;
import app.keel.shared.AccountId;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import app.keel.subscription.Quota;
import app.keel.training.TrainingReads;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.stream.Stream;
import org.springframework.stereotype.Service;

/**
 * The coach without a subscription (ADR-279): rule-based, never the model. A message is read into a topic ({@link FreeTopics}, or the
 * chip's own) and answered from what the engine and the open readers hold for this account — the call and its rules, this week's
 * counts, today's food budget, the trend weight, today's session and the lifts that got stronger — in the app's own sentences, each
 * number one of those reads (U1; a line with a number none of them holds is dropped). Nothing is sent anywhere, nothing is kept of the
 * conversation, no consent but the health data's is read. Where the subscription would answer better, a card says what it adds (#5).
 *
 * <p>This class has no way to the model: no {@link CoachModel}, {@link LanguageModel}, {@link ToolLoop} or {@link CoachSpend} reaches it
 * (FreeCoachTests holds that).
 */
@Service
class FreeCoach {

    static final String HEALTH_WORDS = Explanation.HEALTH_WORDS;
    static final String LIMIT_WORDS = "coach.free.limit";
    static final String DOUBLE_PROGRESSION = "decision.rule.double_progression";
    private static final int MOST_LINES = 8;

    private final CallReader calls;
    private final FoodDay food;
    private final WeeklyWeight weight;
    private final TrainingReads training;
    private final Quota quota;
    private final ConsentGate consent;
    private final CoachLimits limits;
    private final Clock clock;
    private final FreeTopics topics = FreeTopics.fromClasspath();

    FreeCoach(CallReader calls, FoodDay food, WeeklyWeight weight, TrainingReads training, Quota quota, ConsentGate consent, CoachLimits limits,
            Clock clock) {
        this.clock = clock;
        this.calls = calls;
        this.food = food;
        this.weight = weight;
        this.training = training;
        this.quota = quota;
        this.consent = consent;
        this.limits = limits;
    }

    /** The answer to these words, or to the chip's topic when one came (the words are then not read for one). */
    FreeAnswer answer(AccountId account, String text, Optional<FreeTopic> chosen, Optional<UUID> decisionId) {
        // Every reading here is health data (the calls, the food, the weight), as on their own screens.
        consent.require(account, ConsentKind.HEALTH_DATA);
        // Only a ready question's topic skips the reading: an entry, a push, a doctor's matter are read from the words (a health word wins).
        FreeTopic topic = chosen.filter(FreeTopic::chip).orElseGet(() -> topics.of(text));
        // A doctor's matter first, and always (U6): not counted, no card.
        if (topic == FreeTopic.HEALTH) {
            return new FreeAnswer(topic, List.of(FreeAnswer.Line.of(HEALTH_WORDS)), null, null);
        }
        Optional<Integer> nth = quota.takeNth(account, Quota.Use.COACH_FREE_ANSWER);
        if (nth.isEmpty()) {
            return new FreeAnswer(topic, List.of(FreeAnswer.Line.of(LIMIT_WORDS)), FreeAnswer.Offer.DAILY_LIMIT, null);
        }
        Facts facts = new Facts();
        FreeAnswer answer = switch (topic) {
            case WHY_CALL -> why(account, decisionId, facts);
            case THIS_WEEK -> thisWeek(account, facts);
            case WHAT_IF -> new FreeAnswer(topic, List.of(FreeAnswer.Line.of("coach.free.whatIf")), FreeAnswer.Offer.WHAT_IF, null);
            case PROTEIN -> protein(account, facts);
            case STEPS -> steps(account, facts);
            case TRAINING -> training(account, facts);
            case WEIGHT -> weight(account, facts);
            case FOOD_LOGGING -> foodLogging(account, facts);
            case PUSHBACK -> pushback(account, decisionId);
            case LOG -> new FreeAnswer(topic, List.of(FreeAnswer.Line.of("coach.free.log")), FreeAnswer.Offer.LOG, null);
            case HEALTH, UNKNOWN -> new FreeAnswer(FreeTopic.UNKNOWN, List.of(FreeAnswer.Line.of("coach.free.unknown")), FreeAnswer.Offer.UNKNOWN, null);
        };
        answer = new FreeAnswer(answer.topic(), checked(answer.lines(), facts.values()), answer.offer(), answer.call());
        // The day's n-th answer carries the card once, unless it has its own (ADR-279 #5).
        return answer.offer() == null && nth.get() == limits.freeOfferAfterAnswers() ? answer.withOffer(FreeAnswer.Offer.THIRD_ANSWER) : answer;
    }

    /**
     * The lines whose every number is one the reads hold, by size (the sign is said in words: "down", "up"). What the reads hold is
     * the only source of a number here (U1); a line that says another one is not shown.
     */
    static List<FreeAnswer.Line> checked(List<FreeAnswer.Line> lines, List<BigDecimal> facts) {
        return lines.stream().filter(line -> Stream.concat(line.numbers().values().stream(), line.weights().values().stream())
                .allMatch(number -> facts.stream().anyMatch(fact -> ReplyNumbers.sameValue(new ReplyNumbers.Said(number, false, ReplyNumbers.Unit.NONE), fact))))
                .limit(MOST_LINES).toList();
    }

    private FreeAnswer why(AccountId account, Optional<UUID> decisionId, Facts facts) {
        Optional<CallFacts> found = found(account, decisionId);
        if (found.isEmpty()) {
            return withoutACall(account, FreeTopic.WHY_CALL);
        }
        CallFacts call = found.get();
        Explanation.Call told = told(call);
        // A call only the engine tells (the safety net, the cycle question; U6, V4): its own words, nothing of why.
        if (!call.tellable()) {
            return new FreeAnswer(FreeTopic.WHY_CALL, List.of(FreeAnswer.Line.of(Explanation.CALL_WORDS)), null, told);
        }
        List<FreeAnswer.Line> lines = new ArrayList<>(call.reasons().stream().map(rule -> FreeAnswer.Line.of("decision.rule." + rule.rule()))
                .limit(MOST_LINES - 1L).toList());
        lines.add(stands(call));
        return new FreeAnswer(FreeTopic.WHY_CALL, lines, null, told);
    }

    private FreeAnswer pushback(AccountId account, Optional<UUID> decisionId) {
        // U2: the call stands, and what changes it is data. Said once, without the call's card again (tour O35).
        Optional<CallFacts> found = found(account, decisionId);
        if (found.isEmpty()) {
            return withoutACall(account, FreeTopic.PUSHBACK);
        }
        List<FreeAnswer.Line> lines = new ArrayList<>(List.of(FreeAnswer.Line.of(Explanation.CALL_WORDS)));
        if (found.get().tellable()) {
            lines.add(stands(found.get()));
        }
        return new FreeAnswer(FreeTopic.PUSHBACK, lines, null, null);
    }

    /** The call asked about, or the latest; a call named that is not there (another's, a made-up id) is not found, as for the model (404). */
    private Optional<CallFacts> found(AccountId account, Optional<UUID> decisionId) {
        Optional<CallFacts> found = calls.call(account, decisionId);
        if (found.isEmpty() && decisionId.isPresent()) {
            throw new ApiException(ErrorCode.NOT_FOUND);
        }
        return found;
    }

    /** No call to tell: one held back for the subscription is ready (ADR-091 Ek 1), else there is none yet. */
    private FreeAnswer withoutACall(AccountId account, FreeTopic topic) {
        return calls.heldWeek(account)
                .map(week -> new FreeAnswer(topic, List.of(FreeAnswer.Line.on("lockedCall.line", week)), FreeAnswer.Offer.HELD_CALL, null))
                .orElseGet(() -> new FreeAnswer(topic, List.of(FreeAnswer.Line.of(Explanation.NO_CALL_WORDS)), null, null));
    }

    private FreeAnswer thisWeek(AccountId account, Facts facts) {
        Map<String, Object> week = calls.week(account);
        List<FreeAnswer.Line> lines = new ArrayList<>();
        for (String kind : List.of("training", "weighIns", "protein", "steps")) {
            tally(week, kind, facts).ifPresent(lines::add);
        }
        if (lines.isEmpty()) {
            lines.add(FreeAnswer.Line.of("coach.free.week.none"));
        }
        // Then the day the next call reads it; or, when this week's call is held for the subscription, that it is ready (ADR-091 Ek 1).
        Optional<CallFacts> call = calls.call(account, Optional.empty()).filter(CallFacts::tellable);
        // A day already past (the check-in is open, no new call yet) is not "the next call": not said.
        call.map(CallFacts::nextCallOn).filter(day -> !day.isBefore(LocalDate.now(clock)))
                .ifPresent(day -> lines.add(FreeAnswer.Line.on("coach.free.week.next", day)));
        Optional<LocalDate> held = call.isEmpty() ? calls.heldWeek(account) : Optional.empty();
        held.ifPresent(heldWeek -> lines.add(FreeAnswer.Line.on("lockedCall.line", heldWeek)));
        return new FreeAnswer(FreeTopic.THIS_WEEK, lines, held.isPresent() ? FreeAnswer.Offer.HELD_CALL : null, null);
    }

    private FreeAnswer protein(AccountId account, Facts facts) {
        List<FreeAnswer.Line> lines = new ArrayList<>();
        // The target as the daily targets page has it (with or without a calorie target, ADR-110); today's from the food page's budget.
        Optional<Integer> target = calls.proteinPerDay(account);
        target.ifPresentOrElse(grams -> {
            facts.add(grams);
            lines.add(FreeAnswer.Line.counted("coach.free.protein.target", "grams", grams));
        }, () -> lines.add(FreeAnswer.Line.of("coach.free.protein.none")));
        read(() -> food.today(account)).filter(day -> target.isPresent()).ifPresent(day -> {
            facts.add(day.eatenProteinG(), day.leftProteinG());
            lines.add(day.leftProteinG() > 0 ? FreeAnswer.Line.counted("coach.free.protein.today", "eaten", day.eatenProteinG(), "left", day.leftProteinG())
                    : FreeAnswer.Line.counted("coach.free.protein.reached", "eaten", day.eatenProteinG()));
        });
        tally(calls.week(account), "protein", facts).ifPresent(lines::add);
        return new FreeAnswer(FreeTopic.PROTEIN, lines, null, null);
    }

    private FreeAnswer steps(AccountId account, Facts facts) {
        List<FreeAnswer.Line> lines = new ArrayList<>();
        Optional<Integer> goal = calls.stepsPerDay(account);
        goal.ifPresentOrElse(steps -> {
            facts.add(steps);
            lines.add(FreeAnswer.Line.counted("coach.free.steps.goal", "steps", steps));
        }, () -> lines.add(FreeAnswer.Line.of("coach.free.steps.none")));
        Optional<FreeAnswer.Line> week = tally(calls.week(account), "steps", facts);
        week.ifPresent(lines::add);
        if (goal.isPresent() && week.isEmpty()) {
            lines.add(FreeAnswer.Line.of("coach.free.steps.noCounts"));
        }
        return new FreeAnswer(FreeTopic.STEPS, lines, null, null);
    }

    private FreeAnswer training(AccountId account, Facts facts) {
        List<FreeAnswer.Line> lines = new ArrayList<>();
        read(() -> training.today(account)).ifPresentOrElse(moves -> {
            facts.add(moves.size());
            lines.add(moves.isEmpty() ? FreeAnswer.Line.of("coach.free.training.rest") : FreeAnswer.Line.counted("coach.free.training.today", "moves", moves.size()));
        }, () -> lines.add(FreeAnswer.Line.of("coach.free.training.none")));
        tally(calls.week(account), "training", facts).ifPresent(lines::add);
        TrainingReads.Strength strength = read(() -> Optional.of(training.strength(account))).orElse(new TrainingReads.Strength(0, 0));
        if (strength.trackedLifts() > 0) {
            facts.add(strength.strongerLifts(), strength.trackedLifts());
            lines.add(FreeAnswer.Line.counted("coach.free.training.stronger", "stronger", strength.strongerLifts(), "tracked", strength.trackedLifts()));
        }
        lines.add(FreeAnswer.Line.of(DOUBLE_PROGRESSION));
        return new FreeAnswer(FreeTopic.TRAINING, lines, null, null);
    }

    private FreeAnswer weight(AccountId account, Facts facts) {
        List<FreeAnswer.Line> lines = new ArrayList<>();
        // Before trend_min_weighins a morning is no trend (the progress screen's own gate).
        read(() -> weight.ready(account) ? weight.now(account) : Optional.empty()).ifPresentOrElse(trend -> {
            facts.add(trend.kg());
            lines.add(FreeAnswer.Line.weighed("coach.free.weight.trend", "kg", trend.kg()));
            if (trend.changeKg() != null) {
                facts.add(trend.changeKg());
                int sign = trend.changeKg().signum();
                lines.add(sign == 0 ? FreeAnswer.Line.of("coach.free.weight.same")
                        : FreeAnswer.Line.weighed(sign < 0 ? "coach.free.weight.down" : "coach.free.weight.up", "change", trend.changeKg().abs()));
            }
        }, () -> lines.add(FreeAnswer.Line.of("coach.free.weight.none")));
        tally(calls.week(account), "weighIns", facts).ifPresent(lines::add);
        lines.add(FreeAnswer.Line.of("coach.chip.weighIn"));
        return new FreeAnswer(FreeTopic.WEIGHT, lines, null, null);
    }

    private FreeAnswer foodLogging(AccountId account, Facts facts) {
        List<FreeAnswer.Line> lines = new ArrayList<>(List.of(FreeAnswer.Line.of("coach.free.food.how")));
        read(() -> food.today(account)).ifPresent(day -> {
            facts.add(day.eatenKcal(), day.targetKcal());
            lines.add(FreeAnswer.Line.counted("coach.free.food.eaten", "eaten", day.eatenKcal(), "target", day.targetKcal()));
        });
        lines.add(FreeAnswer.Line.of("coach.free.food.preview"));
        return new FreeAnswer(FreeTopic.FOOD_LOGGING, lines, null, null);
    }

    /** This week's count of one kind, done of planned (CallReader.week): none when nothing of it was planned or the week is not read yet. */
    @SuppressWarnings("unchecked")
    private static Optional<FreeAnswer.Line> tally(Map<String, Object> week, String kind, Facts facts) {
        if (!(week.get("week") instanceof Map<?, ?> kinds) || !(kinds.get(kind) instanceof Map<?, ?> tally)) {
            return Optional.empty();
        }
        Map<String, Object> count = (Map<String, Object>) tally;
        if (!(count.get("planned") instanceof Number planned) || !(count.get("done") instanceof Number done) || planned.intValue() == 0) {
            return Optional.empty();
        }
        facts.add(planned, done);
        return Optional.of(FreeAnswer.Line.counted("coach.free.week." + kind, "done", done, "planned", planned));
    }

    /**
     * A read of the account's own data, or none when it is not there yet (no program, no target, no profile: NOT_FOUND, CONFLICT): the
     * answer then says what comes when, never a number made up (U3). Any other failure is the request's.
     */
    private static <T> Optional<T> read(Supplier<Optional<T>> reading) {
        try {
            return reading.get();
        } catch (ApiException notYet) {
            if (notYet.code() == ErrorCode.NOT_FOUND || notYet.code() == ErrorCode.CONFLICT) {
                return Optional.empty();
            }
            throw notYet;
        }
    }

    private static FreeAnswer.Line stands(CallFacts call) {
        return call.nextCallOn() == null ? FreeAnswer.Line.of("coach.answer.standsNoDate") : FreeAnswer.Line.on("coach.answer.stands", call.nextCallOn());
    }

    private static Explanation.Call told(CallFacts call) {
        return new Explanation.Call(call.id(), call.copyKey(), call.nextReview(), call.nextCallOn());
    }

    /** The numbers this answer's reads hold. */
    private static final class Facts {

        private final List<BigDecimal> values = new ArrayList<>();

        void add(Number... numbers) {
            for (Number number : numbers) {
                values.add(new BigDecimal(number.toString()));
            }
        }

        List<BigDecimal> values() {
            return values;
        }
    }
}
