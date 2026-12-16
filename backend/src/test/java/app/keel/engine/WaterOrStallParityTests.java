package app.keel.engine;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.engine.CheckIn.Training;
import java.io.IOException;
import java.io.Reader;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

/**
 * The water-or-stall page (docs/yasal/site/water-or-stall) reads weigh-ins with a port of this engine's weight rules. This test
 * holds the engine to the fixtures the port is tested on (tools/water_or_stall/fixtures.json, also read by the phone's
 * water-or-stall.test.ts): when a rule here changes, a fixture fails, and the page is rebuilt with it.
 *
 * <p>The page reads the scale only. It answers as the engine would for a plan that was followed (adherence 1.0) with training
 * holding, the waist unknown and no maintenance observation: what the spine needs besides the weight is taken as passed, and the
 * page says so. Its four answers map to the engine's: "not yet" is DataSufficiency (or a cut's step down on weeks that are not
 * dense, DecisionPipeline); "moving" is toward_goal, or below_target_pace (still moving, the app also judges pace); "one flat week"
 * is wait_one_more_week; "real change" is the spine's calorie call. maintain has no engine call (K-105): it is
 * WeeklySpine.steady (K-603) over the same window. The safety net is not ported, so no fixture may trip it.
 */
class WaterOrStallParityTests {

    private static final Path DIR = Path.of("../tools/water_or_stall");
    private static final Path RULES = Path.of("../docs/yasal/site/assets/water-or-stall/rules.json");
    private static final CheckIn PLAN_FOLLOWED = CheckIn.NONE.withAdherence(BigDecimal.ONE).withTraining(Training.STABLE);

    record Fixture(String name, LocalDate today, Sex sex, String phase, LocalDate planStart, WeightSeries weights,
            Map<String, Object> expect) {

        @Override
        public String toString() {
            return name;
        }
    }

