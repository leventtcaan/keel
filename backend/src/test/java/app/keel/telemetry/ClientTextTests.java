package app.keel.telemetry;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** A caught error keeps its shape, never what a person typed (ADR-230 #4, V3). */
class ClientTextTests {

    @Test
    void numbersInAMessageBecomeAMark() {
        assertThat(ClientText.message("Weight 82.4 is above 500 for set 3", 300)).isEqualTo("Weight #.# is above # for set #");
    }

    @Test
    void quotedTextIsDroppedWhateverTheQuote() {
        assertThat(ClientText.message("No food matches \"bal kaymak\" or 'çiçek balı' or “honey” or `x`", 300))
                .isEqualTo("No food matches … or … or … or …");
    }

    @Test
    void addressesAndFoldersGo() {
        assertThat(ClientText.message("Failed for ada@example.com at https://api.getlure.xyz/v1/foods/search?q=bal", 300))
                .isEqualTo("Failed for at");
        assertThat(ClientText.frame("at render (/private/var/containers/Bundle/Application/5F1C-AB/Keel.app/main.jsbundle:1:48211)", 200))
                .isEqualTo("at render (main.jsbundle:1:48211)");
    }

    @Test
    void aStackLineKeepsItsLineAndColumn() {
        assertThat(ClientText.frame("at   onPress   (main.jsbundle:12:3456)", 200)).isEqualTo("at onPress (main.jsbundle:12:3456)");
    }

    @Test
    void theResultIsCutToItsLengthAndNothingIsNothing() {
        assertThat(ClientText.message("a".repeat(400), 300)).hasSize(300);
        assertThat(ClientText.message(null, 300)).isEmpty();
        assertThat(ClientText.message("  \n ", 300)).isEmpty();
    }
}
