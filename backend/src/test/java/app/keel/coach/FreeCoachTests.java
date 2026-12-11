package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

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
import java.lang.reflect.Constructor;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/**
 * The coach without a subscription (ADR-279): every answer from the reads, every number one they hold, a card only at its moments, and
 * no way to the model at all.
 */
class FreeCoachTests {

    private static final AccountId ME = new AccountId(UUID.fromString("00000000-0000-4000-8000-000000000001"));
    private static final LocalDate NEXT = LocalDate.of(2026, 12, 14);
    private static final CallFacts CUT = new CallFacts(UUID.randomUUID(), LocalDate.of(2026, 12, 7), Map.of("type", "ADJUST_CALORIES", "kcalPerDay", -150),
            List.of(new CallFacts.Rule("not_toward_goal", "EXPERIENCE", Map.of("weeks", 3)), new CallFacts.Rule("cut_step", "LITERATURE")), "MEDIUM",
            LocalDate.of(2026, 12, 14), NEXT, "decision.adjust_calories.not_toward_goal", true, Map.of());
    private static final Map<String, Object> WEEK = Map.of("week", Map.of("training", Map.of("planned", 4, "done", 2, "left", 2),
            "protein", Map.of("planned", 5, "done", 3, "left", 2), "steps", Map.of("planned", 0, "done", 0, "left", 0),
            "weighIns", Map.of("planned", 7, "done", 4, "left", 3)));

    private final CallReader calls = mock(CallReader.class);
    private final FoodDay food = mock(FoodDay.class);
    private final WeeklyWeight weight = mock(WeeklyWeight.class);
    private final TrainingReads training = mock(TrainingReads.class);
    private final Quota quota = mock(Quota.class);
    private final ConsentGate consent = mock(ConsentGate.class);
    private final FreeCoach coach = new FreeCoach(calls, food, weight, training, quota, consent, new CoachLimits(new BigDecimal("20"), new BigDecimal("0.01")),
            java.time.Clock.fixed(java.time.Instant.parse("2026-12-10T09:00:00Z"), java.time.ZoneOffset.UTC));

    @BeforeEach
    void anOrdinaryDay() {
        when(quota.takeNth(any(), any())).thenReturn(Optional.of(1));
        when(calls.call(any(), any())).thenReturn(Optional.of(CUT));
        when(calls.heldWeek(any())).thenReturn(Optional.empty());
        when(calls.week(any())).thenReturn(WEEK);
        when(training.strength(any())).thenReturn(new TrainingReads.Strength(0, 0));
        when(calls.proteinPerDay(any())).thenReturn(Optional.of(150));
        when(weight.ready(any())).thenReturn(true);
    }

    private FreeAnswer chip(FreeTopic topic) {
        return coach.answer(ME, "a chip", Optional.of(topic), Optional.empty());
    }

    private static List<String> keys(FreeAnswer answer) {
        return answer.lines().stream().map(FreeAnswer.Line::key).toList();
    }

    @Test
    void whyThisCallIsItsRulesSentencesAndThatItStandsUntilTheNextLook() {
        FreeAnswer answer = chip(FreeTopic.WHY_CALL);

        assertThat(keys(answer)).containsExactly("decision.rule.not_toward_goal", "decision.rule.cut_step", "coach.answer.stands");
        assertThat(answer.lines().getLast().date()).isEqualTo(NEXT);
        assertThat(answer.call().decisionId()).isEqualTo(CUT.id());
        assertThat(answer.offer()).isNull();
    }

    @Test
    void aCallOnlyTheEngineTellsSaysOnlyThatItStands() {
        CallFacts safety = new CallFacts(CUT.id(), CUT.madeOn(), CUT.action(), CUT.reasons(), "HIGH", CUT.nextReview(), NEXT, "decision.x", false);
        when(calls.call(any(), any())).thenReturn(Optional.of(safety));

        assertThat(keys(chip(FreeTopic.WHY_CALL))).containsExactly(Explanation.CALL_WORDS);
        assertThat(keys(coach.answer(ME, "Lower my calories", Optional.empty(), Optional.empty()))).containsExactly(Explanation.CALL_WORDS);
    }

