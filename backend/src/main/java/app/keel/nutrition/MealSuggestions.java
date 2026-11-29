package app.keel.nutrition;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * What the day can still hold (K-507, Ö-17: not a number left — what to eat): the foods the user eats, from their own
 * meals, each in the amount they usually have — the most eaten first, then the most recent. They are the user's own
 * foods, so none is held back (the foods to avoid went, ADR-130). Pure: the meals come in; the server estimates each from the
 * database (U1) and keeps those that fit.
 */
final class MealSuggestions {

    /** A food the user eats: in the amount they have most often (the latest on a tie), how many times, when last. */
    record Usual(String foodId, String name, FoodEstimator.Amount amount, int times, Instant last) {
    }

    private record Seen(FoodEstimator.EstimatedItem item, Instant at) {
    }

    /** A food the user ate lately (K-1025): in the amount of its last time, and when. */
    record Recent(String foodId, String name, FoodEstimator.Amount amount, Instant last) {
    }

    /**
     * The foods the user ate lately, each once, freshest first (K-1025).
     * With a slot, the foods last had in that slot come first, in the amount of that time and freshest of those, then the rest
     * by their latest time: the list is not short because of the slot.
     */
    static List<Recent> recent(List<MealStore.Meal> meals, Optional<MealStore.Slot> slot) {
        Map<String, Seen> latest = new LinkedHashMap<>();
        Map<String, Seen> latestInSlot = new LinkedHashMap<>();
        for (MealStore.Meal meal : meals) {
            for (FoodEstimator.EstimatedItem item : meal.items()) {
                // A quick add has no food behind it: nothing to offer again.
                if (FoodEstimator.QUICK.equals(item.foodId())) {
                    continue;
                }
                Seen seen = new Seen(item, meal.eatenAt());
                latest.merge(item.foodId(), seen, MealSuggestions::fresher);
                if (slot.isPresent() && meal.slot() == slot.get()) {
                    latestInSlot.merge(item.foodId(), seen, MealSuggestions::fresher);
                }
            }
        }
        Comparator<Seen> freshestFirst = Comparator.comparing(Seen::at, Comparator.reverseOrder()).thenComparing(seen -> seen.item().foodId());
        List<Seen> ordered = new ArrayList<>(latestInSlot.values().stream().sorted(freshestFirst).toList());
        latest.entrySet().stream().filter(food -> !latestInSlot.containsKey(food.getKey())).map(Map.Entry::getValue).sorted(freshestFirst)
                .forEach(ordered::add);
        return ordered.stream().map(seen -> new Recent(seen.item().foodId(), seen.item().name(),
                new FoodEstimator.Amount(seen.item().amount().quantity(), seen.item().amount().unit(), FoodEstimator.AmountCertainty.ESTIMATED), seen.at()))
                .toList();
    }

    /** The fresher of two times a food was had; at the same moment (a food twice in a meal), the later item: the last amount. */
    private static Seen fresher(Seen one, Seen other) {
        return other.at().isBefore(one.at()) ? one : other;
    }

    private MealSuggestions() {
    }

    /** The usual foods of every slot. */
    static List<Usual> usual(List<MealStore.Meal> meals) {
        return usual(meals, Optional.empty());
    }

    /**
     * The usual foods of one slot (Evre 7, "Usually at breakfast"): only the meals had in that slot count, so a food has the amount and
     * the times it had there. A slot nobody ate in has none (unlike {@link #recent}, nothing falls back to the other slots).
     */
    static List<Usual> usual(List<MealStore.Meal> meals, Optional<MealStore.Slot> slot) {
        Map<String, List<Seen>> byFood = new LinkedHashMap<>();
        for (MealStore.Meal meal : meals) {
            if (slot.isPresent() && meal.slot() != slot.get()) {
                continue;
            }
            for (FoodEstimator.EstimatedItem item : meal.items()) {
                // A quick add has no food behind it: nothing to offer again.
                if (FoodEstimator.QUICK.equals(item.foodId())) {
                    continue;
                }
                byFood.computeIfAbsent(item.foodId(), id -> new ArrayList<>()).add(new Seen(item, meal.eatenAt()));
            }
        }
        return byFood.values().stream().map(MealSuggestions::usualOf)
                .sorted(Comparator.comparingInt(Usual::times).reversed().thenComparing(Usual::last, Comparator.reverseOrder())).toList();
    }

    /** One food's usual amount: the quantity and unit had most often, the latest of them on a tie; always as estimated. */
    private static Usual usualOf(List<Seen> seen) {
        Map<String, List<Seen>> byAmount = new LinkedHashMap<>();
        for (Seen one : seen) {
            byAmount.computeIfAbsent(one.item().amount().quantity().stripTrailingZeros().toPlainString() + " "
                    + one.item().amount().unit().toLowerCase(Locale.ROOT), key -> new ArrayList<>()).add(one);
        }
        List<Seen> most = byAmount.values().stream().max(Comparator.<List<Seen>>comparingInt(List::size)
                .thenComparing(same -> same.stream().map(Seen::at).max(Comparator.naturalOrder()).orElseThrow())).orElseThrow();
        Seen latest = most.stream().max(Comparator.comparing(Seen::at)).orElseThrow();
        FoodEstimator.Amount amount = new FoodEstimator.Amount(latest.item().amount().quantity(), latest.item().amount().unit(),
                FoodEstimator.AmountCertainty.ESTIMATED);
        Instant last = seen.stream().map(Seen::at).max(Comparator.naturalOrder()).orElseThrow();
        return new Usual(latest.item().foodId(), latest.item().name(), amount, seen.size(), last);
    }

    /**
     * Whether a food fits what is likely left: even its high end within the middle of what is left (U5 — the eaten range
     * is a range too). Nothing left, nothing fits: a day past its target offers nothing, and says nothing of it (U7).
     */
    static boolean fits(FoodRanges.Range kcal, DayBudget.Balance left) {
        int likelyLeft = Math.floorDiv(left.low() + left.high(), 2);
        return likelyLeft > 0 && kcal.high() <= likelyLeft;
    }
}
