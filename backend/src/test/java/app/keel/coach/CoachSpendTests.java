package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalStateException;

import java.io.ByteArrayInputStream;
import app.keel.shared.AccountId;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;

/**
 * What the model costs and the monthly budget (ADR-092 #4): every call counted at the prices, or at the high estimate while
 * the prices are not known — never at nothing; once the month has cost the budget the coach answers in the engine's words, until
 * the month turns.
 */
class CoachSpendTests {

    private static final Map<Purpose, String> TYPES = Map.of(Purpose.EXPLAIN, "coach question", Purpose.PARSE_MEAL, "meal note", Purpose.PHOTO_MEAL,
            "meal photo");

    private static final class Ledger implements SpendLedger {
        final Map<LocalDate, BigDecimal> months = new HashMap<>();
        boolean broken;

        @Override
        public BigDecimal spent(LocalDate month) {
            return months.getOrDefault(month, BigDecimal.ZERO);
        }

        @Override
        public void add(LocalDate month, int inputTokens, int outputTokens, BigDecimal costUsd) {
            if (broken) {
                throw new IllegalStateException("database down");
            }
            months.merge(month, costUsd, BigDecimal::add);
        }
    }

    private static final class Accounts implements AccountSpend {
        final Map<String, BigDecimal> spent = new HashMap<>();

        @Override
        public BigDecimal spent(AccountId account, LocalDate month) {
            return spent.getOrDefault(account.value() + "/" + month, BigDecimal.ZERO);
        }

        @Override
        public void add(AccountId account, LocalDate month, BigDecimal costUsd) {
            spent.merge(account.value() + "/" + month, costUsd, BigDecimal::add);
        }
    }

    private static final AccountId ME = new AccountId(java.util.UUID.fromString("00000000-0000-4000-8000-000000000001"));

    private static CoachProperties priced() {
        return new CoachProperties("fake", "Example AI", "m", 400, new BigDecimal("0.10"), new BigDecimal("0.40"), TYPES, 2000, 400);
    }

    private static CoachProperties unpriced() {
        return new CoachProperties("fake", "Example AI", "m", 400, null, null, TYPES, 2000, 400);
    }

    private static Clock at(String instant) {
        return Clock.fixed(Instant.parse(instant), ZoneOffset.UTC);
    }

    private static final CoachLimits LIMITS = new CoachLimits(new BigDecimal("1.00"), new BigDecimal("0.30"));

    @Test
    void aCallCostsItsTokensAtThePricesOrTheHighEstimateWhenTheyAreUnknown() {
        ModelReply reply = new ModelReply("{}", 1_000_000, 500_000);

        assertThat(new CoachSpend(new Ledger(), new Accounts(), priced(), LIMITS, at("2026-12-10T10:00:00Z")).costOf(reply)).isEqualByComparingTo("0.30"); // 0.10 + 0.40 * 0.5
        assertThat(new CoachSpend(new Ledger(), new Accounts(), unpriced(), LIMITS, at("2026-12-10T10:00:00Z")).costOf(new ModelReply("{}", 1, 1))).isEqualByComparingTo("0.30");
        assertThat(unpriced().priced()).isFalse();
    }

    @Test
    void theBudgetIsSpentWhenTheMonthHasCostIt() {
        Ledger ledger = new Ledger();
        CoachSpend spend = new CoachSpend(ledger, new Accounts(), unpriced(), LIMITS, at("2026-12-10T10:00:00Z"));

        assertThat(spend.exhausted()).isFalse();
        for (int call = 0; call < 3; call++) {
            spend.record(ME, new ModelReply("{}", 100, 20));
        }
        assertThat(spend.exhausted()).as("0.90 of 1.00").isFalse();
        spend.record(ME, new ModelReply("{}", 100, 20));
        assertThat(spend.exhausted()).as("1.20 of 1.00").isTrue();
        assertThat(ledger.spent(LocalDate.of(2026, 12, 1))).isEqualByComparingTo("1.20");
    }

