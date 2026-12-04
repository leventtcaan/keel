package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.EnumSet;
import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * Which drafts a topic lets through (ADR-277 #7, U2): a pushback on the call gets only drafts that enter data — the call stays, the
 * data the person enters is what the engine looks at next; a doctor or something else gets none; a question, hunger and logging
 * talk get every draft.
 */
class TopicTests {

    private static final CoachDraft MEAL = new CoachDraft.Meal("LUNCH",
            List.of(new CoachDraft.Item("tr:pide", "Pide", new CoachDraft.Amount(BigDecimal.TWO, "1 slice"))), new CoachDraft.Range(400, 520),
            new CoachDraft.Range(14, 20));
    private static final EnumSet<Topic> PUSHBACK = EnumSet.of(Topic.LESS, Topic.MORE, Topic.LATER, Topic.DOUBTS_DATA, Topic.FEELS_FINE, Topic.WORRY,
            Topic.FRUSTRATED);

    @Test
    void aMealDraftGoesWithEveryTopicButHealthAndOffTopic() {
        for (Topic topic : Topic.values()) {
            assertThat(topic.drafts(List.of(MEAL))).as(topic.name())
                    .isEqualTo(topic == Topic.HEALTH || topic == Topic.OFF_TOPIC ? List.of() : List.of(MEAL));
        }
    }

    @Test
    void loggingTalkASwapForTodayAndSomethingToRememberAreTheTopicsThatRecord() {
        // K-1481: their drafts go with the app's own sentence (Explanation); not about the call, and their checked words are shown without one.
        assertThat(java.util.Arrays.stream(Topic.values()).filter(Topic::records)).containsExactly(Topic.LOG, Topic.SWAP, Topic.REMEMBER);
        for (Topic topic : List.of(Topic.SWAP, Topic.REMEMBER)) {
            assertThat(topic.aboutTheCall()).as(topic.name()).isFalse();
            assertThat(topic.wordsShown()).as(topic.name()).isTrue();
        }
    }

    @Test
    void onAPushbackOnlyADraftThatEntersDataGoes() {
        CoachDraft notData = new CoachDraft() {
            @Override
            public String kind() {
                return "SWAP";
            }

            @Override
            public boolean entersData() {
                return false;
            }
        };
        for (Topic topic : Topic.values()) {
            List<CoachDraft> kept = topic.drafts(List.of(MEAL, notData));
            if (PUSHBACK.contains(topic)) {
                assertThat(kept).as(topic.name()).containsExactly(MEAL);
            } else if (topic == Topic.HEALTH || topic == Topic.OFF_TOPIC) {
                assertThat(kept).as(topic.name()).isEmpty();
            } else {
                assertThat(kept).as(topic.name()).containsExactly(MEAL, notData);
            }
        }
    }
}
