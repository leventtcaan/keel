package app.keel.coach;

import com.fasterxml.jackson.annotation.JsonIgnore;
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

    /** A food of a meal draft as ItemRequest sends it, with its name to show (contract CoachDraftItem). */
    record Item(String foodId, String name, Amount amount) {
    }

    record Amount(BigDecimal quantity, String unit) {
    }

    record Range(int low, int high) {
    }
}