    @Test
    void theNextMonthStartsAgain() {
        Ledger ledger = new Ledger();
        ledger.months.put(LocalDate.of(2026, 12, 1), new BigDecimal("5"));

        assertThat(new CoachSpend(ledger, new Accounts(), priced(), LIMITS, at("2026-12-31T23:59:59Z")).exhausted()).isTrue();
        assertThat(new CoachSpend(ledger, new Accounts(), priced(), LIMITS, at("2027-01-01T00:00:00Z")).exhausted()).isFalse();
    }

    @Test
    void aLedgerThatCannotBeWrittenDoesNotLoseTheAnswer() {
        Ledger ledger = new Ledger();
        ledger.broken = true;

        new CoachSpend(ledger, new Accounts(), priced(), LIMITS, at("2026-12-10T10:00:00Z")).record(ME, new ModelReply("{}", 1, 1)); // no exception
    }

    @Test
    void theLimitsComeFromTheParameterFileAndMustBeAboveZero() {
        CoachLimits real = CoachLimits.fromClasspath();
        assertThat(real.monthlyBudgetUsd()).isPositive();
        assertThat(real.unpricedCallCostUsd()).isPositive();

        for (String bad : new String[] {"0", "-1", "'20'", "~"}) {
            String yaml = "parameters:\n  - key: coach_monthly_budget_usd\n    value: " + bad + "\n  - key: coach_unpriced_call_cost_usd\n    value: 0.01\n";
            assertThatIllegalStateException().as(bad).isThrownBy(() -> CoachLimits.fromYaml(new ByteArrayInputStream(yaml.getBytes(StandardCharsets.UTF_8))));
        }
        assertThatIllegalStateException().isThrownBy(() -> CoachLimits.fromYaml(new ByteArrayInputStream(
                "parameters:\n  - key: coach_monthly_budget_usd\n    value: 20\n".getBytes(StandardCharsets.UTF_8)))).withMessageContaining("coach_unpriced_call_cost_usd");
    }

    @Test
    void pricesAreBothSetOrNeitherAndNeverNegative() {
        assertThatIllegalStateException().isThrownBy(() -> new CoachProperties("fake", "A", "m", 400, new BigDecimal("0.1"), null, TYPES, 2000, 400));
        assertThatIllegalStateException().isThrownBy(() -> new CoachProperties("fake", "A", "m", 400, null, new BigDecimal("0.1"), TYPES, 2000, 400));
        assertThatIllegalStateException().isThrownBy(() -> unpriced().cost(new ModelReply("{}", 1, 1)));
    }

    @Test
    void oneAccountsOwnCapStopsItAndNotTheOthers() {
        Accounts accounts = new Accounts();
        AccountId other = new AccountId(java.util.UUID.fromString("00000000-0000-4000-8000-000000000002"));
        CoachSpend spend = new CoachSpend(new Ledger(), accounts, unpriced(), new CoachLimits(new BigDecimal("100"), new BigDecimal("0.30"), 30, 6, 50, 10, 200, 3, new BigDecimal("0.50")),
                at("2026-12-10T10:00:00Z"));

        assertThat(spend.exhausted(ME)).isFalse();
        spend.record(ME, new ModelReply("{}", 1, 1));
        assertThat(spend.exhausted(ME)).as("0.30 of 0.50").isFalse();
        spend.record(ME, new ModelReply("{}", 1, 1));
        assertThat(spend.exhausted(ME)).as("0.60 of 0.50").isTrue();
        assertThat(spend.exhausted(other)).as("the month's budget for everyone is far off").isFalse();
        assertThat(spend.exhausted()).isFalse();
    }

    @Test
    void aCallThatWentOutAndFailedCountsAtTheHighEstimateForTheMonthAndTheAccount() {
        Ledger ledger = new Ledger();
        Accounts accounts = new Accounts();
        CoachSpend spend = new CoachSpend(ledger, accounts, priced(), LIMITS, at("2026-12-10T10:00:00Z"));

        spend.recordFailed(ME);

        assertThat(ledger.spent(LocalDate.of(2026, 12, 1))).isEqualByComparingTo("0.30");
        assertThat(accounts.spent(ME, LocalDate.of(2026, 12, 1))).isEqualByComparingTo("0.30");
    }

