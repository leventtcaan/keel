package app.keel.telemetry;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/**
 * A caught error keeps its shape, never what a person typed (ADR-230 #4, V3; the review of K-1430): an allow list of words
 * and code identifiers in a message, one allowed form of a stack line, an identifier as a name.
 */
class ClientTextTests {

    /** What a person might have typed, each one somewhere in the inputs below; none may come out. */
    private static final List<String> TYPED = List.of("bal", "kaymak", "Çiçek", "balı", "honey", "ada", "example", "Downtown", "82", "4",
            "secret", "tavuk", "göğüs", "Landmine");

    @Test
    void aCommonMessageKeepsItsWordsAndItsCode() {
        assertThat(ClientText.message("TypeError: Cannot read property 'kcal' of undefined", 300))
                .isEqualTo("TypeError: Cannot read property … of undefined");
        assertThat(ClientText.message("undefined is not a function (near '...foodRows.map...')", 300))
                .isEqualTo("undefined is not a function (near …)");
        assertThat(ClientText.message("Maximum update depth exceeded in useEffect", 300))
                .isEqualTo("Maximum update depth exceeded in useEffect");
        assertThat(ClientText.message("Network request failed after 3 tries", 300)).isEqualTo("Network request failed after # …");
    }

    @Test
    void numbersBecomeAMark() {
        assertThat(ClientText.message("Invalid value 82.4 for index 3", 300)).isEqualTo("Invalid value #.# for index #");
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "No food matches \"bal kaymak\"",
            "No food matches 'çiçek balı' or “honey” or `secret` or «tavuk»",
            "No food matches \"bal kaymak",
            "Failed to parse 'Çiçek balı, 82.4 kg",
            "Unexpected token in tavuk göğüs",
            "Note was Landmine press for ada@example.com at https://api.getlure.xyz/v1/foods/search?q=bal",
            "Error in render\nbal kaymak 82.4\n    in Downtown",
            "keel://meal?food=honey failed",
            "Cannot find bal in /private/var/mobile/Containers/Data/Application/5F1C/Documents/secret/"
    })
    void nothingAPersonTypedComesOutOfAMessage(String input) {
        String cleaned = ClientText.message(input, 300);

        assertThat(words(cleaned)).doesNotContainAnyElementsOf(TYPED);
        assertThat(cleaned).doesNotContain("@").doesNotContain("://").doesNotContain("\n").doesNotContainPattern("\\d");
    }

    @Test
    void anUnclosedQuoteTakesEverythingAfterIt() {
        assertThat(ClientText.message("Cannot parse \"bal kaymak and more", 300)).isEqualTo("Cannot parse …");
        assertThat(ClientText.message("Cannot parse it's bal", 300)).isEqualTo("Cannot parse it…");
    }

    @Test
    void onlyTheFirstLineOfAMessageIsRead() {
        assertThat(ClientText.message("Error in render\n    in MealRow (created by bal)", 300)).isEqualTo("Error in render");
    }

    @Test
    void aNameIsAnIdentifierOrError() {
        assertThat(ClientText.name("TypeError")).isEqualTo("TypeError");
        assertThat(ClientText.name("bal kaymak")).isEqualTo("Error");
        assertThat(ClientText.name("Err: 82")).isEqualTo("Error");
        assertThat(ClientText.name(null)).isEqualTo("Error");
    }

    @Test
    void aStackLineIsRewrittenToItsOneFormWithoutItsFolders() {
        assertThat(ClientText.frame("at render (/private/var/containers/Bundle/Application/5F1C-AB/Keel.app/main.jsbundle:1:48211)", 200))
                .isEqualTo("at render (main.jsbundle:1:48211)");
        assertThat(ClientText.frame("at   onPress   (address at main.jsbundle:12:3456)", 200)).isEqualTo("at onPress (main.jsbundle:12:3456)");
        assertThat(ClientText.frame("at main.jsbundle:1:2", 200)).isEqualTo("at main.jsbundle:1:2");
        assertThat(ClientText.frame("anonymous@main.jsbundle:3:4", 200)).isEqualTo("at anonymous (main.jsbundle:3:4)");
        assertThat(ClientText.frame("at MealRow.render (index.bundle:10:20)", 200)).isEqualTo("at MealRow.render (index.bundle:10:20)");
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "at render (main.jsbundle:1:48211) bal kaymak",
            "bal kaymak 82.4",
            "    in MealRow (created by Downtown)",
            "at \"bal\" (main.jsbundle:1:2)",
            "at render (bal kaymak.js:1:2)",
            "at render (main.jsbundle:1:2)\nat secret (x.js:1:2)",
            "ada@example.com",
            ""
    })
    void anyOtherStackLineIsDropped(String input) {
        assertThat(ClientText.frame(input, 200)).isEmpty();
    }

    @Test
    void theResultIsCutToItsLengthAndNothingIsNothing() {
        assertThat(ClientText.message("undefined ".repeat(60), 300)).hasSizeLessThanOrEqualTo(300);
        assertThat(ClientText.message(null, 300)).isEmpty();
        assertThat(ClientText.message("  \n ", 300)).isEmpty();
        assertThat(ClientText.frame(null, 200)).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {"ada.lovelace", "KitKat", "getlure.xyz", "useMealDraft", "BalKaymak", "honey.jar()", "iPhone", "McDonalds",
            "Tavuk.Gogus", "secretNote", "Downtown.Gym"})
    void somethingThatOnlyLooksLikeCodeGoes(String typed) {
        // The K-1430 review: a dotted name, camelCase or PascalCase stays only when every part is a known word, or it is a known API name.
        assertThat(ClientText.message("Cannot read " + typed + " of undefined", 300)).isEqualTo("Cannot read … of undefined");
        assertThat(ClientText.name(typed)).isEqualTo("Error");
    }

    @Test
    void aMetricKitReportFromThePhoneStaysAsItIs() {
        // K-1434: the phone names a native crash by Apple's constants (data/telemetry/native-codes.json); the server keeps them.
        assertThat(ClientText.name("NativeCrash")).isEqualTo("NativeCrash");
        assertThat(ClientText.name("NativeHang")).isEqualTo("NativeHang");
        assertThat(ClientText.message("EXC_BAD_ACCESS SIGSEGV", 300)).isEqualTo("EXC_BAD_ACCESS SIGSEGV");
        assertThat(ClientText.message("main thread hang", 300)).isEqualTo("main thread hang");
        assertThat(ClientText.frame("at native (libsystem_kernel.dylib:0:42)", 200)).isEqualTo("at native (libsystem_kernel.dylib:0:42)");
    }

    @Test
    void knownCodeStays() {
        assertThat(ClientText.message("JSON.parse() failed in useState for TypeError and Object.keys", 300))
                .isEqualTo("JSON.parse() failed in useState for TypeError and Object.keys");
        assertThat(ClientText.name("ReferenceError")).isEqualTo("ReferenceError");
        assertThat(ClientText.name("SyntaxError")).isEqualTo("SyntaxError");
    }

    private static List<String> words(String text) {
        return List.of(text.split("[\\s\\p{Punct}…]+"));
    }
}
