package app.keel.decision;

import app.keel.engine.Parameters;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * The numbers a call read, for the one line under a call that changes nothing (K-1278, ADR-098 #5, contract Decision.evidence):
 * the sessions done of the planned and the days weighed over the weeks the call counted, and the weight's change a week and the
 * weeks it read. All of it from the call's own kept data (U1): the counts as the window counted them, the trend as the call's
 * basis has it. A call kept before the counts has no evidence (U3); the server says the numbers, the app the words.
 */
final class CallEvidence {

    private CallEvidence() {
    }

    static Optional<Map<String, Object>> of(StoredSnapshot snapshot, Parameters parameters) {
        StoredSnapshot.Kinds kinds = snapshot.checkIn().kinds();
        if (kinds == null) {
            return Optional.empty();
        }
        Map<String, Object> evidence = new LinkedHashMap<>();
        evidence.put("sessionsDone", kinds.sessionsDone());
        evidence.put("sessionsPlanned", kinds.sessionsPlanned());
        evidence.put("weighIns", kinds.weighInsDone());
        DecisionBasis basis = DecisionBasis.of(snapshot, parameters);
        if (basis.changeKgPerWeek() != null && !basis.weeks().isEmpty()) {
            // Rounded once, to a tenth, here (ADR-029), as the reasons' facts.
            evidence.put("kgPerWeek", basis.changeKgPerWeek().setScale(1, RoundingMode.HALF_UP));
            evidence.put("weeks", basis.weeks().size());
        }
        return Optional.of(Map.copyOf(evidence));
    }
}
