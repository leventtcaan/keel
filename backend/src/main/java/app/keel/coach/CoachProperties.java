package app.keel.coach;

import java.math.BigDecimal;
import java.math.MathContext;
import java.util.EnumSet;
import java.util.Map;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.ConstructorBinding;

/**
 * Which language model the coach uses and what it costs (K-503, keel.coach; ADR-004: never in code, K2). {@code provider}
 * names an adapter the server has; {@code providerName} is who it sends to, as the AI consent names it (V2: a call goes
 * only where the user agreed); {@code dataTypes} what each purpose carries, as the consent names it; a question and a
 * reply's longest length in characters (K-505). The provider ("fake" until K-511 chooses one, ADR-041); the output limit is in tokens; prices are
 * per million tokens, as providers list them (unset until checked on the provider's page). A missing or impossible value stops the server from starting.
 *
 * <p>K-1482: the cached part of a prompt has its own price ({@code cachedInputPricePerMillion}; unset, it costs the input price), and the
 * prices are those of {@code pricedModel}, the model they were read for: a server whose model is another counts each call at the high
 * estimate until that model's prices are set (unset, the prices are the model's, whichever it is).
 */
@ConfigurationProperties("keel.coach")
record CoachProperties(String provider, String providerName, String model, Integer maxOutput, BigDecimal inputPricePerMillion,
        BigDecimal cachedInputPricePerMillion, BigDecimal outputPricePerMillion, String pricedModel, Map<Purpose, String> dataTypes, Integer maxQuestionChars,
        Integer maxReplyChars) {

    private static final BigDecimal MILLION = BigDecimal.valueOf(1_000_000);

    @ConstructorBinding
    CoachProperties {
        if (provider == null || provider.isBlank() || providerName == null || providerName.isBlank() || model == null || model.isBlank()) {
            throw new IllegalStateException("keel.coach needs a provider, the provider's name as the AI consent states it, and a model");
        }
        if (maxOutput == null || maxOutput < 1) {
            throw new IllegalStateException("keel.coach.max-output (tokens) must be at least 1, was " + maxOutput);
        }
        if (dataTypes == null || !dataTypes.keySet().containsAll(EnumSet.allOf(Purpose.class))
                || dataTypes.values().stream().anyMatch(type -> type == null || type.isBlank())) {
            throw new IllegalStateException("keel.coach.data-types names, for every purpose, the data the AI consent calls it (V2)");
        }
        // A real provider is paid by the token: a price of nothing is a mistake, and the budget would count it as free (ADR-092 #4).
        if ("openai".equals(provider) && ((inputPricePerMillion != null && inputPricePerMillion.signum() == 0)
                || (outputPricePerMillion != null && outputPricePerMillion.signum() == 0)
                || (cachedInputPricePerMillion != null && cachedInputPricePerMillion.signum() == 0))) {
            throw new IllegalStateException("keel.coach prices for openai are more than zero (unset, until checked, counts each call at the high estimate)");
        }
        dataTypes = Map.copyOf(dataTypes);
        if (maxQuestionChars == null || maxQuestionChars < 1 || maxReplyChars == null || maxReplyChars < 1) {
            throw new IllegalStateException("keel.coach.max-question-chars and max-reply-chars are at least 1");
        }
        // A price not set is a price not known (ADR-092 #4: [doğrulanmadı] until checked): CoachSpend then counts each call at the
        // parameter's high estimate, never at nothing.
        if ((inputPricePerMillion != null && inputPricePerMillion.signum() < 0) || (outputPricePerMillion != null && outputPricePerMillion.signum() < 0)
                || (cachedInputPricePerMillion != null && cachedInputPricePerMillion.signum() < 0)
                || (inputPricePerMillion == null) != (outputPricePerMillion == null) || (cachedInputPricePerMillion != null && inputPricePerMillion == null)) {
            throw new IllegalStateException("keel.coach prices are per million tokens, 0 or more, input and output both set or neither, a cached price only with them");
        }
    }

    /** Prices for whatever model is set, every input token at the input price (before K-1482). */
    CoachProperties(String provider, String providerName, String model, Integer maxOutput, BigDecimal inputPricePerMillion, BigDecimal outputPricePerMillion,
            Map<Purpose, String> dataTypes, Integer maxQuestionChars, Integer maxReplyChars) {
        this(provider, providerName, model, maxOutput, inputPricePerMillion, null, outputPricePerMillion, null, dataTypes, maxQuestionChars, maxReplyChars);
    }

    /** Whether the prices are known (set) for the model the coach uses. */
    boolean priced() {
        return inputPricePerMillion != null && (pricedModel == null || pricedModel.isBlank() || pricedModel.equals(model));
    }

    /** What a reply cost at these prices — the cached input at its own price when one is set; only when {@link #priced}. */
    BigDecimal cost(ModelReply reply) {
        if (!priced()) {
            throw new IllegalStateException("keel.coach prices are not set for " + model);
        }
        BigDecimal cachedPrice = cachedInputPricePerMillion != null ? cachedInputPricePerMillion : inputPricePerMillion;
        return inputPricePerMillion.multiply(BigDecimal.valueOf(reply.inputTokens() - reply.cachedInputTokens()))
                .add(cachedPrice.multiply(BigDecimal.valueOf(reply.cachedInputTokens())))
                .add(outputPricePerMillion.multiply(BigDecimal.valueOf(reply.outputTokens())))
                .divide(MILLION, MathContext.DECIMAL64);
    }
}
