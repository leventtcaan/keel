package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalStateException;

import java.math.BigDecimal;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

/**
 * Which language model answers is configuration (K-503, ADR-004, ADR-042): the provider, the model, the output limit and
 * the prices come from keel.coach, never from code (K2). Until a provider is chosen (K-511, ADR-041) the only one is the
 * fake; a name the server does not know stops it from starting rather than calling nobody knows what. In production
 * (keel.production, K-907) the fake does not start — it keeps the last requests in memory (M8 inventory gap 7) — and
 * "off" is the coach without a model: nothing goes anywhere, nothing is kept (ADR-064 #5).
 */
class LanguageModelConfigurationTests {

    private static final Map<Purpose, String> TYPES = Map.of(Purpose.EXPLAIN, "coach question", Purpose.PARSE_MEAL, "meal note", Purpose.PHOTO_MEAL,
            "meal photo");

    private static CoachProperties properties(String provider) {
        return new CoachProperties(provider, "Example AI", "fake-model", 400, new BigDecimal("0.10"), new BigDecimal("0.40"), TYPES, 2000, 400);
    }

    @Test
    void theFakeProviderIsTheFake() {
        assertThat(LanguageModelConfiguration.languageModel(properties("fake"), false)).isInstanceOf(FakeLanguageModel.class);
    }

    @Test
    void aProviderTheServerDoesNotKnowStopsItFromStarting() {
        assertThatIllegalStateException().isThrownBy(() -> LanguageModelConfiguration.languageModel(properties("acme"), false))
                .withMessageContaining("acme").withMessageContaining("fake");
    }

    @Test
    void openAiStartsOnlyWithItsKeyAndAlsoInProduction() {
        OpenAiProperties withKey = new OpenAiProperties("sk-test-key", null, null, null, null);

        assertThat(LanguageModelConfiguration.languageModel(properties("openai"), true, withKey)).isInstanceOf(OpenAiLanguageModel.class);
        assertThatIllegalStateException().isThrownBy(() -> LanguageModelConfiguration.languageModel(properties("openai"), true, new OpenAiProperties(" ", null, null, null, null)))
                .withMessageContaining("KEEL_OPENAI_API_KEY");
        assertThatIllegalStateException().isThrownBy(() -> LanguageModelConfiguration.languageModel(properties("openai"), true))
                .withMessageContaining("KEEL_OPENAI_API_KEY");
    }

    @Test
    void aModelThatCallsToolsOnlyAtSomeEffortsDoesNotStartAtAnother() {
        // K-1486: gpt-6-luna's Chat Completions take function calling only with reasoning_effort none (its model page); the coach always
        // offers tools (ADR-277 #5), so another effort — or none set, the model's default (medium) — would fail every turn. Fail at start.
        Map<String, java.util.List<String>> efforts = Map.of("gpt-6-luna", java.util.List.of("none"));
        CoachProperties luna = new CoachProperties("openai", "OpenAI", "gpt-6-luna", 600, null, null, TYPES, 2000, 400);

        assertThat(LanguageModelConfiguration.languageModel(luna, true, new OpenAiProperties("sk-test-key", null, null, null, "none", efforts)))
                .isInstanceOf(OpenAiLanguageModel.class);
        for (String effort : new String[] {"low", "medium", "minimal", "NONE "}) {
            assertThatIllegalStateException().isThrownBy(() -> LanguageModelConfiguration.languageModel(luna, true,
                    new OpenAiProperties("sk-test-key", null, null, null, effort, efforts))).withMessageContaining("gpt-6-luna")
                    .withMessageContaining("none").withMessageContaining("KEEL_COACH_OPENAI_REASONINGEFFORT");
        }
        assertThatIllegalStateException().as("unset is the model's default, not none").isThrownBy(() -> LanguageModelConfiguration.languageModel(luna, true,
                new OpenAiProperties("sk-test-key", null, null, null, null, efforts))).withMessageContaining("gpt-6-luna");
        assertThatIllegalStateException().as("blank is unset").isThrownBy(() -> LanguageModelConfiguration.languageModel(luna, true,
                new OpenAiProperties("sk-test-key", null, null, null, " ", efforts)));
        // A dated snapshot of the same model is held to the same efforts until its own page says otherwise.
        CoachProperties dated = new CoachProperties("openai", "OpenAI", "gpt-6-luna-2027-01-15", 600, null, null, TYPES, 2000, 400);
        assertThatIllegalStateException().isThrownBy(() -> LanguageModelConfiguration.languageModel(dated, true,
                new OpenAiProperties("sk-test-key", null, null, null, "low", efforts)));
        // A model the list does not name is not held to it; nor is a coach without OpenAI.
        CoachProperties other = new CoachProperties("openai", "OpenAI", "gpt-6-lunar", 600, null, null, TYPES, 2000, 400);
        assertThat(LanguageModelConfiguration.languageModel(other, true, new OpenAiProperties("sk-test-key", null, null, null, "low", efforts)))
                .isInstanceOf(OpenAiLanguageModel.class);
        assertThat(LanguageModelConfiguration.languageModel(properties("off"), true, new OpenAiProperties(null, null, null, null, "low", efforts)))
                .isInstanceOf(OffLanguageModel.class);
    }

