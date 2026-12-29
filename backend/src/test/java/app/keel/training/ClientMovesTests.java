package app.keel.training;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** The phone's word that it has the 1.0.2 additions' names (K-1447, ADR-180 Ek 1), read from X-Keel-Features. */
class ClientMovesTests {

    private final ClientMoves moves = ClientMoves.fromClasspath();

    @Test
    void theHeaderAndTokenAreTheParametersOnes() {
        assertThat(moves.header()).isEqualTo("X-Keel-Features");
        assertThat(moves.token()).isEqualTo("moves-1-0-2");
        assertThat(moves.bodyweightToken()).isEqualTo("moves-bodyweight");
    }

    @Test
    void aListedTokenSaysSo_anyOtherListDoesNot() {
        assertThat(moves.knowsAdditions("locked-calls,moves-1-0-2")).isTrue();
        assertThat(moves.knowsAdditions(" Moves-1-0-2 ")).isTrue();
        assertThat(moves.knowsAdditions("locked-calls")).isFalse();
        assertThat(moves.knowsAdditions((String) null)).isFalse();
        assertThat(moves.knowsAdditions()).isFalse(); // outside a request
    }

    @Test
    void theBodyweightMovesHaveATokenOfTheirOwn() {
        assertThat(moves.knowsBodyweight("locked-calls,moves-1-0-2,free-coach")).as("the app in the stores").isFalse();
        assertThat(moves.knowsBodyweight("moves-1-0-2, Moves-Bodyweight")).isTrue();
        assertThat(moves.knowsAdditions("moves-bodyweight")).isFalse();
        assertThat(moves.knowsBodyweight()).isFalse();
    }
}