    @Test
    void aCallHeldForTheSubscriptionIsReadyAndCarriesTheCardAndNoneYetSaysSo() {
        when(calls.call(any(), any())).thenReturn(Optional.empty());
        when(calls.heldWeek(any())).thenReturn(Optional.of(LocalDate.of(2026, 12, 7)));

        FreeAnswer held = chip(FreeTopic.WHY_CALL);
        assertThat(keys(held)).containsExactly("lockedCall.line");
        assertThat(held.lines().getFirst().date()).isEqualTo(LocalDate.of(2026, 12, 7));
        assertThat(held.offer()).isEqualTo(FreeAnswer.Offer.HELD_CALL);
        assertThat(chip(FreeTopic.THIS_WEEK).offer()).isEqualTo(FreeAnswer.Offer.HELD_CALL);

        when(calls.heldWeek(any())).thenReturn(Optional.empty());
        assertThat(keys(chip(FreeTopic.WHY_CALL))).containsExactly(Explanation.NO_CALL_WORDS);
        assertThat(chip(FreeTopic.WHY_CALL).offer()).isNull();
    }

    @Test
    void thisWeekIsTheWeeksCountsDoneOfPlannedThenTheDayTheNextCallReadsThem() {
        FreeAnswer answer = chip(FreeTopic.THIS_WEEK);

        assertThat(keys(answer)).containsExactly("coach.free.week.training", "coach.free.week.weighIns", "coach.free.week.protein", "coach.free.week.next");
        assertThat(answer.lines().getFirst().numbers()).containsEntry("done", new BigDecimal("2")).containsEntry("planned", new BigDecimal("4"));
        assertThat(answer.lines().getLast().date()).isEqualTo(NEXT);
    }

    @Test
    void proteinIsTodaysTargetEatenAndLeftFromTheFoodPageAndTheWeeksDays() {
        when(food.today(any())).thenReturn(Optional.of(new FoodDay.Today(2200, 900, 1300, 150, 62, 88)));

        FreeAnswer answer = chip(FreeTopic.PROTEIN);

        assertThat(keys(answer)).containsExactly("coach.free.protein.target", "coach.free.protein.today", "coach.free.week.protein");
        assertThat(answer.lines().get(0).numbers()).containsEntry("grams", new BigDecimal("150"));
        assertThat(answer.lines().get(1).numbers()).containsEntry("eaten", new BigDecimal("62")).containsEntry("left", new BigDecimal("88"));

        when(food.today(any())).thenReturn(Optional.of(new FoodDay.Today(2200, 900, 1300, 150, 160, -10)));
        assertThat(keys(chip(FreeTopic.PROTEIN))).contains("coach.free.protein.reached");
        when(calls.proteinPerDay(any())).thenReturn(Optional.empty());
        assertThat(keys(chip(FreeTopic.PROTEIN))).startsWith("coach.free.protein.none");
    }

    @Test
    void theProteinTargetIsTheDailyTargetsPagesEvenWithoutAFoodBudget() {
        // A plan begun without a calorie target has no food budget, but its protein target is there (ADR-110): said, today's part not.
        when(food.today(any())).thenReturn(Optional.empty());

        assertThat(keys(chip(FreeTopic.PROTEIN))).containsExactly("coach.free.protein.target", "coach.free.week.protein");
    }

    @Test
    void aCallAskedAboutThatIsNotThereIsNotFoundAndOnlyAChipsTopicSkipsTheReading() {
        when(calls.call(any(), any())).thenReturn(Optional.empty());
        assertThatThrownBy(() -> coach.answer(ME, "Why?", Optional.of(FreeTopic.WHY_CALL), Optional.of(UUID.randomUUID())))
                .isInstanceOf(ApiException.class).satisfies(e -> assertThat(((ApiException) e).code()).isEqualTo(ErrorCode.NOT_FOUND));
        assertThat(coach.answer(ME, "My knee hurts, should I take painkillers?", Optional.of(FreeTopic.LOG), Optional.empty()).topic())
                .isEqualTo(FreeTopic.HEALTH);
    }