    @Test
    void aRealProviderWithAPriceOfNothingDoesNotStart() {
        assertThatIllegalStateException().isThrownBy(() -> new CoachProperties("openai", "OpenAI", "m", 400, BigDecimal.ZERO, new BigDecimal("0.4"), TYPES, 2000, 400))
                .withMessageContaining("more than zero");
        assertThatIllegalStateException().isThrownBy(() -> new CoachProperties("openai", "OpenAI", "m", 400, new BigDecimal("0.1"), BigDecimal.ZERO, TYPES, 2000, 400));
        // Unset is the high estimate; a real price is fine; the fake and off are free by nature.
        assertThat(new CoachProperties("openai", "OpenAI", "m", 400, null, null, TYPES, 2000, 400).priced()).isFalse();
        assertThat(new CoachProperties("openai", "OpenAI", "m", 400, new BigDecimal("0.05"), new BigDecimal("0.4"), TYPES, 2000, 400).priced()).isTrue();
        assertThat(new CoachProperties("fake", "AI", "m", 400, BigDecimal.ZERO, BigDecimal.ZERO, TYPES, 2000, 400).priced()).isTrue();
    }

    private static final String NANO = "gpt-5-nano-2025-08-07";

    private static CoachProperties nano(String model, BigDecimal cachedPrice) {
        return new CoachProperties("openai", "OpenAI", model, 600, new BigDecimal("0.05"), cachedPrice, new BigDecimal("0.40"), NANO, TYPES, 2000, 400);
    }

    @Test
    void theCachedPartOfThePromptCostsTheCachedPriceAndWithoutOneTheInputPrice() {
        // K-1482: 200k uncached + 800k cached input, 100k output = 0.05 * 0.2 + 0.005 * 0.8 + 0.40 * 0.1.
        ModelReply reply = new ModelReply("{}", 1_000_000, 100_000, java.util.List.of(), 800_000);

        assertThat(nano(NANO, new BigDecimal("0.005")).cost(reply)).isEqualByComparingTo("0.054");
        assertThat(nano(NANO, null).cost(reply)).as("no cached price: every input token at the input price").isEqualByComparingTo("0.09");
        assertThat(new CoachSpend(new Ledger(), new Accounts(), nano(NANO, new BigDecimal("0.005")), LIMITS, at("2026-12-10T10:00:00Z")).costOf(reply))
                .isEqualByComparingTo("0.054");
    }

    @Test
    void pricesCountOnlyForTheModelTheyWereReadFor() {
        // K-1482: the prices are gpt-5-nano's; a server switched to another model by its environment counts each call at the high estimate
        // until that model's prices are read and set, never at another model's.
        assertThat(nano(NANO, new BigDecimal("0.005")).priced()).isTrue();
        assertThat(nano("gpt-6-luna", new BigDecimal("0.005")).priced()).isFalse();
        assertThat(new CoachSpend(new Ledger(), new Accounts(), nano("gpt-6-luna", new BigDecimal("0.005")), LIMITS, at("2026-12-10T10:00:00Z"))
                .costOf(new ModelReply("{}", 1_000_000, 1_000_000))).isEqualByComparingTo("0.30");
    }

    @Test
    void aCachedPriceIsOneMoreOfThePricesNeverNegativeAndNeverAlone() {
        assertThatIllegalStateException().isThrownBy(() -> nano(NANO, new BigDecimal("-0.001")));
        assertThatIllegalStateException().isThrownBy(() -> new CoachProperties("openai", "OpenAI", NANO, 600, null, new BigDecimal("0.005"), null, NANO, TYPES,
                2000, 400));
        assertThatIllegalStateException().isThrownBy(() -> nano(NANO, BigDecimal.ZERO)).withMessageContaining("more than zero");
        org.assertj.core.api.Assertions.assertThatIllegalArgumentException().isThrownBy(() -> new ModelReply("{}", 10, 1, java.util.List.of(), 11));
        org.assertj.core.api.Assertions.assertThatIllegalArgumentException().isThrownBy(() -> new ModelReply("{}", 10, 1, java.util.List.of(), -1));
    }
}
