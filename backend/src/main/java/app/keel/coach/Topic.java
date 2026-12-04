package app.keel.coach;

import java.util.List;

/**
 * What a message to the coach is about (K-529, ADR-043 #76): the closed list the model classifies into. Each has its
 * sentence in the app's copy (coach.topic.&lt;topic&gt;: no number, no blame, no concession — U1, U2, U7). A topic about the
 * call is answered with one of the call's rules and that the call stands; one that is not names no rule. A pushback on the call
 * lets through only drafts that enter data, a doctor or something else none (ADR-277 #7, U2).
 */
enum Topic {
    /** Wants less of what the call asks: a smaller step, none, a softer version. */
    LESS(Kind.PUSHBACK),
    /** Wants more or faster: a bigger step, more training, a call now. */
    MORE(Kind.PUSHBACK),
    /** Wants it later: after an event, a trip, next month. */
    LATER(Kind.PUSHBACK),
    HUNGER(Kind.CALL),
    /** Doubts the data the call read: the scale, the sleep, the log. */
    DOUBTS_DATA(Kind.PUSHBACK),
    /** Feels fine, so sees no need for a lighter call. */
    FEELS_FINE(Kind.PUSHBACK),
    /** Fears what the call costs: gains, fat. */
    WORRY(Kind.PUSHBACK),
    /** Angry, or feels blamed. */
    FRUSTRATED(Kind.PUSHBACK),
    /** A doctor's advice or a health matter: the coach is not care (U6). */
    HEALTH(Kind.ASIDE),
    /** A question about the call. */
    WHY(Kind.CALL),
    /** Tells what was eaten, lifted, weighed or done, to log it (K-1480): no rule of the call answers it, its checked words are shown. */
    LOG(Kind.LOG),
    /** Wants another move in place of one planned today (K-1481): today's swap, a draft the person saves; not a change of the program. */
    SWAP(Kind.LOG),
    /** Asks the coach to remember something about them (K-1481): a memory, a draft the person saves in their own words. */
    REMEMBER(Kind.LOG),
    /** Not about the call or the plan. */
    OFF_TOPIC(Kind.ASIDE);

    private enum Kind { CALL, PUSHBACK, LOG, ASIDE }

    private final Kind kind;

    Topic(Kind kind) {
        this.kind = kind;
    }

    boolean aboutTheCall() {
        return kind == Kind.CALL || kind == Kind.PUSHBACK;
    }

    /**
     * Whether the person asks for something to be entered or kept (LOG, SWAP, REMEMBER; K-1481): a draft then goes with the app's own
     * sentence, not the model's words (ADR-277 Ek 5).
     */
    boolean records() {
        return kind == Kind.LOG;
    }

    /** Whether the model's checked words are shown: about the call, or logging talk; not for a doctor or something else (U6). */
    boolean wordsShown() {
        return kind != Kind.ASIDE;
    }

    /** The drafts that go with an answer of this topic (ADR-277 #7). */
    List<CoachDraft> drafts(List<CoachDraft> drafts) {
        return switch (kind) {
            case ASIDE -> List.of();
            case PUSHBACK -> drafts.stream().filter(CoachDraft::entersData).toList();
            case CALL -> List.copyOf(drafts);
            // K-1481 live: "bench 80x8 3 set" tagged SWAP drafted a swap. A topic that records keeps the drafts of what it records only.
            case LOG -> drafts.stream().filter(draft -> switch (this) {
                case SWAP -> CoachDraft.Swap.KIND.equals(draft.kind());
                case REMEMBER -> CoachDraft.Memory.KIND.equals(draft.kind());
                default -> draft.entersData();
            }).toList();
        };
    }
}
