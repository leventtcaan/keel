package app.keel.consent;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/**
 * A grant to an earlier text that asked for more still stands for the current one (Levent, 29 Nov, ADR-098 #4: the Apple
 * Health text 2 reads less than 1-draft, so no one is asked again). A new grant is still to the current text only.
 */
class ConsentCoversTests {

    private final ConsentProperties properties = new ConsentProperties(
            Map.of(ConsentKind.HEALTH_DATA, "5", ConsentKind.APPLE_HEALTH, "2", ConsentKind.THIRD_PARTY_AI, "2-draft"),
            Map.of(ConsentKind.APPLE_HEALTH, List.of("1-draft")), null);

    @Test
    void aGrantToACoveredEarlierTextStillHolds() {
        assertThat(properties.holds(ConsentKind.APPLE_HEALTH, "1-draft", null, null)).isTrue();
        assertThat(properties.holds(ConsentKind.APPLE_HEALTH, "2", null, null)).isTrue();
    }

    @Test
    void anEarlierTextNotListedDoesNotHold() {
        assertThat(properties.holds(ConsentKind.APPLE_HEALTH, "0", null, null)).isFalse();
        assertThat(properties.holds(ConsentKind.HEALTH_DATA, "4", null, null)).isFalse();
    }

    @Test
    void aNewGrantMustStillNameTheCurrentText() {
        assertThat(properties.current(ConsentKind.APPLE_HEALTH, "1-draft", null, null)).isFalse();
        assertThat(properties.current(ConsentKind.APPLE_HEALTH, "2", null, null)).isTrue();
    }

    @Test
    void theAiConsentIsNeverCoveredEvenIfListed() {
        ConsentProperties listed = new ConsentProperties(Map.of(ConsentKind.THIRD_PARTY_AI, "2-draft"),
                Map.of(ConsentKind.THIRD_PARTY_AI, List.of("1-draft")), null);
        assertThat(listed.holds(ConsentKind.THIRD_PARTY_AI, "1-draft", null, null)).isFalse();
    }

    @Test
    void aYesBeforeTheAccountStandsAsAKeptOneWouldAndNeverForTheAi() {
        // K-1582: no account, so no record is read: the gate says whether a yes to this text would stand.
        ConsentGate gate = new ConsentGate(null, properties, null);
        assertThat(gate.stands(ConsentKind.HEALTH_DATA, "5")).isTrue();
        assertThat(gate.stands(ConsentKind.HEALTH_DATA, "4")).isFalse();
        assertThat(gate.stands(ConsentKind.HEALTH_DATA, null)).isFalse();
        assertThat(gate.stands(ConsentKind.THIRD_PARTY_AI, "2-draft")).isFalse();
    }

    @Test
    void noCoversMeansOnlyTheCurrentText() {
        ConsentProperties none = new ConsentProperties(Map.of(ConsentKind.APPLE_HEALTH, "2"), null, null);
        assertThat(none.holds(ConsentKind.APPLE_HEALTH, "1-draft", null, null)).isFalse();
    }
}
