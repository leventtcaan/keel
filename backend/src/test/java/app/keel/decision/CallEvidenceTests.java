package app.keel.decision;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.engine.ActionTally;
import app.keel.engine.CheckIn;
import app.keel.engine.ParameterDomain;
import app.keel.engine.ParameterSet;
import app.keel.engine.Parameters;
import app.keel.engine.Phase;
import app.keel.engine.Sex;
import app.keel.engine.WeekTally;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.yaml.snakeyaml.Yaml;
import tools.jackson.databind.json.JsonMapper;

/**
 * What a call read, in the numbers (K-1278, ADR-098 #5): the sessions done of planned and the days weighed over the weeks the
 * call counted, kept with the call, and the weight trend it read. Said by the server (U1); nothing is worked out from a
 * ratio, so a call kept before the counts has none (U3).
 */
class CallEvidenceTests {

    private static final Parameters MALE = parameters().forSex(Sex.MALE);
    private static final LocalDate TODAY = LocalDate.of(2026, 10, 5);
    private static final LocalDate MONDAY = LocalDate.of(2026, 9, 21);

    private static WeekTally week(LocalDate start, int sessionsPlanned, int sessionsDone, int weighPlanned, int weighDone) {
        return new WeekTally(start, new ActionTally(sessionsPlanned, sessionsDone), new ActionTally(0, 0), new ActionTally(0, 0),
                new ActionTally(weighPlanned, weighDone));
    }

    @Test
    void theKindsAreWhatTheWindowsWeeksDidOfEachPlannedKind() {
        // Done is what happened (an extra weigh-in is a weigh-in); planned is what the plan asked; a paused week is out (K-516).
        List<WeekTally> window = List.of(week(MONDAY, 4, 4, 4, 5), week(MONDAY.plusWeeks(1), 4, 3, 4, 4), week(MONDAY.plusWeeks(2), 4, 0, 4, 0).asPaused());

        assertThat(WeekTallies.kinds(window)).contains(new StoredSnapshot.Kinds(7, 8, 9, 8));
        assertThat(WeekTallies.kinds(List.of())).isEmpty();
        assertThat(WeekTallies.kinds(List.of(week(MONDAY, 4, 4, 4, 4).asPaused()))).isEmpty();
    }

    @Test
    void aCallSaysTheCountsItKeptAndTheTrendItRead() {
        StoredSnapshot snapshot = snapshot(new StoredSnapshot.Kinds(8, 8, 9, 8), weights("82.0", "81.5", "81.0"));

        Map<String, Object> evidence = CallEvidence.of(snapshot, MALE).orElseThrow();

        assertThat(evidence).containsEntry("sessionsDone", 8).containsEntry("sessionsPlanned", 8).containsEntry("weighIns", 9)
                .containsEntry("weeks", 3);
        assertThat((BigDecimal) evidence.get("kgPerWeek")).isEqualByComparingTo("-0.5");
        assertThat(evidence.keySet()).containsExactlyInAnyOrder("sessionsDone", "sessionsPlanned", "weighIns", "weeks", "kgPerWeek");
    }

    @Test
    void aCallKeptBeforeTheCountsHasNoneAndNoneIsMadeUpFromTheRatio() {
        // The ratio and the combined count were kept, the kinds were not: nothing to say (U1, U3).
        StoredSnapshot snapshot = snapshot(null, weights("82.0", "81.5", "81.0"));

        assertThat(CallEvidence.of(snapshot, MALE)).isEmpty();
    }

    @Test
    void theKindsSurviveBeingStoredAsJson() throws Exception {
        JsonMapper json = JsonMapper.builder().build();
        StoredSnapshot kept = snapshot(new StoredSnapshot.Kinds(8, 8, 9, 8), List.of());

        StoredSnapshot read = json.readValue(json.writeValueAsString(kept), StoredSnapshot.class);

        assertThat(read.checkIn().kinds()).isEqualTo(new StoredSnapshot.Kinds(8, 8, 9, 8));
    }

    private static List<StoredSnapshot.Weight> weights(String... kg) {
        List<StoredSnapshot.Weight> weights = new ArrayList<>();
        for (int week = 0; week < kg.length; week++) {
            LocalDate ends = TODAY.minusDays(7L * (kg.length - 1 - week));
            for (int day = 0; day < 7; day++) {
                weights.add(new StoredSnapshot.Weight(ends.minusDays(day), new BigDecimal(kg[week])));
            }
        }
        return weights;
    }

    private static StoredSnapshot snapshot(StoredSnapshot.Kinds kinds, List<StoredSnapshot.Weight> weights) {
        StoredSnapshot.Answered answered = new StoredSnapshot.Answered(CheckIn.Look.UNKNOWN, CheckIn.Training.UNKNOWN, CheckIn.Recovery.UNKNOWN,
                CheckIn.Waist.UNKNOWN, new BigDecimal("1"), CheckIn.Appetite.UNKNOWN, 16, 16, null, null, kinds);
        return new StoredSnapshot(TODAY, Sex.MALE, Phase.CUT, TODAY.minusDays(60), weights, null, null, answered, new StoredSnapshot.Body(30, 180), false,
                TODAY.minusDays(60), null, null, false, null, null, null);
    }

    private static ParameterSet parameters() {
        Map<String, Object> documents = new HashMap<>();
        for (ParameterDomain domain : ParameterDomain.values()) {
            try (InputStream in = new ClassPathResource("data/parameters/" + domain.fileName()).getInputStream()) {
                documents.put(domain.fileName(), new Yaml().load(in));
            } catch (IOException e) {
                throw new IllegalStateException(domain.fileName(), e);
            }
        }
        return ParameterSet.fromDocuments(documents);
    }
}
