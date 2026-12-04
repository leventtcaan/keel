package app.keel.coach;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * What the coach prepared for the person to save with one tap (ADR-277 #3, #8; contract CoachDraft): the body the app's own form
 * sends, checked on the server and kept nowhere. The phone adds the clientId and the time when the person taps Save.
 */
interface CoachDraft {

    String kind();

    /** Whether it enters data (a meal, a weigh-in, sets, cardio): on a pushback the only drafts there are (ADR-277 #7, U2). */
    @JsonIgnore
    boolean entersData();

    /** A meal for POST /v1/meals (contract CoachMealDraft): the database's foods, the energy and protein the database's ranges (U1, U5). */
    record Meal(String kind, UUID id, String slot, List<Item> items, Range kcal, Range proteinG) implements CoachDraft {

        static final String KIND = "MEAL";

        public Meal {
            items = List.copyOf(items);
        }

        Meal(String slot, List<Item> items, Range kcal, Range proteinG) {
            this(KIND, UUID.randomUUID(), slot, items, kcal, proteinG);
        }

        @Override
        public boolean entersData() {
            return true;
        }
    }

    /**
     * A meal to choose on the meal screen (K-1484, contract CoachMealPickDraft): the foods were found but an amount or a food is not sure
     * — a measure the food does not have, no number the person wrote, two foods alike — so nothing is saved from it and no energy is told;
     * the person picks the food and the amount there. Never a gram of the model's.
     */
    record MealPick(String kind, UUID id, String slot, List<PickItem> items) implements CoachDraft {

        static final String KIND = "MEAL_PICK";

        public MealPick {
            items = List.copyOf(items);
        }

        MealPick(String slot, List<PickItem> items) {
            this(KIND, UUID.randomUUID(), slot, items);
        }

        @Override
        public boolean entersData() {
            return true;
        }
    }

    /**
     * A weigh-in for POST /v1/weigh-ins, MANUAL (K-1481, contract CoachWeighInDraft): the weight the person wrote, in their unit when they
     * wrote one (kg or lb); none: the phone reads it in its own units.
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record WeighIn(String kind, UUID id, BigDecimal weight, String unit) implements CoachDraft {

        static final String KIND = "WEIGH_IN";

        WeighIn(BigDecimal weight, String unit) {
            this(KIND, UUID.randomUUID(), weight, unit);
        }

        @Override
        public boolean entersData() {
            return true;
        }
    }

    /**
     * Sets of one move for today's workout, POST /v1/workouts/{id}/sets (K-1481, contract CoachSetsDraft): the move the person named, sure,
     * and each set the load and reps they wrote, in the unit they wrote (none: the phone's own). The phone opens or continues today's workout.
     */
    record Sets(String kind, UUID id, String exerciseId, String setType, List<SetLine> sets) implements CoachDraft {

        static final String KIND = "SETS";

        public Sets {
            sets = List.copyOf(sets);
        }

        Sets(String exerciseId, String setType, List<SetLine> sets) {
            this(KIND, UUID.randomUUID(), exerciseId, setType, sets);
        }

        @Override
        public boolean entersData() {
            return true;
        }
    }

    /**
     * Sets whose move the person picks (K-1481, contract CoachSetsPickDraft): the numbers are theirs and checked, but their words hold more
     * than one move ("bench"); the moves found, today's first. Picked, it is the sets draft of that move.
     */
    record SetsPick(String kind, UUID id, String exercise, List<String> candidates, String setType, List<SetLine> sets) implements CoachDraft {

        static final String KIND = "SETS_PICK";

        public SetsPick {
            candidates = List.copyOf(candidates);
            sets = List.copyOf(sets);
        }

        SetsPick(String exercise, List<String> candidates, String setType, List<SetLine> sets) {
            this(KIND, UUID.randomUUID(), exercise, candidates, setType, sets);
        }

        @Override
        public boolean entersData() {
            return true;
        }
    }

    /** A set as the person wrote it: the load, its unit when they wrote one, the reps. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record SetLine(BigDecimal load, String unit, int reps) {
    }

    /**
     * Today's swap of a planned move, POST /v1/program/swap scope TODAY (K-1481, contract CoachSwapDraft): {@code to} one of the move's swap
     * options today. Not data the engine reads: no draft on a pushback (ADR-277 #7).
     */
    record Swap(String kind, UUID id, UUID programDayId, String exerciseId, String to) implements CoachDraft {

        static final String KIND = "SWAP";

        Swap(UUID programDayId, String exerciseId, String to) {
            this(KIND, UUID.randomUUID(), programDayId, exerciseId, to);
        }

        @Override
        public boolean entersData() {
            return false;
        }
    }

    /** A cardio session for POST /v1/cardio-sessions, MANUAL, no energy (K-1481, contract CoachCardioDraft): today, the person's minutes. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Cardio(String kind, UUID id, java.time.LocalDate day, int minutes, String cardioKind) implements CoachDraft {

        static final String KIND = "CARDIO";

        Cardio(java.time.LocalDate day, int minutes, String cardioKind) {
            this(KIND, UUID.randomUUID(), day, minutes, cardioKind);
        }

        @Override
        public boolean entersData() {
            return true;
        }
    }

    /**
     * A memory for POST /v1/coach/memory (K-1481, contract CoachMemoryDraft): a piece of the person's own sentence of this turn, word
     * for word, that CoachMemory would keep. Not data the engine reads: no draft on a pushback (ADR-277 #7).
     */
    record Memory(String kind, UUID id, String text) implements CoachDraft {

        static final String KIND = "MEMORY";

        Memory(String text) {
            this(KIND, UUID.randomUUID(), text);
        }

        @Override
        public boolean entersData() {
            return false;
        }
    }

    /**
     * A food of a meal to choose (contract CoachPickItem): the person's words, the database's foods for them (the first picked when
     * {@code confident}), and the amount only when the food is sure, the number the person's and the measure one of the food's.
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record PickItem(String food, Amount amount, boolean confident, List<Food> candidates) {

        public PickItem {
            candidates = List.copyOf(candidates);
        }
    }

    /** A food of the database (contract FoodMatch). */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Food(String id, String name, String brand) {
    }

    /** A food of a meal draft as ItemRequest sends it, with its name to show (contract CoachDraftItem). */
    record Item(String foodId, String name, Amount amount) {
    }

    record Amount(BigDecimal quantity, String unit) {
    }

    record Range(int low, int high) {
    }
}
