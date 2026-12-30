package app.keel.profile;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** Which phones can live with a profile's basics alone (ADR-130 Ek 1), read from X-Keel-Features. */
class BasicsPhonesTests {

    private final BasicsPhones phones = BasicsPhones.fromClasspath();

    @Test
    void theHeaderOf104SaysNoAndThatOf110SaysYes() {
        // Word for word what the two apps send (apps/mobile/src/api/features.ts at the tag app/1.0.4-40, and since 1.1.0).
        assertThat(phones.knowBasics("locked-calls,moves-1-0-2,free-coach")).isFalse();
        assertThat(phones.knowBasics("locked-calls,moves-1-0-2,moves-bodyweight")).isTrue();
    }

    @Test
    void aPhoneThatSaysNothingAndNoRequestAtAllSayNo() {
        assertThat(phones.knowBasics((String) null)).isFalse();
        assertThat(phones.knowBasics("")).isFalse();
        assertThat(phones.knowBasics()).as("outside a request").isFalse();
    }

    @Test
    void theHeaderAndTokenAreTheParametersOnes() {
        assertThat(phones).isEqualTo(new BasicsPhones("X-Keel-Features", "moves-bodyweight"));
    }
}