    @Test
    void theEffortsTheServerHoldsAModelToAreItsOwnFiles() {
        // The list is configuration (K2), read from the model's page (K6); a model named with no effort is a mistake, not "any".
        assertThatIllegalStateException().isThrownBy(() -> new OpenAiProperties(null, null, null, null, null, Map.of("gpt-6-luna", java.util.List.of())))
                .withMessageContaining("tool-efforts");
        new ApplicationContextRunner().withInitializer(new org.springframework.boot.test.context.ConfigDataApplicationContextInitializer())
                .withPropertyValues("spring.config.location=classpath:/", "spring.profiles.active=local").withUserConfiguration(LanguageModelConfiguration.class)
                .run(context -> assertThat(context.getBean(OpenAiProperties.class)).satisfies(bound -> {
                    assertThat(bound.toolEfforts()).containsEntry("gpt-6-luna", java.util.List.of("none"));
                    assertThat(bound.reasoningEffort()).isEqualTo("none");
                }));
    }

    @Test
    void inProductionTheFakeDoesNotStart() {
        assertThatIllegalStateException().isThrownBy(() -> LanguageModelConfiguration.languageModel(properties("fake"), true))
                .withMessageContaining("fake").withMessageContaining("production");
    }

    @Test
    void offIsAModelThatNeverAnswersAndKeepsNothing() {
        LanguageModel off = LanguageModelConfiguration.languageModel(properties("off"), true);
        assertThat(off).isInstanceOf(OffLanguageModel.class);
        assertThat(LanguageModelConfiguration.languageModel(properties("off"), false)).isInstanceOf(OffLanguageModel.class);

        // Never called while no AI consent can be given; if it were, it fails as a provider that is down — no reply made up.
        ModelRequest request = new ModelRequest(Purpose.EXPLAIN, "m", 400, "system", java.util.List.of(Turn.user("why?")));
        assertThatIllegalStateException().isThrownBy(() -> off.complete(request)).withMessageContaining("off");
        assertThat(OffLanguageModel.class.getDeclaredFields()).as("keeps nothing of a request").isEmpty();
    }