    record Read(String verdict, String rule, Optional<LocalDate> nextReview, Optional<String> direction, int windowDays,
            List<Reason> reasons) {
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("fixtures")
    void theEngineGivesEachFixtureItsAnswer(Fixture fixture) {
        Read read = read(fixture);
        Map<String, Object> expect = fixture.expect();
        assertThat(read.verdict()).as("verdict").isEqualTo(expect.get("verdict"));
        assertThat(read.rule()).as("rule").isEqualTo(expect.get("rule"));
        if (expect.containsKey("nextReview")) {
            assertThat(read.nextReview()).as("next review").contains(LocalDate.parse((String) expect.get("nextReview")));
        }
        if (expect.containsKey("direction")) {
            assertThat(read.direction()).as("direction").contains((String) expect.get("direction"));
        }
        if (expect.containsKey("windowDays")) {
            assertThat(read.windowDays()).as("window days").isEqualTo(expect.get("windowDays"));
        }
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("fixtures")
    void theSafetyNetDoesNotSpeakOnAnyFixture(Fixture fixture) {
        // The page does not port the safety net; a fixture it would stop is not a fixture the page can answer like the app.
        if (!fixture.phase().equals("maintain")) {
            assertThat(SafetyNet.check(snapshot(fixture, phase(fixture)), EngineFixtures.parameters(fixture.sex()))).isEmpty();
        }
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("fixtures")
    void theReasonsAreTheOnesThePageCites(Fixture fixture) {
        Read read = read(fixture);
        if (fixture.phase().equals("maintain") && !read.verdict().equals("not_yet")) {
            return; // no engine reason: the steady reading cites flat_margin_kg's source (rules-map.json)
        }
        List<Map<String, Object>> cited = cited(read.rule(), fixture.phase());
        assertThat(read.reasons()).extracting(reason -> reason.rule().value()).containsExactlyElementsOf(
                cited.stream().map(reason -> (String) reason.get("rule")).toList());
        assertThat(read.reasons()).extracting(reason -> reason.source().reference()).containsExactlyElementsOf(
                cited.stream().map(reason -> (String) reason.get("source")).toList());
        assertThat(read.reasons()).extracting(reason -> tag(reason.source().tag())).containsExactlyElementsOf(
                cited.stream().map(reason -> (String) reason.get("tag")).toList());
    }

    @Test
    void thePublishedParametersAreTheEngines() {
        @SuppressWarnings("unchecked")
        Map<String, Map<String, Object>> published = (Map<String, Map<String, Object>>) load(RULES).get("parameters");
        assertThat(published).isNotEmpty();
        published.forEach((key, entry) -> {
            ParameterKey parameter = ParameterKey.valueOf(key.toUpperCase(Locale.ROOT));
            for (Sex sex : Sex.values()) {
                Object value = entry.containsKey("value") ? entry.get("value") : entry.get(sex.name().toLowerCase(Locale.ROOT));
                assertThat(((Number) value).doubleValue()).as(key + " for " + sex).isEqualTo(EngineFixtures.parameters(sex).number(parameter));
            }
        });
    }

    @Test
    void theFreeCallTheGuideMentionsIsOne() {
        // The page says "your first weekly call is free" (quota.yaml free_full_calls, ADR-091 Ek 1).
        @SuppressWarnings("unchecked")
        Map<String, Object> page = (Map<String, Object>) load(RULES).get("page");
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> quota = (List<Map<String, Object>>) load(Path.of("../data/parameters/quota.yaml")).get("parameters");
        Object allowance = quota.stream().filter(p -> p.get("key").equals("free_full_calls")).findFirst().orElseThrow().get("value");
        assertThat(allowance).isEqualTo(1).isEqualTo(page.get("free_full_calls"));
    }

    @Test
    void theNoiseMarginsThePortUsesAreTheEngines() {
        @SuppressWarnings("unchecked")
        Map<String, Object> margins = (Map<String, Object>) load(DIR.resolve("fixtures.json")).get("noiseMargins");
        Parameters parameters = EngineFixtures.parameters(Sex.MALE);
        int full = parameters.wholeNumber(ParameterKey.MIN_WEIGHINS_PER_WEEK);
        assertThat(margins).hasSize((full + 1) * (full + 1));
        for (int first = 0; first <= full; first++) {
            for (int last = 0; last <= full; last++) {
                assertThat(new BigDecimal(margins.get(first + "," + last).toString()))
                        .as(first + "," + last).isEqualByComparingTo(NoiseMargin.of(first, last, parameters));
            }
        }
    }

    /** The engine's answer, in the page's terms. */
    private static Read read(Fixture fixture) {
        Parameters parameters = EngineFixtures.parameters(fixture.sex());
        Snapshot snapshot = snapshot(fixture, phase(fixture));
        int windowDays = DecisionWindow.days(snapshot, parameters);
        Optional<Decision> notYet = DataSufficiency.check(snapshot, parameters);
        if (notYet.isPresent()) {
            Decision decision = notYet.get();
            return new Read("not_yet", decision.reasons().getFirst().rule().value(), Optional.of(decision.nextReview()), Optional.empty(),
                    windowDays, decision.reasons());
        }
        if (fixture.phase().equals("maintain")) {
            List<BigDecimal> means = WeeklySpine.windowMeans(snapshot, parameters).stream().map(week -> week.kg().orElseThrow()).toList();
            boolean steady = WeeklySpine.steady(means, Phase.BULK, parameters);
            Optional<String> direction = steady ? Optional.empty() : Optional.of(means.getLast().compareTo(means.getFirst()) > 0 ? "up" : "down");
            return new Read(steady ? "holding" : "moved", steady ? "weight_steady" : "weight_moved", Optional.empty(), direction, windowDays, List.of());
        }
        return switch (WeeklySpine.evaluate(snapshot, parameters)) {
            case SpineResult.Decided(Decision decision) -> {
                String rule = decision.reasons().getFirst().rule().value();
                String verdict = switch (rule) {
                    case "toward_goal" -> "moving";
                    case "wait_one_more_week" -> "one_flat_week";
                    default -> throw new AssertionError("The page has no answer for " + rule + " (" + fixture.name() + ")");
                };
                yield new Read(verdict, rule, Optional.empty(), Optional.empty(), windowDays, decision.reasons());
            }
            case SpineResult.CaloriesNeeded need -> {
                if (need.reasons().getFirst().rule().equals(WeeklySpine.BELOW_TARGET_PACE)) {
                    yield new Read("moving", "toward_goal", Optional.empty(), Optional.empty(), windowDays, WeeklySpine.keepGoing(snapshot).reasons());
                }
                if (snapshot.phase() == Phase.CUT && !DataSufficiency.denseForACut(snapshot, parameters)) {
                    Decision dense = DataSufficiency.denseNeeded(snapshot);
                    yield new Read("not_yet", dense.reasons().getFirst().rule().value(), Optional.of(dense.nextReview()), Optional.empty(),
                            windowDays, dense.reasons());
                }
                yield new Read("real_change", need.reasons().getLast().rule().value(), Optional.empty(),
                        Optional.of(awayFromTheGoal(snapshot, parameters) ? "away" : "flat"), windowDays, need.reasons());
            }
        };
    }

    /**
     * The engine says only that the plan changes; the page also says whether the weight went the wrong way. This is that
     * reading (WeeklySpine.Window.wrongWay, which is private): from the window's first week or from last week to this one,
     * away from the goal by more than the edge weeks' noise margin.
     */
    private static boolean awayFromTheGoal(Snapshot snapshot, Parameters parameters) {
        List<BigDecimal> means = WeeklySpine.windowMeans(snapshot, parameters).stream().map(week -> week.kg().orElseThrow()).toList();
        int[] counts = DecisionWindow.weekCounts(snapshot.weights(), snapshot.today(), means.size());
        BigDecimal margin = NoiseMargin.of(counts[counts.length - 1], counts[0], parameters);
        BigDecimal latest = means.getLast();
        return Stream.of(means.getFirst(), means.get(means.size() - 2)).anyMatch(from -> {
            BigDecimal away = snapshot.phase() == Phase.CUT ? latest.subtract(from) : from.subtract(latest);
            return away.compareTo(margin) > 0;
        });
    }

    private static Phase phase(Fixture fixture) {
        return fixture.phase().equals("cut") ? Phase.CUT : Phase.BULK; // maintain reads as BULK: its checks are direction-free
    }

    private static Snapshot snapshot(Fixture fixture, Phase phase) {
        return new Snapshot(fixture.today(), fixture.sex(), phase, fixture.planStart(), fixture.weights()).withCheckIn(PLAN_FOLLOWED);
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> cited(String rule, String phase) {
        Map<String, Object> rules = (Map<String, Object>) load(DIR.resolve("rules-map.json")).get("rules");
        Map<String, Object> reasons = (Map<String, Object>) ((Map<String, Object>) rules.get(rule)).get("reasons");
        return (List<Map<String, Object>>) (reasons.containsKey(phase) ? reasons.get(phase) : reasons.get("any"));
    }

    private static String tag(SourceTag tag) {
        return switch (tag) {
            case EXPERIENCE -> "tecrube";
            case LITERATURE -> "literatur";
            case PRODUCT -> "urun";
        };
    }

    @SuppressWarnings("unchecked")
    static Stream<Fixture> fixtures() {
        List<Map<String, Object>> all = (List<Map<String, Object>>) load(DIR.resolve("fixtures.json")).get("fixtures");
        return all.stream().map(WaterOrStallParityTests::fixture);
    }

    @SuppressWarnings("unchecked")
    private static Fixture fixture(Map<String, Object> raw) {
        LocalDate day = LocalDate.parse((String) raw.get("start"));
        List<WeighIn> weighIns = new ArrayList<>();
        for (Object kg : (List<Object>) raw.get("kg")) {
            if (kg != null) {
                weighIns.add(new WeighIn(day, new BigDecimal(kg.toString())));
            }
            day = day.plusDays(1);
        }
        WeightSeries weights = new WeightSeries(weighIns);
        LocalDate planStart = raw.containsKey("planStart") ? LocalDate.parse((String) raw.get("planStart")) : weights.firstDay().orElseThrow();
        return new Fixture((String) raw.get("name"), LocalDate.parse((String) raw.get("today")),
                Sex.valueOf(((String) raw.get("sex")).toUpperCase(Locale.ROOT)), (String) raw.get("phase"), planStart, weights,
                new LinkedHashMap<>((Map<String, Object>) raw.get("expect")));
    }

    private static Map<String, Object> load(Path file) {
        try (Reader reader = Files.newBufferedReader(file)) {
            return ParametersLoaderTests.strictYaml().load(reader);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
