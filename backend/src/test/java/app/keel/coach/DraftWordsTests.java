package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalStateException;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

/**
 * The numbers a person wrote for a draft and what they count (K-1481, ADR-277 #6; data/coach/draft-words.json, K2): digits and number
 * words in Turkish and English, the numbers right before a kind's word, the minutes of an hour, and the unit only from the person's
 * own words. Read from the repository's file: no database.
 */
class DraftWordsTests {

    private static final DraftWords WORDS = DraftWords.fromClasspath();

    private static List<BigDecimal> numbers(String... values) {
        return java.util.Arrays.stream(values).map(BigDecimal::new).toList();
    }

    @Test
    void everyNumberThePersonWroteIsWrittenDigitsOrWordsAndAOneIsOne() {
        assertThat(WORDS.isWritten(new BigDecimal("82.4"), "bu sabah 82.4 tarttım")).isTrue();
        assertThat(WORDS.isWritten(new BigDecimal("82.4"), "bu sabah 82,4 tarttım")).isTrue();
        assertThat(WORDS.isWritten(new BigDecimal("82.40"), "82.4 today")).isTrue();
        assertThat(WORDS.isWritten(new BigDecimal("3"), "bench 80x8 üç set")).isTrue();
        assertThat(WORDS.isWritten(BigDecimal.ONE, "bir set squat")).isTrue();
        assertThat(WORDS.isWritten(new BigDecimal("82"), "bu sabah 82.4 tarttım")).as("not a number of theirs").isFalse();
        assertThat(WORDS.isWritten(new BigDecimal("8"), "bench 80x8")).isTrue();
    }

    @Test
    void theNumbersBeforeAKindsWordAreThatKinds() {
        assertThat(WORDS.before("squat 100 kg 5 tekrar", DraftWords.Kind.KG)).isEqualTo(numbers("100"));
        assertThat(WORDS.before("squat 100 kg 5 tekrar", DraftWords.Kind.REPS)).isEqualTo(numbers("5"));
        assertThat(WORDS.before("squat 100kg, beş tekrar, üç set", DraftWords.Kind.REPS)).isEqualTo(numbers("5"));
        assertThat(WORDS.before("squat 100kg, beş tekrar, üç set", DraftWords.Kind.SETS)).isEqualTo(numbers("3"));
        assertThat(WORDS.before("bench 80x8 3 sets", DraftWords.Kind.SETS)).isEqualTo(numbers("3"));
        assertThat(WORDS.before("weighed 181 lb", DraftWords.Kind.LB)).isEqualTo(numbers("181"));
        assertThat(WORDS.before("did twenty five minutes on the bike", DraftWords.Kind.MINUTES)).isEqualTo(numbers("25"));
        assertThat(WORDS.before("bench 80x8", DraftWords.Kind.REPS)).isEmpty();
    }

    @Test
    void minutesAreWrittenAsMinutesOrAsHoursInTheirMinutes() {
        assertThat(WORDS.minutes("30 dk koştum")).isEqualTo(numbers("30"));
        assertThat(WORDS.minutes("30dk koştum")).isEqualTo(numbers("30"));
        assertThat(WORDS.minutes("did 20 minutes on the bike")).isEqualTo(numbers("20"));
        assertThat(WORDS.minutes("yarım saat yürüdüm")).singleElement().satisfies(minutes -> assertThat(minutes).isEqualByComparingTo("30"));
        assertThat(WORDS.minutes("bir saat bisiklet")).singleElement().satisfies(minutes -> assertThat(minutes).isEqualByComparingTo("60"));
        assertThat(WORDS.minutes("walked for an hour")).singleElement().satisfies(minutes -> assertThat(minutes).isEqualByComparingTo("60"));
        assertThat(WORDS.minutes("30 koştum")).as("no duration word: not minutes").isEmpty();
    }

    @Test
    void theUnitIsThePersonsWordWhenOnlyOneIsWritten() {
        assertThat(WORDS.unit("bu sabah 82.4 kilo")).isEqualTo(Optional.of("kg"));
        assertThat(WORDS.unit("weighed 181 lbs")).isEqualTo(Optional.of("lb"));
        assertThat(WORDS.unit("squat 100kg 5 tekrar")).isEqualTo(Optional.of("kg"));
        assertThat(WORDS.unit("bu sabah 82.4 tarttım")).isEmpty();
        assertThat(WORDS.unit("100 kg is 220 lb")).as("both: none").isEmpty();
    }

    @Test
    void aWordOfTwoKindsOrAKindWithoutWordsStopsTheStart() {
        assertThatIllegalStateException().isThrownBy(() -> DraftWords.read("""
                {"kinds": {"kg": ["kg"], "lb": ["kg"], "minutes": ["dk"], "hours": ["saat"], "reps": ["rep"], "sets": ["set"]}, "ones": [], "minutesPerHour": 60}"""));
        assertThatIllegalStateException().isThrownBy(() -> DraftWords.read("""
                {"kinds": {"kg": ["kg"], "lb": ["lb"]}, "ones": [], "minutesPerHour": 60}"""));
        assertThatIllegalStateException().isThrownBy(() -> DraftWords.read("""
                {"kinds": {"kg": ["kg"], "lb": ["lb"], "minutes": ["dk"], "hours": ["saat"], "reps": ["rep"], "sets": ["set"], "miles": ["mi"]}, "ones": [], "minutesPerHour": 60}"""));
    }
}
