package app.keel.consent;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.Set;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * The version of each consent text the app shows now (K-204). A grant names the version the user saw; the current one is
 * accepted, and an earlier one the current covers (ADR-275: an app still in the store shows it). The texts are in data/copy/en.json › consent.*; while their version ends in "-draft" they wait for
 * the product owner's approval (ADR-020). `covers` lists, per consent, earlier texts a grant still stands for: texts that
 * asked for more than the current one (the product owner, 29 Nov: Apple Health 2 reads less than 1-draft, so no one is asked again).
 * Never the AI consent: its grant names a provider and data.
 */
@ConfigurationProperties("keel.consent")
record ConsentProperties(Map<ConsentKind, String> versions, Map<ConsentKind, List<String>> covers, ThirdPartyAi thirdPartyAi) {

    /**
     * The AI provider the server sends to, and what it sends (V2, Apple 5.1.2(i)): a consent is to exactly these. Absent
     * until the provider is chosen (K-511) — until then the AI consent cannot be given. {@code minAppBuild}, when set, is the
     * first app build the AI is offered to (K-1487, ADR-277 Ek 10): the builds before it see the server as if it had no provider.
     */
    record ThirdPartyAi(String provider, List<String> dataTypes, Integer minAppBuild) {
    }

    Optional<ThirdPartyAi> ai() {
        return Optional.ofNullable(thirdPartyAi).filter(ai -> ai.provider() != null && ai.dataTypes() != null && !ai.dataTypes().isEmpty());
    }

    /**
     * The AI as offered to the app that asks ({@code build}, AppBuild): the server's provider and data for a build at or above the
     * minimum, or for any request when no minimum is set; nothing for an older app, or one that does not say its build.
     */
    Optional<ThirdPartyAi> offered(OptionalInt build) {
        return ai().filter(ai -> ai.minAppBuild() == null || (build.isPresent() && build.getAsInt() >= ai.minAppBuild()));
    }

    /** Whether a consent record is to what the app states now: the current text, and for the AI, the current provider and data. */
    boolean current(ConsentKind kind, String textVersion, String provider, List<String> dataTypes) {
        if (textVersion == null || !textVersion.equals(versions.get(kind))) {
            return false;
        }
        if (kind != ConsentKind.THIRD_PARTY_AI) {
            return provider == null && dataTypes == null;
        }
        return ai().filter(ai -> ai.provider().equals(provider) && dataTypes != null
                && Set.copyOf(dataTypes).equals(Set.copyOf(ai.dataTypes())) && dataTypes.size() == ai.dataTypes().size()).isPresent();
    }

    /** Whether a kept grant still stands: to the current text, or to an earlier one the current text covers (never the AI's). */
    boolean holds(ConsentKind kind, String textVersion, String provider, List<String> dataTypes) {
        if (current(kind, textVersion, provider, dataTypes)) {
            return true;
        }
        return kind != ConsentKind.THIRD_PARTY_AI && provider == null && dataTypes == null && covers != null
                && covers.getOrDefault(kind, List.of()).contains(textVersion);
    }
}
