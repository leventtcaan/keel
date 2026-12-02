package app.keel.subscription;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.persistence.PostgresTestConfiguration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * V75 (ADR-091 Ek 8): a "not yet" made on a read window gives its spend of the free call back, a held-back "not yet" opens, and
 * nothing else moves. On a database of its own, migrated to V74 with calls in it, then to V75; then V75's script run again by hand
 * changes nothing (idempotent).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@Import(PostgresTestConfiguration.class)
class NotYetFreeCallRefundTests {

    private static final LocalDate MONDAY = LocalDate.of(2026, 11, 2);

    @Autowired
    PostgreSQLContainer postgres;

    @Autowired
    JdbcClient jdbc;

    @Test
    void aNotYetOnAReadWindowGivesTheFreeCallBackToTheFirstRealCallAndNoNotYetStaysHeld() {
        String database = "refund_" + UUID.randomUUID().toString().replace("-", "");
        jdbc.sql("create database " + database).update();
        DriverManagerDataSource source = new DriverManagerDataSource(postgres.getJdbcUrl().replace("/" + postgres.getDatabaseName(), "/" + database),
                postgres.getUsername(), postgres.getPassword());
        Flyway.configure().dataSource(source).locations("classpath:db/migration").target("74").load().migrate();
        JdbcClient db = JdbcClient.create(source);

        // Her waist not entered: "fat estimate needed" spent her free call; the next real call was held back.
        UUID noWaist = UUID.randomUUID();
        call(db, noWaist, 0, "NO_DECISION_YET", "fat_estimate_needed", "CUT", 7, false);
        call(db, noWaist, 1, "ADJUST_CALORIES", "calorie_ladder_step", "CUT", 7, true);
        used(db, noWaist, 2);
        // "Wait one more week" past the free call: spent and held; the real call before it was the free one.
        UUID waited = UUID.randomUUID();
        call(db, waited, 0, "ADJUST_CALORIES", "calorie_ladder_step", "CUT", 7, false);
        call(db, waited, 1, "NO_DECISION_YET", "wait_one_more_week", "CUT", 7, true);
        used(db, waited, 2);
        // Never read the window: observing and the early data gap spent nothing, and keep their count.
        UUID early = UUID.randomUUID();
        call(db, early, 0, "NO_DECISION_YET", "observing", "MAINTENANCE", 7, false);
        call(db, early, 1, "NO_DECISION_YET", "data_insufficient", "CUT", 3, false);
        call(db, early, 2, "ADJUST_CALORIES", "calorie_ladder_step", "CUT", 7, false);
        used(db, early, 1);
        // The dense data a cut's step down needs (a week from the call): spent, then a real call held back after it.
        UUID sparse = UUID.randomUUID();
        call(db, sparse, 0, "NO_DECISION_YET", "data_insufficient", "CUT", 7, false);
        call(db, sparse, 1, "ADJUST_CALORIES", "calorie_ladder_step", "CUT", 7, true);
        call(db, sparse, 2, "ADJUST_CALORIES", "calorie_ladder_step", "CUT", 7, true);
        used(db, sparse, 3);

        Flyway.configure().dataSource(source).locations("classpath:db/migration").target("75").load().migrate();
        assertAfterTheRefund(db, noWaist, waited, early, sparse);

        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V75__subscription_not_yet_gives_the_free_call_back.sql")).execute(source);
        assertAfterTheRefund(db, noWaist, waited, early, sparse);
    }

    private static void assertAfterTheRefund(JdbcClient db, UUID noWaist, UUID waited, UUID early, UUID sparse) {
        assertThat(used(db, noWaist)).as("no waist").isEqualTo(1);
        assertThat(used(db, waited)).as("waited").isEqualTo(1);
        assertThat(used(db, early)).as("early").isEqualTo(1);
        assertThat(used(db, sparse)).as("sparse").isEqualTo(2);
        assertThat(db.sql("select count(*) from decision.weekly_call where held_back and decision -> 'action' ->> 'type' = 'NO_DECISION_YET'")
                .query(Long.class).single()).isZero();
        assertThat(heldWeeks(db, noWaist)).as("her first real call is the free one").isEmpty();
        assertThat(heldWeeks(db, waited)).as("the free one was the real call before").isEmpty();
        assertThat(heldWeeks(db, sparse)).as("only the place the not-yet took opens").containsExactly(MONDAY.plusWeeks(2));
        assertThat(db.sql("select count(*) from decision.weekly_call where application = 'APPLIED'").query(Long.class).single())
                .as("an opened call is kept as made, not applied").isZero();
    }

    private static java.util.List<LocalDate> heldWeeks(JdbcClient db, UUID account) {
        return db.sql("select week_of from decision.weekly_call where held_back and account_id = :a order by week_of").param("a", account)
                .query(LocalDate.class).list();
    }

    private static void call(JdbcClient db, UUID account, int week, String type, String rule, String phase, int reviewInDays, boolean held) {
        LocalDate day = MONDAY.plusWeeks(week);
        String decision = """
                {"action": {"type": "%s"}, "reasons": [{"rule": "%s", "source": {"reference": "arastirma/x.md#1", "tag": "LITERATURE"}}],
                 "confidence": "LOW", "nextReview": "%s", "copyKey": "decision.x"}""".formatted(type, rule, day.plusDays(reviewInDays));
        db.sql("""
                insert into decision.weekly_call (id, account_id, client_id, week_of, made_on, decided_at, parameters_hash, snapshot, decision,
                                                  application, held_back)
                values (:id, :account, :client, :week, :day, :at, 'h', cast(:snapshot as jsonb), cast(:decision as jsonb), :application, :held)""")
                .param("id", UUID.randomUUID()).param("account", account).param("client", UUID.randomUUID()).param("week", day).param("day", day)
                .param("at", OffsetDateTime.of(day.atTime(9, 0), ZoneOffset.UTC))
                .param("snapshot", "{\"today\": \"%s\", \"phase\": \"%s\"}".formatted(day, phase)).param("decision", decision)
                .param("application", "NO_DECISION_YET".equals(type) ? "NOT_NEEDED" : "PENDING").param("held", held).update();
    }

    private static void used(JdbcClient db, UUID account, int used) {
        db.sql("insert into subscription.free_call_use (account_id, used) values (:a, :u)").param("a", account).param("u", used).update();
    }

    private static long used(JdbcClient db, UUID account) {
        return db.sql("select used from subscription.free_call_use where account_id = :a").param("a", account).query(Long.class).single();
    }
}