    @Test
    void theLimitsAndPricesAreRealOnes() {
        assertThatIllegalStateException().isThrownBy(() -> new CoachProperties("fake", "AI", "m", 0, BigDecimal.ZERO, BigDecimal.ZERO, TYPES, 2000, 400));
        assertThatIllegalStateException().isThrownBy(() -> new CoachProperties("fake", "AI", "m", null, BigDecimal.ZERO, BigDecimal.ZERO, TYPES, 2000, 400))
                .withMessageContaining("max-output");
        assertThatIllegalStateException().isThrownBy(() -> new CoachProperties("fake", "AI", "m", 400, new BigDecimal("-1"), BigDecimal.ZERO, TYPES, 2000, 400));
        assertThatIllegalStateException().isThrownBy(() -> new CoachProperties("fake", "AI", "m", 400, BigDecimal.ZERO, new BigDecimal("-1"), TYPES, 2000, 400));
        assertThatIllegalStateException().isThrownBy(() -> new CoachProperties("fake", "AI", " ", 400, BigDecimal.ZERO, BigDecimal.ZERO, TYPES, 2000, 400));
        assertThatIllegalStateException().isThrownBy(() -> new CoachProperties(null, "AI", "m", 400, BigDecimal.ZERO, BigDecimal.ZERO, TYPES, 2000, 400));
        // Every purpose names the data it carries, as the consent does (V2, K-505).
        assertThatIllegalStateException().isThrownBy(() -> new CoachProperties("fake", "AI", "m", 400, BigDecimal.ZERO, BigDecimal.ZERO,
                Map.of(Purpose.EXPLAIN, "coach question"), 2000, 400)).withMessageContaining("data-types");
        assertThatIllegalStateException().isThrownBy(() -> new CoachProperties("fake", "AI", "m", 400, BigDecimal.ZERO, BigDecimal.ZERO,
                Map.of(Purpose.EXPLAIN, " ", Purpose.PARSE_MEAL, "meal note", Purpose.PHOTO_MEAL, "meal photo"), 2000, 400));
        assertThatIllegalStateException().isThrownBy(() -> new CoachProperties("fake", "AI", "m", 400, BigDecimal.ZERO, BigDecimal.ZERO, TYPES, 2000, 0));
        // Who the calls go to, as the consent names it (V2): never left out.
        assertThatIllegalStateException().isThrownBy(() -> new CoachProperties("fake", " ", "m", 400, BigDecimal.ZERO, BigDecimal.ZERO, TYPES, 2000, 400));
    }

    @Test
    void aCallCostsItsTokensAtThePricesPerMillion() {
        // 1,200 in at 0.10 and 300 out at 0.40 per million tokens: 0.00012 + 0.00012 = 0.00024.
        assertThat(properties("fake").cost(new ModelReply("{}", 1200, 300))).isEqualByComparingTo("0.00024");
        assertThat(properties("fake").cost(new ModelReply("{}", 0, 0))).isEqualByComparingTo("0");
    }

    @Test
    void aServerWithoutTheCoachsSettingsDoesNotStart() {
        // Bound from keel.coach as the server binds it: nothing set, or the output limit left out, stops it with the reason.
        ApplicationContextRunner runner = new ApplicationContextRunner().withUserConfiguration(LanguageModelConfiguration.class);
        runner.run(context -> assertThat(context).hasFailed().getFailure().rootCause().hasMessageContaining("keel.coach needs a provider"));
        runner.withPropertyValues("keel.coach.provider=fake", "keel.coach.provider-name=Example AI", "keel.coach.model=m",
                        "keel.coach.input-price-per-million=0", "keel.coach.output-price-per-million=0",
                        "keel.coach.data-types.explain=coach question", "keel.coach.data-types.parse-meal=meal note", "keel.coach.data-types.photo-meal=meal photo",
                        "keel.coach.max-question-chars=2000", "keel.coach.max-reply-chars=400")
                .run(context -> assertThat(context).hasFailed().getFailure().rootCause().hasMessageContaining("max-output"));
        runner.withPropertyValues("keel.production=false", "keel.coach.provider=fake", "keel.coach.provider-name=Example AI", "keel.coach.model=m", "keel.coach.max-output=300",
                        "keel.coach.input-price-per-million=0.10", "keel.coach.output-price-per-million=0.40",
                        "keel.coach.data-types.explain=coach question", "keel.coach.data-types.parse-meal=meal note", "keel.coach.data-types.photo-meal=meal photo",
                        "keel.coach.max-question-chars=2000", "keel.coach.max-reply-chars=400")
                .run(context -> assertThat(context).hasSingleBean(LanguageModel.class).getBean(CoachProperties.class)
                        .satisfies(bound -> assertThat(bound.inputPricePerMillion()).isEqualByComparingTo("0.10")));
    }
}