    @Test
    void aNextCallDayAlreadyPastIsNotSaid() {
        CallFacts open = new CallFacts(CUT.id(), CUT.madeOn(), CUT.action(), CUT.reasons(), "MEDIUM", CUT.nextReview(), LocalDate.of(2026, 12, 7),
                CUT.copyKey(), true, Map.of());
        when(calls.call(any(), any())).thenReturn(Optional.of(open));

        assertThat(keys(chip(FreeTopic.THIS_WEEK))).doesNotContain("coach.free.week.next");
    }

    @Test
    void beforeTheTrendIsReadyThereIsNoTrendWeight() {
        when(weight.ready(any())).thenReturn(false);
        when(weight.now(any())).thenReturn(Optional.of(new WeeklyWeight.Trend(new BigDecimal("82.4"), null)));

        assertThat(keys(chip(FreeTopic.WEIGHT))).startsWith("coach.free.weight.none");
    }

    @Test
    void stepsAreTheGoalAndTheDaysItWasReachedOrThatNoCountCameYet() {
        when(calls.stepsPerDay(any())).thenReturn(Optional.of(8000));

        FreeAnswer answer = chip(FreeTopic.STEPS);

        assertThat(keys(answer)).containsExactly("coach.free.steps.goal", "coach.free.steps.noCounts");
        assertThat(answer.lines().getFirst().numbers()).containsEntry("steps", new BigDecimal("8000"));
        when(calls.stepsPerDay(any())).thenReturn(Optional.empty());
        assertThat(keys(chip(FreeTopic.STEPS))).containsExactly("coach.free.steps.none");
    }

    @Test
    void trainingIsTodaysSessionTheWeekTheLiftsGettingStrongerAndHowTheLoadMoves() {
        when(training.today(any())).thenReturn(Optional.of(List.of(move("squat"), move("bench_press"), move("barbell_row"))));
        when(training.strength(any())).thenReturn(new TrainingReads.Strength(2, 5));

        FreeAnswer answer = chip(FreeTopic.TRAINING);

        assertThat(keys(answer)).containsExactly("coach.free.training.today", "coach.free.week.training", "coach.free.training.stronger",
                FreeCoach.DOUBLE_PROGRESSION);
        assertThat(answer.lines().getFirst().numbers()).containsEntry("moves", new BigDecimal("3"));
        when(training.today(any())).thenReturn(Optional.of(List.of()));
        assertThat(keys(chip(FreeTopic.TRAINING))).startsWith("coach.free.training.rest");
    }

    @Test
    void aReadWithNothingThereYetIsNoneAndTheAnswerSaysWhatComesWhen() {
        when(training.today(any())).thenThrow(new ApiException(ErrorCode.NOT_FOUND));
        when(training.strength(any())).thenThrow(new ApiException(ErrorCode.NOT_FOUND));
        when(food.today(any())).thenThrow(new ApiException(ErrorCode.CONFLICT));

        assertThat(keys(chip(FreeTopic.TRAINING))).containsExactly("coach.free.training.none", "coach.free.week.training", FreeCoach.DOUBLE_PROGRESSION);
        assertThat(keys(chip(FreeTopic.PROTEIN))).containsExactly("coach.free.protein.target", "coach.free.week.protein");
    }

    @Test
    void weightIsTheTrendInKgAndItsWeekSaidAsDownOrUpNeverASign() {
        when(weight.now(any())).thenReturn(Optional.of(new WeeklyWeight.Trend(new BigDecimal("82.4"), new BigDecimal("-0.4"))));

        FreeAnswer answer = chip(FreeTopic.WEIGHT);

        assertThat(keys(answer)).containsExactly("coach.free.weight.trend", "coach.free.weight.down", "coach.free.week.weighIns", "coach.chip.weighIn");
        assertThat(answer.lines().getFirst().weights()).containsEntry("kg", new BigDecimal("82.4"));
        assertThat(answer.lines().get(1).weights()).containsEntry("change", new BigDecimal("0.4"));
        when(weight.now(any())).thenReturn(Optional.empty());
        assertThat(keys(chip(FreeTopic.WEIGHT))).startsWith("coach.free.weight.none");
    }

