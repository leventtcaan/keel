package app.keel.nutrition;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import org.junit.jupiter.api.Test;

/** Today's budget as the coach reads it (ADR-277 #4, #10): the endpoint's reading, each range said as its middle like the food page (ADR-090 #5). */
class FoodDayTests {

    private static FoodRanges.Range range(int low, int high) {
        return new FoodRanges.Range(low, high);
    }

    @Test
    void eachRangeIsItsMiddleAsThePhoneRoundsIt() {
        MealController.Budget budget = new MealController.Budget(LocalDate.of(2026, 12, 4), 2200, 150,
                new FoodRanges.Nutrients(range(901, 1100), range(60, 80), range(0, 0), range(0, 0)),
                new DayBudget.Left(new DayBudget.Balance(1100, 1299), new DayBudget.Balance(70, 90)));

        assertThat(FoodDay.of(budget)).isEqualTo(new FoodDay.Today(2200, 1001, 1200, 150, 70, 80));
    }

    @Test
    void pastTheTargetWhatIsLeftIsNegativeAsTheBudgetSaysIt() {
        MealController.Budget budget = new MealController.Budget(LocalDate.of(2026, 12, 4), 2000, 120,
                new FoodRanges.Nutrients(range(2100, 2300), range(110, 130), range(0, 0), range(0, 0)),
                new DayBudget.Left(new DayBudget.Balance(-300, -100), new DayBudget.Balance(-10, 10)));

        assertThat(FoodDay.of(budget)).isEqualTo(new FoodDay.Today(2000, 2200, -200, 120, 120, 0));
    }
}
