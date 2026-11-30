package app.keel.decision;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.consent.ConsentTextVersions;
import app.keel.identity.TestSessions;
import app.keel.persistence.PostgresTestConfiguration;
import app.keel.shared.AccountId;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.json.JsonMapper;

/**
 * The next call's weigh-in block (K-1278, contract FirstWeeks.weighInWeek / Consistency.weighInWeek) turns on the user's own
 * calendar, not the server's: at moments that are already the next day in Istanbul (UTC+3) but still the day before in UTC.
 * A Monday check-in: the call made on Monday has read that day, so the next block runs Tuesday to the next Monday, and a
 * weigh-in at 00:30 Tuesday in Istanbul (21:30 Monday in UTC) is the new block's first day. The clock is the application's,
 * set by each test to the latest such moment before now (the onboarding is written by the database's own now()), so the
 * result never depends on when the suite runs.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import({PostgresTestConfiguration.class, WeighInWeekZoneTests.Clocks.class})
class WeighInWeekZoneTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final ZoneId ISTANBUL = ZoneId.of("Europe/Istanbul");

    /** The application's clock, set by each test. */
    static final class SettableClock extends Clock {

        private volatile Instant now = Instant.now();

        void set(Instant moment) {
            now = moment;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return Clock.fixed(now, zone);
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    @TestConfiguration
    static class Clocks {

        @Bean
        @Primary
        SettableClock settableClock() {
            return new SettableClock();
        }
    }

    @Autowired
    MockMvcTester mvc;

    @Autowired
    ApplicationContext context;

    @Autowired
    SettableClock clock;

    @Autowired
    JdbcClient jdbc;

    @Test
    void justAfterMidnightOnTuesdayInIstanbulTheWeighInOpensTheNewBlock() throws Exception {
        // 21:30 UTC Monday is 00:30 Tuesday in Istanbul: Monday's call is made, the next block is Tuesday to next Monday.
        Instant moment = latest(DayOfWeek.MONDAY, LocalTime.of(21, 30));
        LocalDate tuesday = moment.atZone(ISTANBUL).toLocalDate();
        assertThat(tuesday.getDayOfWeek()).isEqualTo(DayOfWeek.TUESDAY);
        clock.set(moment.minus(java.time.Duration.ofHours(15))); // Monday 09:30 in Istanbul: the week's call is made
        AccountId account = afterTheCallOn();
        clock.set(moment);

        weighIn(account, moment.minusSeconds(1));

        Map<String, Object> block = block(account);
        assertThat(block).containsEntry("from", tuesday.toString()).containsEntry("to", tuesday.plusDays(6).toString());
        assertThat(block.get("weighedDays")).as("Tuesday's in Istanbul, though it is still Monday in UTC").isEqualTo(List.of(tuesday.toString()));
    }

    @Test
    void justAfterMidnightOnMondayInIstanbulTheBlockEndsTodayAndHasTheWeighIn() throws Exception {
        // 21:30 UTC Sunday is 00:30 Monday in Istanbul: last week's call is made; this Monday is the next call's day and the
        // block's last, so a weigh-in now counts for it (in UTC it would be Sunday's, still the same block: the end decides).
        Instant moment = latest(DayOfWeek.SUNDAY, LocalTime.of(21, 30));
        LocalDate monday = moment.atZone(ISTANBUL).toLocalDate();
        assertThat(monday.getDayOfWeek()).isEqualTo(DayOfWeek.MONDAY);
        clock.set(moment.minus(java.time.Duration.ofDays(7))); // last Monday 00:30 in Istanbul: that week's call is made
        AccountId account = afterTheCallOn();
        clock.set(moment);

        weighIn(account, moment.minusSeconds(1));

        Map<String, Object> block = block(account);
        assertThat(block).containsEntry("from", monday.minusDays(6).toString()).containsEntry("to", monday.toString());
        assertThat(block.get("weighedDays")).isEqualTo(List.of(monday.toString()));
    }

    @Test
    void justBeforeMidnightOnSundayInIstanbulTheWeighInIsSundaysInTheBlockThatEndsTomorrow() throws Exception {
        // 20:59 UTC Sunday is 23:59 Sunday in Istanbul: tomorrow is the call's day; today's weigh-in is in its block.
        Instant moment = latest(DayOfWeek.SUNDAY, LocalTime.of(20, 59));
        LocalDate sunday = moment.atZone(ISTANBUL).toLocalDate();
        assertThat(sunday.getDayOfWeek()).isEqualTo(DayOfWeek.SUNDAY);
        clock.set(moment.minus(java.time.Duration.ofDays(6))); // last Monday 23:59 in Istanbul: that week's call is made
        AccountId account = afterTheCallOn();
        clock.set(moment);

        weighIn(account, moment.minusSeconds(1));

        Map<String, Object> block = block(account);
        assertThat(block).containsEntry("from", sunday.minusDays(5).toString()).containsEntry("to", sunday.plusDays(1).toString());
        assertThat(block.get("weighedDays")).isEqualTo(List.of(sunday.toString()));
    }

    /** The latest moment before now (by more than a minute) that is {@code time} UTC on {@code day}. */
    private static Instant latest(DayOfWeek day, LocalTime time) {
        ZonedDateTime now = Instant.now().minusSeconds(60).atZone(ZoneOffset.UTC);
        ZonedDateTime at = now.with(TemporalAdjusters.previousOrSame(day)).with(time);
        return (at.isAfter(now) ? at.minusWeeks(1) : at).toInstant();
    }

    /** An account two weeks in, checking in on Mondays in Istanbul, whose check-in is answered (its call made) at the clock's moment. */
    private AccountId afterTheCallOn() {
        AccountId account = TestSessions.newAccount();
        send(account, "PUT", "/v1/consents/HEALTH_DATA", Map.of("textVersion", ConsentTextVersions.HEALTH_DATA));
        send(account, "PUT", "/v1/profile", Map.of("goal", "LOSE_FAT", "sex", "MALE", "heightCm", 180, "birthYear", 1996,
                "programChoice", "BUILD_ONE_FOR_ME", "units", "METRIC",
                "schedule", Map.of("trainingDays", List.of("MONDAY", "THURSDAY"), "checkInDay", "MONDAY", "timeZone", ISTANBUL.getId())));
        // Onboarded four weeks back by the database's own clock: well before any moment these tests set (at most two weeks back).
        jdbc.sql("update profile.profile set onboarded_at = now() - interval '28 days' where account_id = :a").param("a", account.value()).update();
        LocalDate today = clock.instant().atZone(ISTANBUL).toLocalDate();
        send(account, "POST", "/v1/check-ins/current/answers", Map.of("clientId", UUID.randomUUID(),
                "weekOf", CheckInWeek.weekOf(today, DayOfWeek.MONDAY).toString(), "answers", List.of()));
        return account;
    }

    private void weighIn(AccountId account, Instant at) {
        send(account, "POST", "/v1/weigh-ins", Map.of("clientId", UUID.randomUUID(), "measuredAt", at.toString(), "kg", 82.0, "source", "MANUAL"));
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> block(AccountId account) throws Exception {
        MvcTestResult result = mvc.get().uri("/v1/consistency").header("Authorization", TestSessions.bearer(context, account)).exchange();
        assertThat(result).hasStatusOk();
        Map<String, Object> consistency = JSON.readValue(result.getResponse().getContentAsString(), Map.class);
        return (Map<String, Object>) consistency.get("weighInWeek");
    }

    private MvcTestResult send(AccountId account, String method, String uri, Object body) {
        var request = "PUT".equals(method) ? mvc.put() : mvc.post();
        MvcTestResult result = request.uri(uri).header("Authorization", TestSessions.bearer(context, account))
                .contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(body)).exchange();
        assertThat(result.getResponse().getStatus()).as(method + " " + uri).isLessThan(300);
        return result;
    }
}