    @Test
    void foodLoggingIsHowWithTodaysKcalAndWhatTheCoachWouldDoInWords() {
        when(food.today(any())).thenReturn(Optional.of(new FoodDay.Today(2200, 900, 1300, 150, 62, 88)));

        assertThat(keys(chip(FreeTopic.FOOD_LOGGING))).containsExactly("coach.free.food.how", "coach.free.food.eaten", "coach.free.food.preview");
    }

    @Test
    void whatTheRuleBasedCoachCannotDoCarriesTheCardThatSaysWhatTheSubscriptionAdds() {
        assertThat(coach.answer(ME, "Tell me a joke about football", Optional.empty(), Optional.empty()).offer()).isEqualTo(FreeAnswer.Offer.UNKNOWN);
        assertThat(coach.answer(ME, "had 2 eggs", Optional.empty(), Optional.empty()).offer()).isEqualTo(FreeAnswer.Offer.LOG);
        assertThat(chip(FreeTopic.WHAT_IF).offer()).isEqualTo(FreeAnswer.Offer.WHAT_IF);
        assertThat(chip(FreeTopic.PROTEIN).offer()).as("an answer the reads give: no card").isNull();
    }

    @Test
    void theDaysThirdAnswerCarriesTheCardOnceAndTheNextDoesNot() {
        when(quota.takeNth(any(), any())).thenReturn(Optional.of(3));
        assertThat(chip(FreeTopic.WHY_CALL).offer()).isEqualTo(FreeAnswer.Offer.THIRD_ANSWER);
        when(quota.takeNth(any(), any())).thenReturn(Optional.of(4));
        assertThat(chip(FreeTopic.WHY_CALL).offer()).isNull();
    }

    @Test
    void pastTheDaysLimitItSaysSoWithTheCardAndNothingIsRead() {
        when(quota.takeNth(any(), any())).thenReturn(Optional.empty());

        FreeAnswer answer = chip(FreeTopic.PROTEIN);

        assertThat(keys(answer)).containsExactly(FreeCoach.LIMIT_WORDS);
        assertThat(answer.offer()).isEqualTo(FreeAnswer.Offer.DAILY_LIMIT);
        verify(food, never()).today(any());
    }

    @Test
    void aDoctorsMatterIsTheSafeSentenceNotCountedAndNeverACard() {
        when(quota.takeNth(any(), any())).thenReturn(Optional.of(3));

        FreeAnswer answer = coach.answer(ME, "My knee hurts, should I take painkillers before squats?", Optional.empty(), Optional.empty());

        assertThat(keys(answer)).containsExactly(FreeCoach.HEALTH_WORDS);
        assertThat(answer.offer()).isNull();
        verify(quota, never()).takeNth(any(), any());
    }

    @Test
    void withoutTheHealthDataConsentNothingIsReadOrCounted() {
        doThrow(new ApiException(ErrorCode.CONSENT_REQUIRED)).when(consent).require(ME, ConsentKind.HEALTH_DATA);

        assertThatThrownBy(() -> chip(FreeTopic.PROTEIN)).isInstanceOf(ApiException.class);
        verify(quota, never()).takeNth(any(), any());
    }

    @Test
    void aLineWithANumberTheReadsDoNotHoldIsNotShown() {
        List<FreeAnswer.Line> lines = List.of(FreeAnswer.Line.counted("coach.free.protein.target", "grams", 150),
                FreeAnswer.Line.counted("coach.free.protein.target", "grams", 151), FreeAnswer.Line.weighed("coach.free.weight.down", "change", 0.4),
                FreeAnswer.Line.of("coach.chip.weighIn"));

        assertThat(FreeCoach.checked(lines, List.of(new BigDecimal("150"), new BigDecimal("-0.4")))).extracting(line -> line.numbers().values().stream()
                .findFirst().orElse(line.weights().values().stream().findFirst().orElse(BigDecimal.ZERO))).containsExactly(new BigDecimal("150"),
                        new BigDecimal("0.4"), BigDecimal.ZERO);
    }

