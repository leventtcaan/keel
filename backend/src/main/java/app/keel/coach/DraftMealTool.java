package app.keel.coach;

import app.keel.nutrition.FoodFinder;
import app.keel.nutrition.MealEstimates;
import app.keel.shared.AccountId;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * draft_meal (ADR-277 #3, #4, #6; K-1480): a meal the person said, as a draft they save with one tap. The model gives the slot and,
 * for each food, a few words, how much and the person's measure, read as the meal parse reads them (MealReplyCheck). The server then
 * makes the draft or none: every food one the parse's matcher is sure of, every amount a number the person wrote in this turn ("a" and
 * "one" are one), every measure one of the food's own, and the energy and protein the database's estimate (U1, U5) — never the model's.
 * Anything short of that is no draft: the person picks on the meal screen, as today. Nothing is written (the person's Save does that,
 * through the app's own form's route), and the model is told only whether a draft is ready, of which foods and in the person's own
 * amounts: no number of what a food holds.
 */
@Component
class DraftMealTool implements CoachTool {

    /** The food the meal parse's matcher is sure the words name (MealDraft.sure). */
    @FunctionalInterface
    interface Matcher {
        Optional<FoodFinder.FoodMatch> sure(String food);
    }

    /** The database's side (nutrition.MealEstimates): a food's unit for a measure word, and the estimate of the items. */
    interface Estimates {

        Optional<String> unit(AccountId account, String foodId, String word);

        Optional<MealEstimates.Estimate> estimate(AccountId account, List<MealEstimates.Item> items);
    }

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final Set<String> FIELDS = Set.of("slot", "items");
    // Words that are a count of one by themselves: "a slice", "bir dilim" (ReplyNumbers leaves them out, they are articles too often).
    private static final Set<String> ONE = Set.of("a", "an", "one", "bir");
    private static final String NONE = JSON.writeValueAsString(Map.of("draft", "none"));

    private final Matcher matcher;
    private final Estimates estimates;
    private final MealReplyCheck check;

    @Autowired
    DraftMealTool(MealDraft meals, MealEstimates estimates, FoodFinder foods, MealProperties properties) {
        this(meals::sure, new Estimates() {
            @Override
            public Optional<String> unit(AccountId account, String foodId, String word) {
                return estimates.unit(account, foodId, word);
            }

            @Override
            public Optional<MealEstimates.Estimate> estimate(AccountId account, List<MealEstimates.Item> items) {
                return estimates.estimate(account, items);
            }
        }, new MealReplyCheck(Math.min(properties.maxItems(), foods.maxItems()), foods.maxGrams(), properties.maxFoodChars(), ForbiddenWords.fromClasspath()));
    }

    DraftMealTool(Matcher matcher, Estimates estimates, MealReplyCheck check) {
        this.matcher = matcher;
        this.estimates = estimates;
        this.check = check;
    }

    @Override
    public String name() {
        return "draft_meal";
    }

    /** Without the person's words no amount is theirs: no draft. */
    @Override
    public String run(AccountId account, String arguments) {
        return run(account, arguments, "").result();
    }

    @Override
    public Ran run(AccountId account, String arguments, String said) {
        List<String> measures = new ArrayList<>();
        return draft(account, arguments, said, measures).map(meal -> new Ran(ready(meal, measures), Optional.<CoachDraft>of(meal)))
                .orElseGet(() -> new Ran(NONE, Optional.empty()));
    }

    /**
     * What the model is told of a draft: that it is ready, and each food with the amount the person wrote and their measure — numbers of
     * theirs the draft checked, which the reply may say back ("two slices of pide"); never what a food holds (U1).
     */
    private static String ready(CoachDraft.Meal meal, List<String> measures) {
        Map<String, Object> told = new java.util.LinkedHashMap<>();
        told.put("draft", "ready");
        List<Map<String, Object>> foods = new ArrayList<>();
        for (int at = 0; at < meal.items().size(); at++) {
            Map<String, Object> food = new java.util.LinkedHashMap<>();
            food.put("name", meal.items().get(at).name());
            food.put("quantity", meal.items().get(at).amount().quantity());
            food.put("measure", measures.get(at));
            foods.add(food);
        }
        told.put("foods", foods);
        return JSON.writeValueAsString(told);
    }

    /** The draft, or none; {@code measures} gets each item's measure as the person said it, in the items' order. */
    private Optional<CoachDraft.Meal> draft(AccountId account, String arguments, String said, List<String> measures) {
        JsonNode read;
        try {
            read = JSON.readTree(arguments);
        } catch (JacksonException notJson) {
            return Optional.empty();
        }
        if (!read.isObject() || !Set.copyOf(read.propertyNames()).equals(FIELDS) || !read.get("slot").isString()
                || !MealEstimates.isSlot(read.get("slot").asString())) {
            return Optional.empty();
        }
        Optional<List<MealReplyCheck.Item>> items = check.read(JSON.writeValueAsString(Map.of("items", read.get("items"))));
        if (items.isEmpty() || items.get().isEmpty()) {
            return Optional.empty();
        }
        List<BigDecimal> numbers = numbers(said);
        List<MealEstimates.Item> sure = new ArrayList<>();
        for (MealReplyCheck.Item item : items.get()) {
            if (numbers.stream().noneMatch(number -> number.compareTo(item.quantity()) == 0)) {
                return Optional.empty();
            }
            Optional<String> foodId = matcher.sure(item.food()).map(FoodFinder.FoodMatch::id);
            Optional<String> unit = foodId.flatMap(id -> estimates.unit(account, id, item.unit()));
            if (unit.isEmpty()) {
                return Optional.empty();
            }
            sure.add(new MealEstimates.Item(foodId.get(), item.quantity(), unit.get()));
            measures.add(item.unit());
        }
        return estimates.estimate(account, sure).map(estimate -> new CoachDraft.Meal(read.get("slot").asString(),
                estimate.items().stream().map(food -> new CoachDraft.Item(food.foodId(), food.name(), new CoachDraft.Amount(food.quantity(), food.unit())))
                        .toList(), new CoachDraft.Range(estimate.kcal().low(), estimate.kcal().high()),
                new CoachDraft.Range(estimate.proteinG().low(), estimate.proteinG().high())));
    }

    /** The numbers the person wrote, digits or words (ReplyNumbers), and one when a word of theirs is a count of one. */
    private static List<BigDecimal> numbers(String said) {
        List<BigDecimal> numbers = new ArrayList<>(ReplyNumbers.in(said).stream().map(ReplyNumbers.Said::value).toList());
        if (Arrays.stream(Words.normalize(said).toLowerCase(Locale.ROOT).split("[^\\p{L}]+")).anyMatch(ONE::contains)) {
            numbers.add(BigDecimal.ONE);
        }
        return numbers;
    }
}
