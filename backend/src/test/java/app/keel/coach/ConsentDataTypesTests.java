package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.consent.ConsentTextVersions;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Consumer;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Bindable;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.env.Environment;

/**
 * The AI consent names every kind of data the coach can send (K-1483, ADR-277 #9, V2, Apple 5.1.2(i)): the server's own list
 * (application.yml › keel.consent.third-party-ai.data-types, read as the server reads it, without the tests' config) holds each
 * tool's type (data/coach/tools.json) and the type of each purpose the app still uses, and nothing the app no longer sends (the
 * retired meal photo, #971). A tool whose type the list misses is never offered; a type the list names that nothing sends would
 * ask the user to agree to more than goes. The phone's ai-consent-text test holds the same list against the consent text.
 */
class ConsentDataTypesTests {

    private static ApplicationContextRunner server(String profile) {
        return new ApplicationContextRunner().withInitializer(new ConfigDataApplicationContextInitializer())
                .withPropertyValues("spring.config.location=classpath:/", "spring.profiles.active=" + profile);
    }

    private static void environment(String profile, Consumer<Environment> check) {
        server(profile).run(context -> check.accept(context.getEnvironment()));
    }

    private static List<String> consented(Environment env) {
        return Binder.get(env).bind("keel.consent.third-party-ai.data-types", Bindable.listOf(String.class)).orElse(List.of());
    }

    private static Map<String, String> purposes(Environment env) {
        return Binder.get(env).bind("keel.coach.data-types", Bindable.mapOf(String.class, String.class)).get();
    }

    @Test
    void everyToolsTypeIsNamedByTheConsent() {
        Set<String> carried = new HashSet<>();
        ToolDefinitions.declaredFromClasspath().values().forEach(tool -> carried.add(tool.dataType()));
        assertThat(carried).as("the tools carry these").isNotEmpty();
        environment("prod", env -> assertThat(consented(env)).containsAll(carried));
    }

    @Test
    void theConsentNamesWhatGoesAndNothingElse() {
        environment("prod", env -> {
            Set<String> sent = new HashSet<>();
            ToolDefinitions.declaredFromClasspath().values().forEach(tool -> sent.add(tool.dataType()));
            Map<String, String> purposes = purposes(env);
            // A question about a call, and a meal written in words (the coach's meal chip, /v1/meals/parse).
            sent.add(purposes.get("explain"));
            sent.add(purposes.get("parse-meal"));
            assertThat(consented(env)).doesNotHaveDuplicates().containsExactlyInAnyOrderElementsOf(sent);
            // The meal photo is retired (#971): the consent does not name it, so a photo can never go even if asked for.
            assertThat(consented(env)).doesNotContain(purposes.get("photo-meal"));
        });
    }

    @Test
    void theConsentIsToTheCoachsProviderForTheNewAppOnly() {
        // K1 (K-1487, ADR-277 Ek 10): was "the list alone opens nothing" (no provider) until the launch. The consent names the provider
        // the coach sends to (V2: a grant to another name would let no call go), and only an app at the minimum build is offered it
        // (ConsentProperties.offered).
        environment("prod", env -> {
            assertThat(consented(env)).isNotEmpty();
            assertThat(env.getProperty("keel.consent.third-party-ai.provider")).isNotBlank().isEqualTo(env.getProperty("keel.coach.provider-name"));
            assertThat(env.getProperty("keel.consent.third-party-ai.min-app-build", Integer.class)).isPositive();
            assertThat(env.getProperty("keel.consent.versions.THIRD_PARTY_AI")).isEqualTo(ConsentTextVersions.THIRD_PARTY_AI);
        });
    }
}
