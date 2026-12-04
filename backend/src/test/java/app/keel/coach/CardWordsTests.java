package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/**
 * Words that name a card the person saves (K-1482, ADR-277 Ek 8; data/coach/card-words.json): live, the model wrote "The weigh-in card is
 * ready to save below." in a turn where no draft went with the answer. Explanation shows such words only with a draft; the wiring is
 * CoachEntryDraftsApiTests'. English and Turkish, each with near-misses that are not about a card.
 */
class CardWordsTests {

    private static final Signals CARDS = Signals.cards();

    @Test
    void theListProvesItselfOnItsExamplesAndNearMisses() {
        assertThat(CARDS.selfCheck()).isEmpty();
        assertThat(CARDS.size()).isEqualTo(1);
    }

    @Test
    void aCardBelowInEitherLanguageAndNotAWeightBelowAGoal() {
        assertThat(CARDS.found("The weigh-in card is ready to save below.")).containsExactly("names-a-card");
        assertThat(CARDS.found("You can pick the move below.")).containsExactly("names-a-card");
        assertThat(CARDS.found("Tartın aşağıda, kaydetmeye hazır.")).containsExactly("names-a-card");
        assertThat(CARDS.found("Miktarı aşağıdan seçebilirsin.")).containsExactly("names-a-card");
        assertThat(CARDS.found("Your weight is below your goal pace, so the call stands.")).isEmpty();
        assertThat(CARDS.found("You can log it on the meal screen.")).isEmpty();
        assertThat(CARDS.found("Kilon hedefin altında, karar aynı.")).isEmpty();
    }
}
