package app.keel.nutrition;

import app.keel.profile.ProfileFacts;
import app.keel.profile.Profiles;
import app.keel.shared.AccountId;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Optional;
import org.springframework.stereotype.Service;

/**
 * Today's food budget for another module (ADR-277 #4, #10: the coach's get_food_day): what GET /v1/days/{day}/budget answers for the
 * person's today, the same consent and the same reading, said as the food page says it — single numbers, each range's middle
 * (ADR-090 #5, U5: the ranges stay what is stored). No target yet: none.
 */
@Service
public class FoodDay {

    /** The day's targets, what was eaten and what is left, in kcal and protein grams; left is negative past the target (U7). */
    public record Today(int targetKcal, int eatenKcal, int leftKcal, int targetProteinG, int eatenProteinG, int leftProteinG) {
    }

    private final MealController meals;
    private final Profiles profiles;
    private final Clock clock;

    FoodDay(MealController meals, Profiles profiles, Clock clock) {
        this.meals = meals;
        this.profiles = profiles;
        this.clock = clock;
    }

    public Optional<Today> today(AccountId account) {
        LocalDate day = LocalDate.now(clock.withZone(profiles.of(account).map(ProfileFacts::timeZone).orElse(ZoneOffset.UTC)));
        try {
            return Optional.of(of(meals.budget(account, day)));
        } catch (ApiException noTarget) {
            if (noTarget.code() == ErrorCode.NOT_FOUND) {
                return Optional.empty();
            }
            throw noTarget;
        }
    }

    static Today of(MealController.Budget budget) {
        return new Today(budget.targetKcal(), middle(budget.eaten().kcal().low(), budget.eaten().kcal().high()),
                middle(budget.left().kcal().low(), budget.left().kcal().high()), budget.targetProteinG(),
                middle(budget.eaten().proteinG().low(), budget.eaten().proteinG().high()),
                middle(budget.left().proteinG().low(), budget.left().proteinG().high()));
    }

    /** The single number of a range, as the phone rounds it (food/single.ts: half up). */
    private static int middle(int low, int high) {
        return (int) Math.round((low + high) / 2.0);
    }
}
