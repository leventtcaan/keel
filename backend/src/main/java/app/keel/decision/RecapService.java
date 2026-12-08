package app.keel.decision;

import app.keel.consent.ConsentGate;
import app.keel.consent.ConsentKind;
import app.keel.measurement.Measurements;
import app.keel.nutrition.MealTotals;
import app.keel.nutrition.TypicalDay;
import app.keel.shared.AccountId;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The recap after unlogged days (K-1501, ADR-278): what to ask for the return question's gap, and the answer kept for it. Every
 * read is another module's own (meals, steps and weigh-ins, never their tables); health data, so the HEALTH_DATA consent first.
 * The answers make no log and move no target (U1, ADR-250); the one thing they do is pause the days a block said were not the
 * usual plan ({@link StateStore#pause}).
 */
@Service
class RecapService {

    /** Contract RecapOffer. */
    enum Offer { RETURN, CARD }

    /** Contract RecapPlan; the anchor and the sessions a week absent when there are none. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record View(LocalDate lastLogOn, int unloggedDays, Offer offer, boolean answered, List<BlockView> blocks, Anchor anchor,
            Integer sessionsPerWeek, boolean weighInToday) {
    }

    /** Contract RecapBlock. */
    record BlockView(GapRecap.Kind kind, LocalDate from, LocalDate to, int days, boolean asksSteps) {
    }

    /** Contract RecapAnchor: names and amounts, no calories (ADR-250). */
    record Anchor(LocalDate day, List<AnchorMeal> meals) {

        static Anchor of(TypicalDay.Day day) {
            return new Anchor(day.day(), day.meals().stream().map(meal -> new AnchorMeal(meal.slot(), meal.items().stream()
                    .map(item -> new AnchorItem(item.name(), new Amount(item.quantity(), item.unit()))).toList())).toList());
        }
    }

    record AnchorMeal(String slot, List<AnchorItem> items) {
    }

    record AnchorItem(String name, Amount amount) {
    }

    record Amount(BigDecimal quantity, String unit) {
    }

    /** The gap, its blocks and the last log day it is kept by: one reading for the plan and the answer. */
    private record Reading(ReturnService.Gap gap, LocalDate lastLog, List<GapRecap.Block> blocks) {
    }

    private final ConsentGate consent;
    private final ReturnService returns;
    private final RecapStore recaps;
    private final StateStore states;
    private final Measurements measurements;
    private final MealTotals meals;
    private final PlannedSessions planned;
    private final Clock clock;

    RecapService(ConsentGate consent, ReturnService returns, RecapStore recaps, StateStore states, Measurements measurements, MealTotals meals,
            PlannedSessions planned, Clock clock) {
        this.consent = consent;
        this.returns = returns;
        this.recaps = recaps;
        this.states = states;
        this.measurements = measurements;
        this.meals = meals;
        this.planned = planned;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    View plan(AccountId account) {
        return view(account, read(account));
    }

    /**
     * Kept for this gap, the older recap of it replaced with the days it paused; then the days a PARTLY or NO now pauses, only the
     * gap's and none another state holds. VALIDATION_FAILED for an answer the plan has no block for.
     */
    @Transactional
    View answer(AccountId account, List<GapRecap.BlockAnswer> answers) {
        Reading now = read(account);
        List<GapRecap.BlockAnswer> taken;
        try {
            taken = GapRecap.checked(now.blocks(), answers);
        } catch (IllegalArgumentException unknown) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, unknown);
        }
        Instant at = clock.instant();
        UUID id = recaps.save(account, now.lastLog(), taken.stream().map(answer -> RecapStore.Kept.of(GapRecap.blockOf(now.blocks(), answer), answer))
                .toList(), at);
        LocalDate today = now.gap().today();
        // A short gap pauses nothing (ADR-278 Ek 1): the answer stays as context, the week's call is not held.
        if (GapRecap.pauses(now.lastLog(), today, now.gap().parameters())) {
            states.pause(account, id, GapRecap.paused(now.blocks(), taken, states.days(account, now.lastLog().plusDays(1), today.minusDays(1))), at);
        }
        return view(account, now);
    }

    /** CONSENT_REQUIRED before anything; NOT_FOUND with no gap to recap (no log, or too few unlogged days); CONFLICT without a profile. */
    private Reading read(AccountId account) {
        consent.require(account, ConsentKind.HEALTH_DATA);
        ReturnService.Gap gap = returns.gap(account);
        LocalDate lastLog = gap.lastLog().filter(last -> GapRecap.offered(last, gap.today(), gap.parameters()))
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND));
        return new Reading(gap, lastLog, GapRecap.blocks(lastLog, gap.today(), gap.parameters()));
    }

    private View view(AccountId account, Reading now) {
        LocalDate today = now.gap().today();
        // Health fills its own days (ADR-278 #3): steps are never asked with it, and only of a block with a day without a count.
        boolean health = consent.granted(account, ConsentKind.APPLE_HEALTH);
        Map<LocalDate, Integer> steps = health ? Map.of() : measurements.stepsByDay(account, now.lastLog().plusDays(1), today.minusDays(1));
        List<BlockView> blocks = now.blocks().stream().map(block -> new BlockView(block.kind(), block.from(), block.to(), block.days().size(),
                !health && !steps.keySet().containsAll(block.days()))).toList();
        int perWeek = planned.perWeek(account, now.gap().profile());
        return new View(now.lastLog(), GapRecap.unloggedDays(now.lastLog(), today), now.gap().asked() ? Offer.RETURN : Offer.CARD,
                recaps.of(account, now.lastLog()).isPresent(), blocks,
                meals.typicalDay(account, now.lastLog(), now.gap().parameters()).map(Anchor::of).orElse(null), perWeek > 0 ? perWeek : null,
                measurements.dailyWeights(account, today, today).isEmpty());
    }
}
