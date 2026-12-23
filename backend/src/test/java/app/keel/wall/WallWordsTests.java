package app.keel.wall;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Every sentence the wall can hold is read here (ADR-282 #2, #3): all combinations of the patterns and the words, in both
 * languages. Nobody moderates the wall, so this is what makes a line safe to show.
 */
class WallWordsTests {

    private static final Locale TR = Locale.of("tr");
    /** A line is one glance during a rest, on one or two rows of a small phone. */
    private static final int LONGEST = 48;
    /** Cheering, orders to push on, bodies, amounts of food, pain: never on the wall (ADR-282 #3). */
    private static final Pattern NOT_COMPANY_EN = Pattern.compile(
            "(?i)\\b(you('ve)? (can|got)|keep going|push|never (quit|stop)|no (pain|excuses)|come on|let's go|beast|stronger|weak|fat|thin|skinny|weight|kg|"
                    + "calorie|diet|pain|hurt|skip|one more|don't stop|ugly|loser)\\b");
    private static final Pattern NOT_COMPANY_TR = Pattern.compile(
            "(?iu)yaparsın|başarırsın|hadi|devam et|pes etme|durma|bahane|güçlüsün|zayıf|şişman|yağ|kilo|kalori|diyet|acı|ağrı|atla|bir tane daha|çirkin");

    private final WallWords words = new WallWords();

    @Test
    void everyCombinationIsShortWholeAndUniqueInBothLanguages() {
        for (Locale language : WallWords.LANGUAGES) {
            List<String> all = everyLine(language);
            assertThat(all).hasSizeGreaterThan(150).doesNotHaveDuplicates();
            assertThat(all).allSatisfy(line -> assertThat(line).hasSizeLessThanOrEqualTo(LONGEST).doesNotContain("{", "}", "  ", "—", "–")
                    .matches("^\\p{Lu}.*[.!?1]$|^\\p{Lu}.*\\.$"));
        }
    }

    @Test
    void noCombinationSaysWhatTheAppMayNeverSay() throws IOException {
        // U4, U6, U7: the same lists the app's own copy is held to; the Turkish patterns are Unicode ones (their file says so).
        assertNoneForbidden("forbidden-phrases.json", Locale.ENGLISH, Pattern.CASE_INSENSITIVE);
        assertNoneForbidden("forbidden-phrases.tr.json", TR, Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    }

    @Test
    void noCombinationCheersCommandsOrSpeaksOfABody() {
        assertThat(everyLine(Locale.ENGLISH)).noneMatch(line -> NOT_COMPANY_EN.matcher(line).find());
        assertThat(everyLine(TR)).noneMatch(line -> NOT_COMPANY_TR.matcher(line).find());
    }

    @Test
    void aLineIsWrittenInTheReadersLanguage() {
        assertThat(words.write("score", "warm_up", Locale.ENGLISH)).contains("Me: 0. The warm-up: 1.");
        // The Turkish capital of ı is I and of i is İ: the reader's language decides, not the server's.
        assertThat(words.write("score", "warm_up", TR)).contains("Ben: 0. Isınma: 1.");
        assertThat(words.write("it_was", "warm_up", TR)).contains("Yapan belli: ısınma.");
        assertThat(words.write("alone", null, TR)).contains("Tek geldim. Tek değilmişim.");
    }

    @Test
    void anIdTheFileDoesNotHaveIsNoLine() {
        assertThat(words.write("shout", null, TR)).isEmpty();
        assertThat(words.write("score", "someone", TR)).isEmpty();
        assertThat(words.write("score", null, TR)).isEmpty();
    }

    @Test
    void aNewLineTakesAWordExactlyWhereThePatternHasAPlaceForOne() {
        assertThat(words.allows("score", "monday")).isTrue();
        assertThat(words.allows("alone", null)).isTrue();
        assertThat(words.allows("score", null)).isFalse();
        assertThat(words.allows("alone", "monday")).isFalse();
        assertThat(words.allows("score", "someone")).isFalse();
        assertThat(words.allows("shout", null)).isFalse();
    }

    @Test
    void theReadersFirstLanguageWeHaveOrEnglish() {
        assertThat(WallWords.language(List.of(Locale.forLanguageTag("tr-TR"), Locale.US))).isEqualTo(TR);
        assertThat(WallWords.language(List.of(Locale.GERMANY, TR))).isEqualTo(TR);
        assertThat(WallWords.language(List.of(Locale.GERMANY))).isEqualTo(Locale.ENGLISH);
        assertThat(WallWords.language(List.of())).isEqualTo(Locale.ENGLISH);
    }

    @Test
    void bothLanguagesOfAPatternAgreeOnWhetherItTakesAWord() {
        assertThat(words.patterns()).allSatisfy(entry -> assertThat(entry.in(TR).toLowerCase(Locale.ROOT).contains("{word}")).as(entry.id())
                .isEqualTo(entry.takesWord()));
    }

    private List<String> everyLine(Locale language) {
        List<String> lines = new ArrayList<>();
        for (WallWords.Entry pattern : words.patterns()) {
            if (!pattern.takesWord()) {
                lines.add(words.write(pattern.id(), null, language).orElseThrow());
                continue;
            }
            for (WallWords.Entry word : words.words()) {
                lines.add(words.write(pattern.id(), word.id(), language).orElseThrow());
            }
        }
        return lines;
    }

    private void assertNoneForbidden(String file, Locale language, int flags) throws IOException {
        JsonNode root = JsonMapper.builder().build().readTree(Files.readString(Path.of("../data/copy/" + file)));
        List<String> lines = everyLine(language);
        int rules = 0;
        for (JsonNode rule : root.get("rules")) {
            Pattern pattern = Pattern.compile(rule.get("pattern").asString(), flags);
            assertThat(lines).as(rule.get("id").asString()).noneMatch(line -> pattern.matcher(line).find());
            rules++;
        }
        assertThat(rules).isPositive();
    }
}