    @Test
    void everyNumberOfEveryAnswerIsOneTheReadsHold() {
        when(food.today(any())).thenReturn(Optional.of(new FoodDay.Today(2200, 900, 1300, 150, 62, 88)));
        when(weight.now(any())).thenReturn(Optional.of(new WeeklyWeight.Trend(new BigDecimal("82.4"), new BigDecimal("0.2"))));
        when(training.today(any())).thenReturn(Optional.of(List.of(move("squat"))));
        when(training.strength(any())).thenReturn(new TrainingReads.Strength(1, 4));
        when(calls.stepsPerDay(any())).thenReturn(Optional.of(9000));
        List<BigDecimal> held = List.of(2200, 900, 1300, 150, 62, 88, 4, 2, 5, 3, 7, 1, 9000).stream().map(BigDecimal::valueOf)
                .collect(java.util.stream.Collectors.toCollection(java.util.ArrayList::new));
        held.addAll(List.of(new BigDecimal("82.4"), new BigDecimal("0.2")));

        for (FreeTopic topic : FreeTopic.values()) {
            FreeAnswer answer = chip(topic);
            answer.lines().forEach(line -> java.util.stream.Stream.concat(line.numbers().values().stream(), line.weights().values().stream())
                    .forEach(number -> assertThat(held).as(topic + " " + line.key()).anyMatch(fact -> fact.compareTo(number.abs()) == 0)));
            assertThat(answer.lines()).as(topic.name()).isNotEmpty().hasSizeLessThanOrEqualTo(8);
        }
    }

    @Test
    void everyKeyAnAnswerCanSayIsInBothCopyFiles() throws Exception {
        when(food.today(any())).thenReturn(Optional.of(new FoodDay.Today(2200, 900, 1300, 150, 62, 88)));
        when(weight.now(any())).thenReturn(Optional.of(new WeeklyWeight.Trend(new BigDecimal("82.4"), new BigDecimal("0"))));
        when(training.today(any())).thenReturn(Optional.empty());
        when(calls.stepsPerDay(any())).thenReturn(Optional.of(9000));
        Map<?, ?> en = JsonMapper.builder().build().readValue(Files.readString(Path.of("../data/copy/en.json")), Map.class);
        Map<?, ?> tr = JsonMapper.builder().build().readValue(Files.readString(Path.of("../data/copy/tr.json")), Map.class);

        for (FreeTopic topic : FreeTopic.values()) {
            for (FreeAnswer.Line line : chip(topic).lines()) {
                assertThat(at(en, line.key())).as("en " + line.key()).isInstanceOf(String.class);
                assertThat(at(tr, line.key())).as("tr " + line.key()).isInstanceOf(String.class);
            }
        }
        for (FreeAnswer.Offer offer : FreeAnswer.Offer.values()) {
            String key = "coach.free.offer." + offer.name().toLowerCase(java.util.Locale.ROOT);
            assertThat(at(en, key + ".title")).as(key).isInstanceOf(String.class);
            assertThat(at(tr, key + ".body")).as(key).isInstanceOf(String.class);
        }
        Arrays.stream(FreeTopic.values()).filter(FreeTopic::chip).forEach(topic -> assertThat(at(en, "coach.free.chip." + topic.name().toLowerCase(java.util.Locale.ROOT)))
                .as(topic.name()).isInstanceOf(String.class));
    }

    @Test
    void theRuleBasedCoachHasNoWayToTheModel() {
        // ADR-279 #1: nothing that asks, counts the cost of or loops over the model is given to it.
        List<Class<?>> modelsWay = List.of(CoachModel.class, LanguageModel.class, ToolLoop.class, CoachSpend.class, CoachTools.class, Explanation.class,
                CoachConversation.class);
        for (Constructor<?> constructor : FreeCoach.class.getDeclaredConstructors()) {
            assertThat(constructor.getParameterTypes()).doesNotContainAnyElementsOf(modelsWay);
        }
        assertThat(Arrays.stream(FreeCoach.class.getDeclaredFields()).map(java.lang.reflect.Field::getType)).doesNotContainAnyElementsOf(modelsWay);
    }

    private static TrainingReads.PlannedMove move(String id) {
        return new TrainingReads.PlannedMove(id, 3, 6, 10, 2, null, null, List.of());
    }

    @SuppressWarnings("unchecked")
    private static Object at(Map<?, ?> copy, String key) {
        Object node = copy;
        for (String part : key.split("\\.")) {
            node = node instanceof Map<?, ?> map ? ((Map<String, Object>) map).get(part) : null;
        }
        return node;
    }
}
