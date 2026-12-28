package app.keel.training;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.engine.RepositoryParameters;
import app.keel.engine.Sex;
import java.io.IOException;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.List;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** The first workout before there is an account (K-1582): the generator's own day, on the first training day from today. */
class ProgramPreviewsTests {

    /** A Wednesday. */
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 30);
    private static ExerciseCatalog catalog;
    private static ProgramTemplates templates;
    private static ProgramPreviews previews;

    @BeforeAll
    static void load() throws IOException {
        catalog = ExerciseCatalogTestData.catalog();
        templates = ProgramTemplates.of(ProgramTemplateTests.files(), catalog);
        previews = new ProgramPreviews(templates, catalog, RepositoryParameters.set());
    }

    @Test
    void theFirstWorkoutIsTheGeneratorsDayForEveryNumberOfDays() {
        for (int count = 1; count <= 7; count++) {
            EnumSet<DayOfWeek> days = EnumSet.copyOf(Arrays.asList(DayOfWeek.values()).subList(0, count));

            ProgramPreviews.Workout first = previews.firstWorkout(days, null, Sex.FEMALE, TODAY);

            ProgramGenerator.PlannedDay generated = ProgramGenerator.generate(days, templates, catalog, RepositoryParameters.forSex(Sex.FEMALE)).stream()
                    .filter(day -> day.weekday() == first.date().getDayOfWeek()).findFirst().orElseThrow();
            assertThat(first.nameKey()).as("%d days", count).isEqualTo(generated.nameKey());
            assertThat(first.exercises()).isEqualTo(generated.exercises().stream()
                    .map(move -> new ProgramPreviews.Move(move.exerciseId(), move.sets(), move.reps(), move.targetRir())).toList());
        }
    }

    @Test
    void todayCountsAndAWeekdayGoneByIsNextWeeks() {
        assertThat(previews.firstWorkout(EnumSet.of(DayOfWeek.WEDNESDAY, DayOfWeek.FRIDAY), null, Sex.MALE, TODAY).date()).isEqualTo(TODAY);
        assertThat(previews.firstWorkout(EnumSet.of(DayOfWeek.TUESDAY), null, Sex.MALE, TODAY).date()).isEqualTo(TODAY.plusDays(6));
    }

    @Test
    void aProgramNeedsAtLeastOneDayEachOnce() {
        assertThat(previews.canPlan(List.of(DayOfWeek.MONDAY))).isTrue();
        assertThat(previews.canPlan(List.of())).isFalse();
        assertThat(previews.canPlan(List.of(DayOfWeek.MONDAY, DayOfWeek.MONDAY))).isFalse();
        assertThat(previews.canPlan(Arrays.asList(DayOfWeek.MONDAY, null))).isFalse();
    }

    @Test
    void theEquipmentIsTheProgramsToo() {
        ProgramPreviews withKits = new ProgramPreviews(templates.withKits(catalog, RepositoryParameters.forSex(Sex.MALE)), catalog, RepositoryParameters.set());

        assertThat(withKits.firstWorkout(EnumSet.of(DayOfWeek.WEDNESDAY), ProgramEquipment.DUMBBELLS, Sex.MALE, TODAY).exercises())
                .extracting(ProgramPreviews.Move::exerciseId)
                .containsExactly("goblet_squat", "push_up", "dumbbell_row", "dumbbell_romanian_deadlift", "dumbbell_shoulder_press");
    }
}
