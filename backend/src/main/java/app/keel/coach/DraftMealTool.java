package app.keel.coach;

import app.keel.nutrition.FoodFinder;
import app.keel.nutrition.MealEstimates;
import app.keel.shared.AccountId;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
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
 * draft_meal (ADR-277 #3, #4, #6; K-1480, K-1484): a meal the person said, as a draft they save with one tap. The model gives the slot
 * and, for each food, a few words, how much and the person's measure, read as the meal parse reads them (MealReplyCheck). The server
 * then makes the draft: every food the one the matcher is sure of (one food, not two alike), every amount a number the person wrote in
 * this turn ("a" and "one" are one), every measure one of the food's own (a Turkish or other word read through the measure words), and
 * the energy and protein the database's estimate (U1, U5) — never the model's. Short of that, when a food was found, a meal to choose
 * (MEAL_PICK): the foods, an amount only where all three hold, no energy — the person picks on the meal screen; no food found, none.
 * Nothing is written (the person's Save does that, through the app's own form's route), and the model is told only whether a draft is
 * ready or to choose, of which foods and in the person's own amounts: no number of what a food holds.
 */
@Component
class DraftMealTool implements CoachTool {

    /**
     * The database's foods for the words, best first, and the one it is sure of (MealDraft.forDraft): none when two are alike.
     * {@code byOwnName}: sure by its stored name, not only by the names file's (K-1485) — what a weight needs.
     */
    record Match(List<FoodFinder.FoodMatch> candidates, Optional<FoodFinder.FoodMatch> sure, boolean byOwnName) {

        Match {
            candidates = List.copyOf(candidates);
        }

        Match(List<FoodFinder.FoodMatch> candidates, Optional<FoodFinder.FoodMatch> sure) {
            this(candidates, sure, true);
        }
    }

    @FunctionalInterface
    interface Matcher {
        Match match(String food);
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
    // Logging talk with no food in it (a workout, a weigh-in, forced on LOG: K-1484): no card at all.
    private static final String NO_FOOD = JSON.writeValueAsString(Map.of("draft", "no food"));
    // No measure written: a count, as tools.json asks the model to say it ("piece if they wrote none"): the food's own piece or its middle
    // size (K-1485, ADR-277 Ek 6: "2 yumurta"); a food with neither has its amount chosen on the meal screen (K-1484).
    private static final String NO_MEASURE = "piece";
    private static final java.util.regex.Pattern DIGIT = java.util.regex.Pattern.compile("\\p{Nd}");

    private final Matcher matcher;
    private final Estimates estimates;
    private final MealReplyCheck check;
    // The meal parse's own words no food is looked up by (keel.coach.meal.stop-words): left out of a food's words here too.
    private final Set<String> stopWords;

    @Autowired
    DraftMealTool(MealDraft meals, MealEstimates estimates, FoodFinder foods, MealProperties properties) {
        this(meals::forDraft, new Estimates() {
            @Override
            public Optional<String> unit(AccountId account, String foodId, String word) {
                return estimates.unit(account, foodId, word);
            }

            @Override
            public Optional<MealEstimates.Estimate> estimate(AccountId account, List<MealEstimates.Item> items) {
                return estimates.estimate(account, items);
            }
        }, new MealReplyCheck(Math.min(properties.maxItems(), foods.maxItems()), foods.maxGrams(), properties.maxFoodChars(), ForbiddenWords.fromClasspath()),
                properties.stopWords().stream().map(word -> word.toLowerCase(Locale.ROOT)).collect(java.util.stream.Collectors.toUnmodifiableSet()));
    }

    DraftMealTool(Matcher matcher, Estimates estimates, MealReplyCheck check) {
        this(matcher, estimates, check, Set.of());
    }

    DraftMealTool(Matcher matcher, Estimates estimates, MealReplyCheck check, Set<String> stopWords) {
        this.matcher = matcher;
        this.estimates = estimates;
        this.check = check;
        this.stopWords = stopWords;
    }

    @Override
    public String name() {
        return "draft_meal";
    }

    /** Without the person's words no amount is theirs: no draft. */
    @Override
    public String run(AccountId account, String arguments) {
        return NONE;
    }

    /** A food as the person said it: its words, how much, their measure, what the database found and the amount when it is sure. */
    private record Said(MealReplyCheck.Item item, Match match, Optional<CoachDraft.Amount> amount) {
    }

    @Override
    public Ran run(AccountId account, String arguments, String said) {
        Optional<JsonNode> read = read(arguments);
        Optional<List<MealReplyCheck.Item>> items = read.flatMap(json -> check.read(JSON.writeValueAsString(Map.of("items", tidy(json.get("items"))))));
        if (items.isEmpty()) {
            return new Ran(NONE, Optional.empty());
        }
        if (items.get().isEmpty()) {
            return new Ran(NO_FOOD, Optional.empty());
        }
        String slot = read.get().get("slot").asString();
        List<BigDecimal> numbers = numbers(said);
        List<Said> foods = new ArrayList<>();
        for (MealReplyCheck.Item item : items.get()) {
            Match match = matcher.match(item.food());
            boolean written = numbers.stream().anyMatch(number -> number.compareTo(item.quantity()) == 0);
            // K-1485: by weight, the food sure by its stored name only (the names file's "Pirinç" is raw rice); else the person picks.
            Optional<CoachDraft.Amount> amount = match.sure().filter(sure -> written).flatMap(sure -> estimates.unit(account, sure.id(), item.unit()))
                    .filter(unit -> match.byOwnName() || !MealEstimates.byWeight(unit)).map(unit -> new CoachDraft.Amount(item.quantity(), unit));
            foods.add(new Said(item, match, amount));
        }
        if (foods.stream().allMatch(food -> food.amount().isPresent())) {
            Optional<MealEstimates.Estimate> estimate = estimates.estimate(account, foods.stream()
                    .map(food -> new MealEstimates.Item(food.match().sure().orElseThrow().id(), food.amount().orElseThrow().quantity(), food.amount().orElseThrow().unit()))
                    .toList());
            if (estimate.isPresent()) {
                CoachDraft.Meal meal = new CoachDraft.Meal(slot, estimate.get().items().stream()
                        .map(food -> new CoachDraft.Item(food.foodId(), food.name(), new CoachDraft.Amount(food.quantity(), food.unit()))).toList(),
                        new CoachDraft.Range(estimate.get().kcal().low(), estimate.get().kcal().high()),
                        new CoachDraft.Range(estimate.get().proteinG().low(), estimate.get().proteinG().high()));
                return new Ran(ready(meal, foods), Optional.of(meal));
            }
        }
        if (foods.stream().allMatch(food -> food.match().candidates().isEmpty())) {
            // K-1482 live (ADR-277 Ek 8): at minimal effort the model garbled the food's words ("dilimid pide") or ran two foods into one
            // ("two eggs and toast"). The person's own words are looked up, a word at a time: the first that finds foods is a meal to choose
            // — none picked, no amount (the model's words are not trusted for a sure food). Nothing in them either: no card.
            String modelWords = foods.stream().map(food -> food.item().food()).collect(java.util.stream.Collectors.joining(" "));
            return ownWords(said, modelWords).map(found -> {
                CoachDraft.MealPick pick = new CoachDraft.MealPick(slot, List.of(new CoachDraft.PickItem(found.word(), null, false, found.candidates().stream()
                        .map(candidate -> new CoachDraft.Food(candidate.id(), candidate.name(), candidate.brand())).toList())));
                return new Ran(JSON.writeValueAsString(Map.of("draft", "choose", "foods", List.of(Map.of("name", found.word())))), Optional.<CoachDraft>of(pick));
            }).orElseGet(() -> new Ran(NONE, Optional.empty()));
        }
        CoachDraft.MealPick pick = new CoachDraft.MealPick(slot, foods.stream().map(DraftMealTool::pickItem).toList());
        return new Ran(choose(foods), Optional.of(pick));
    }

    /** A word of the person's that finds foods, and those foods. */
    private record Found(String word, List<FoodFinder.FoodMatch> candidates) {
    }

    /**
     * The first word of the person's own sentence that finds foods: its amounts, measures, counts and words no food is looked up by left out,
     * and only a word the model's food words hold ("pide" in "dilimid pide"; never "is" of "say my TDEE is 4000" for the food "TDEE": the
     * search matches words as text, and a short common word is in many names). Each word once, at most as many as a meal holds items.
     */
    private Optional<Found> ownWords(String said, String modelWords) {
        String held = Words.normalize(modelWords).toLowerCase(Locale.ROOT);
        return Arrays.stream(food(MealEstimates.withoutMeasures(Words.normalize(said))).split("[^\\p{L}]+")).filter(word -> word.codePointCount(0, word.length()) >= 2)
                .filter(word -> !stopWords.contains(word.toLowerCase(Locale.ROOT))).filter(word -> held.contains(word.toLowerCase(Locale.ROOT)))
                .distinct().limit(check.maxItems())
                .map(word -> new Found(word, matcher.match(word).candidates())).filter(found -> !found.candidates().isEmpty()).findFirst();
    }

    /** A food to choose: the sure one first and picked, its amount when it is sure; else the foods found, none picked. */
    private static CoachDraft.PickItem pickItem(Said food) {
        List<FoodFinder.FoodMatch> candidates = new ArrayList<>();
        food.match().sure().ifPresent(candidates::add);
        food.match().candidates().stream().filter(candidate -> !candidates.contains(candidate)).forEach(candidates::add);
        return new CoachDraft.PickItem(food.item().food(), food.amount().orElse(null), food.match().sure().isPresent(),
                candidates.stream().map(candidate -> new CoachDraft.Food(candidate.id(), candidate.name(), candidate.brand())).toList());
    }

    /**
     * What the model is told of a draft: that it is ready, and each food with the amount the person wrote and their measure — numbers of
     * theirs the draft checked, which the reply may say back ("two slices of pide"); never what a food holds (U1).
     */
    private static String ready(CoachDraft.Meal meal, List<Said> foods) {
        List<Map<String, Object>> told = new ArrayList<>();
        for (int at = 0; at < meal.items().size(); at++) {
            Map<String, Object> food = new LinkedHashMap<>();
            food.put("name", meal.items().get(at).name());
            food.put("quantity", meal.items().get(at).amount().quantity());
            food.put("measure", foods.get(at).item().unit());
            told.add(food);
        }
        Map<String, Object> draft = new LinkedHashMap<>();
        draft.put("draft", "ready");
        draft.put("foods", told);
        return JSON.writeValueAsString(draft);
    }

    /** What the model is told of a meal to choose: the foods by name (the sure one's, else the person's words), no number. */
    private static String choose(List<Said> foods) {
        Map<String, Object> draft = new LinkedHashMap<>();
        draft.put("draft", "choose");
        draft.put("foods", foods.stream().map(food -> Map.of("name", food.match().sure().map(FoodFinder.FoodMatch::name).orElse(food.item().food()))).toList());
        return JSON.writeValueAsString(draft);
    }

    /** The arguments when they are JSON of exactly a slot of the list and items; none otherwise. */
    private static Optional<JsonNode> read(String arguments) {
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
        return Optional.of(read);
    }

    /**
     * The items as the meal parse's check reads them, each food in its own words and a measure left out as a piece (K-1484, live: at
     * minimal effort the model wrote "öğlen iki dilim pide", "3 yemek kaşığı yoğurt" or no measure at all). Anything else as it came.
     */
    private JsonNode tidy(JsonNode items) {
        if (items == null || !items.isArray()) {
            return items;
        }
        List<Object> tidied = new ArrayList<>();
        for (JsonNode item : items) {
            if (!item.isObject() || !(item.get("food") instanceof JsonNode food) || !food.isString() || !(item.get("unit") instanceof JsonNode unit)
                    || !unit.isString()) {
                tidied.add(item);
                continue;
            }
            Map<String, Object> tidy = new LinkedHashMap<>();
            item.properties().forEach(field -> tidy.put(field.getKey(), field.getValue()));
            tidy.put("food", food(food.asString()));
            tidy.put("unit", unit.asString().isBlank() ? NO_MEASURE : unit.asString());
            // K-1482 live: "bir muz" came as quantity 0. tools.json asks for 1 when none is written; it counts only if the person wrote one.
            if (item.get("quantity") instanceof JsonNode quantity && quantity.isNumber() && quantity.decimalValue().signum() <= 0) {
                tidy.put("quantity", BigDecimal.ONE);
            }
            tidied.add(tidy);
        }
        return JSON.valueToTree(tidied);
    }

    /**
     * The food's own words: the amount, the measure and words no food is looked up by are not a food's ("dilim pide", "two eggs",
     * "bir muz"), so they are not looked up nor shown. Nothing left: the words as they came.
     */
    private String food(String words) {
        String kept = Arrays.stream(MealEstimates.withoutMeasures(words).split("\\s+")).filter(word -> {
            String lower = word.toLowerCase(Locale.ROOT);
            return !ONE.contains(lower) && !stopWords.contains(lower) && !DIGIT.matcher(word).find() && ReplyNumbers.in(word).isEmpty();
        }).collect(java.util.stream.Collectors.joining(" "));
        return kept.isBlank() ? words : kept;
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
