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
        // K-1481: nor with a swap for today or something to remember: a topic that records keeps the drafts of what it records.
        for (Topic topic : Topic.values()) {
            assertThat(topic.drafts(List.of(MEAL))).as(topic.name())
                    .isEqualTo(topic == Topic.HEALTH || topic == Topic.OFF_TOPIC || topic == Topic.SWAP || topic == Topic.REMEMBER ? List.of() : List.of(MEAL));
        }
    }

    @Test
    void aTopicThatRecordsKeepsTheDraftsOfWhatItRecordsOnly() {
        // K-1481 live: "bench 80x8 3 set", tagged SWAP, drafted a swap; logging talk keeps data, a swap its swap, a memory its memory.
        CoachDraft swap = new CoachDraft.Swap(java.util.UUID.randomUUID(), "squat", "leg_press");
        CoachDraft memory = new CoachDraft.Memory("I train fasted");
        CoachDraft weighIn = new CoachDraft.WeighIn(new BigDecimal("82.4"), null);
        List<CoachDraft> all = List.of(MEAL, swap, memory, weighIn);
        assertThat(Topic.LOG.drafts(all)).containsExactly(MEAL, weighIn);
        assertThat(Topic.SWAP.drafts(all)).containsExactly(swap);
        assertThat(Topic.REMEMBER.drafts(all)).containsExactly(memory);
        assertThat(Topic.WHY.drafts(all)).containsExactlyElementsOf(all);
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
            } else if (topic == Topic.HEALTH || topic == Topic.OFF_TOPIC || topic == Topic.REMEMBER) {
                assertThat(kept).as(topic.name()).isEmpty();
            } else if (topic == Topic.LOG) {
                assertThat(kept).as("K-1481: logging talk keeps data only").containsExactly(MEAL);
            } else if (topic == Topic.SWAP) {
                assertThat(kept).as(topic.name()).containsExactly(notData);
            } else {
                assertThat(kept).as(topic.name()).containsExactly(MEAL, notData);
            }
        }
    }
}
