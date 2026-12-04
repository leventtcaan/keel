package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.env.SystemEnvironmentPropertySource;

/**
 * The coach's model as the server starts it from its own files (K-907): keel.production reaches the bean, so a lost or
 * renamed key cannot quietly let the fake run in production. No database, no web server.
 */
class ProductionStartTests {

    private static ApplicationContextRunner server(String profile) {
        return new ApplicationContextRunner().withInitializer(new ConfigDataApplicationContextInitializer())
                .withPropertyValues("spring.config.location=classpath:/", "spring.profiles.active=" + profile)
                .withUserConfiguration(LanguageModelConfiguration.class);
    }

    @Test
    void theVpsProfileStartsOnOpenAiWithItsKeyAndNotWithout() {
        // K1 (K-1487, ADR-277 Ek 10): was "starts with the coach off" until the launch. The file switches OpenAI on; the key never sits
        // in a file (V5), and without it the server does not start (the release then keeps the running one, deploy/release.sh).
        server("prod").withInitializer(context -> context.getEnvironment().getPropertySources().addFirst(new SystemEnvironmentPropertySource("environment",
                        Map.of("KEEL_OPENAI_API_KEY", "sk-test-key"))))
                .run(context -> assertThat(context).hasNotFailed().getBean(LanguageModel.class).isInstanceOf(OpenAiLanguageModel.class));
        server("prod").run(context -> assertThat(context).hasFailed().getFailure().rootCause().hasMessageContaining("KEEL_OPENAI_API_KEY"));
    }

    @Test
    void theCoachIsSwitchedOffByTheEnvironmentAlone() {
        // The way back (ADR-277, Geri dönmenin maliyeti): KEEL_COACH_PROVIDER=off, no release and no key needed.
        server("prod").withInitializer(context -> context.getEnvironment().getPropertySources()
                        .addFirst(new SystemEnvironmentPropertySource("environment", Map.of("KEEL_COACH_PROVIDER", "off"))))
                .run(context -> assertThat(context).hasNotFailed().getBean(LanguageModel.class).isInstanceOf(OffLanguageModel.class));
    }

    @Test
    void productionCountsGptSixLunaAtItsPricesAndAnyOtherModelAtTheHighEstimate() {
        // K-1482: the prices read on OpenAI's pricing page (application-prod.yml) are those of the model they were read for. K-1486: the
        // coach moved to gpt-6-luna (gpt-5-nano shuts down 11 Dec 2026), its prices read the same way; nano now counts at the high estimate.
        server("prod").withInitializer(context -> context.getEnvironment().getPropertySources().addFirst(new SystemEnvironmentPropertySource("environment",
                        Map.of("KEEL_COACH_PROVIDER", "openai", "KEEL_OPENAI_API_KEY", "sk-test-key", "KEEL_COACH_MODEL", "gpt-6-luna"))))
                .run(context -> assertThat(context.getBean(CoachProperties.class)).satisfies(coach -> {
                    assertThat(coach.priced()).isTrue();
                    // 10,000 in (8,000 of them cached) and 100 out: 2,000 × 0.10 + 8,000 × 0.01 + 100 × 0.50 per million = 0.00033.
                    assertThat(coach.cost(new ModelReply("{}", 10_000, 100, java.util.List.of(), 8_000))).isEqualByComparingTo("0.00033");
                }));
        server("prod").withInitializer(context -> context.getEnvironment().getPropertySources().addFirst(new SystemEnvironmentPropertySource("environment",
                        Map.of("KEEL_COACH_PROVIDER", "openai", "KEEL_OPENAI_API_KEY", "sk-test-key", "KEEL_COACH_MODEL", "gpt-5-nano-2025-08-07",
                                "KEEL_COACH_OPENAI_REASONINGEFFORT", "minimal"))))
                .run(context -> assertThat(context.getBean(CoachProperties.class).priced()).isFalse());
    }

    @Test
    void productionSwitchedOnIsGptSixLunaWithoutReasoningAndNoOtherEffortStarts() {
        // K-1486: switched on by the environment alone, the model and effort are the file's (gpt-6-luna, none); luna takes function calling
        // only with none (its model page), so an effort set otherwise in the environment stops the start rather than every turn.
        server("prod").withInitializer(context -> context.getEnvironment().getPropertySources().addFirst(new SystemEnvironmentPropertySource("environment",
                        Map.of("KEEL_COACH_PROVIDER", "openai", "KEEL_OPENAI_API_KEY", "sk-test-key"))))
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context.getBean(CoachProperties.class).model()).isEqualTo("gpt-6-luna");
                    assertThat(context.getBean(OpenAiProperties.class).reasoningEffort()).isEqualTo("none");
                });
        // Named as the server's own environment is, so the variable binds the way the VPS binds it (relaxed: REASONINGEFFORT, no underscore).
        server("prod").withInitializer(context -> context.getEnvironment().getPropertySources().addFirst(new SystemEnvironmentPropertySource(
                        org.springframework.core.env.StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME,
                        Map.of("KEEL_COACH_PROVIDER", "openai", "KEEL_OPENAI_API_KEY", "sk-test-key", "KEEL_COACH_OPENAI_REASONINGEFFORT", "low"))))
                .run(context -> assertThat(context).hasFailed().getFailure().rootCause().hasMessageContaining("gpt-6-luna")
                        .hasMessageContaining("KEEL_COACH_OPENAI_REASONINGEFFORT"));
    }

    @Test
    void theFakeSetFromTheEnvironmentDoesNotStartInProduction() {
        server("prod").withInitializer(context -> context.getEnvironment().getPropertySources()
                        .addFirst(new SystemEnvironmentPropertySource("environment", Map.of("KEEL_COACH_PROVIDER", "fake"))))
                .run(context -> assertThat(context).hasFailed().getFailure().rootCause().hasMessageContaining("does not run in production"));
    }

    @Test
    void aServerStartedWithoutAProfileDoesNotStart() {
        // Production by default, with the base file's fake: forgetting SPRING_PROFILES_ACTIVE stops the start.
        server("").run(context -> assertThat(context).hasFailed().getFailure().rootCause().hasMessageContaining("does not run in production"));
    }

    @Test
    void localDevelopmentHasTheFake() {
        server("local").run(context -> assertThat(context).hasNotFailed().getBean(LanguageModel.class).isInstanceOf(FakeLanguageModel.class));
    }
}
