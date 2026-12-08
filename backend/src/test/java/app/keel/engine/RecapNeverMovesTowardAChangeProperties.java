package app.keel.engine;

import static app.keel.engine.EngineFixtures.parameters;

import net.jqwik.api.Arbitrary;
import net.jqwik.api.ForAll;
import net.jqwik.api.Property;
import net.jqwik.api.Provide;

/**
 * A recap after unlogged days never moves a call toward a change (K-1501, ADR-278 #4, U2): its two ways into the engine only take
 * evidence away. The days it pauses are a declared state of the check-in week (OFF_ROUTINE): the call is what it was without them
 * (the safety net and a mini cut's dated end still come first, U13) or "not yet". Its count of no sessions is "haven't trained"
 * where the answer was not known: the same action, or "not yet". Over the order tests' wide snapshots.
 */
class RecapNeverMovesTowardAChangeProperties {

    @Provide
    Arbitrary<Snapshot> anySnapshot() {
        return new DecisionPipelineOrderTests().anySnapshot();
    }

    @Property(tries = 1000)
    boolean aPausedDayOfTheWeekLeavesTheCallAsItWasOrNotYet(@ForAll("anySnapshot") Snapshot snapshot) {
        Parameters p = parameters(snapshot.sex());
        Decision without = DecisionPipeline.decide(snapshot, p);
        Decision paused = DecisionPipeline.decide(snapshot.withContext(DeclaredContext.OFF_ROUTINE), p);
        return paused.equals(without) || paused.action() instanceof Action.NoDecisionYet;
    }

    @Property(tries = 1000)
    boolean noSessionsSaidIsTheSameActionAsNotKnowingOrNotYet(@ForAll("anySnapshot") Snapshot snapshot) {
        Parameters p = parameters(snapshot.sex());
        Snapshot unknown = snapshot.withCheckIn(snapshot.checkIn().withTraining(CheckIn.Training.UNKNOWN));
        Snapshot notTrained = snapshot.withCheckIn(snapshot.checkIn().withTraining(CheckIn.Training.NOT_TRAINED));
        Action before = DecisionPipeline.decide(unknown, p).action();
        Action after = DecisionPipeline.decide(notTrained, p).action();
        return after.equals(before) || after instanceof Action.NoDecisionYet;
    }
}
