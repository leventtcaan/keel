package app.keel.decision;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.persistence.PostgresTestConfiguration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * ADR-091 Ek 8: a "not yet" kept before the fix (or by the previous image after a rollback: {@code spent_free_call} null) that was
 * made on a read window gives its spend of the free call back; the real call held back in the free place it took opens, kept as
 * made; no "not yet" stays held. Run twice, the second claims nothing (0) and nothing more moves; a call the fixed server kept is
 * never read.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@Import(PostgresTestConfiguration.class)
class NotYetRefundTests {

    @Autowired
    JdbcClient jdbc;

    @Autowired
    NotYetRefund refund;

    /** A week after V56 was installed in this database: the calls below are counted ones; 400 weeks before it, they are not. */
    private LocalDate monday;

    @BeforeEach
    void afterTheFreeCallsWereCounted() {
        monday = jdbc.sql("select installed_on::date from flyway_schema_history where version = '56' and success").query(LocalDate.class).single()
                .plusWeeks(1);
    }

    @Test
    void aNotYetOnAReadWindowGivesTheFreeCallBackToTheFirstRealCallAndNoNotYetStaysHeld() {
        // Her waist not entered: "fat estimate needed" spent her free call; the next real call was held back.
        UUID noWaist = UUID.randomUUID();
        call(noWaist, 0, "NO_DECISION_YET", "fat_estimate_needed", "CUT", 7, false, null);
        call(noWaist, 1, "ADJUST_CALORIES", "calorie_ladder_step", "CUT", 7, true, null);
        used(noWaist, 2);
        // "Wait one more week" past the free call: spent and held; the real call before it was the free one.
        UUID waited = UUID.randomUUID();
        call(waited, 0, "ADJUST_CALORIES", "calorie_ladder_step", "CUT", 7, false, null);
        call(waited, 1, "NO_DECISION_YET", "wait_one_more_week", "CUT", 7, true, null);
        used(waited, 2);
        // Never read the window: observing and the early data gap spent nothing, and keep their count.
        UUID early = UUID.randomUUID();
        call(early, 0, "NO_DECISION_YET", "observing", "MAINTENANCE", 7, false, null);
        call(early, 1, "NO_DECISION_YET", "data_insufficient", "CUT", 3, false, null);
        call(early, 2, "ADJUST_CALORIES", "calorie_ladder_step", "CUT", 7, false, null);
        used(early, 1);
        // The dense data a cut's step down needs (a week from the call): spent, then two real calls held back.
        UUID sparse = UUID.randomUUID();
        call(sparse, 0, "NO_DECISION_YET", "data_insufficient", "CUT", 7, false, null);
        call(sparse, 1, "ADJUST_CALORIES", "calorie_ladder_step", "CUT", 7, true, null);
        call(sparse, 2, "ADJUST_CALORIES", "calorie_ladder_step", "CUT", 7, true, null);
        used(sparse, 3);
        // The cycle question never spent.
        UUID cycle = UUID.randomUUID();
        call(cycle, 0, "NO_DECISION_YET", "cycle_check_needed", "CUT", 7, false, null);
        used(cycle, 0);
        // Kept by the fixed server: never read, whatever it looks like.
        UUID fixed = UUID.randomUUID();
        call(fixed, 0, "ADJUST_CALORIES", "calorie_ladder_step", "CUT", 7, false, true);
        call(fixed, 1, "NO_DECISION_YET", "wait_one_more_week", "CUT", 7, false, false);
        used(fixed, 1);

        assertThat(refund.giveBack()).as("no waist, waited, sparse").isEqualTo(3);
        assertAfterTheRefund(noWaist, waited, early, sparse, cycle, fixed);

        assertThat(refund.giveBack()).as("a second run claims nothing").isZero();
        assertAfterTheRefund(noWaist, waited, early, sparse, cycle, fixed);
    }

    @Test
    void aNotYetFromBeforeTheFreeCallWasCountedGivesNothingBack() {
        // Before V56 nothing was counted: a call from then spent nothing, and the real call after it is the free one.
        UUID old = UUID.randomUUID();
        call(old, -400, "NO_DECISION_YET", "wait_one_more_week", "CUT", 7, false, null);
        call(old, 0, "ADJUST_CALORIES", "calorie_ladder_step", "CUT", 7, false, null);
        call(old, 1, "ADJUST_CALORIES", "calorie_ladder_step", "CUT", 7, true, null);
        used(old, 2);

        assertThat(refund.giveBack()).isZero();

        assertThat(used(old)).isEqualTo(2);
        assertThat(heldWeeks(old)).containsExactly(monday.plusWeeks(1));
    }

    private void assertAfterTheRefund(UUID noWaist, UUID waited, UUID early, UUID sparse, UUID cycle, UUID fixed) {
        assertThat(used(noWaist)).as("no waist").isEqualTo(1);
        assertThat(used(waited)).as("waited").isEqualTo(1);
        assertThat(used(early)).as("early").isEqualTo(1);
        assertThat(used(sparse)).as("sparse").isEqualTo(2);
        assertThat(used(cycle)).as("cycle").isZero();
        assertThat(used(fixed)).as("kept by the fixed server").isEqualTo(1);
        assertThat(heldWeeks(noWaist)).as("her first real call is the free one").isEmpty();
        assertThat(heldWeeks(waited)).as("no not-yet stays held").isEmpty();
        assertThat(heldWeeks(sparse)).as("only the place the not-yet took opens").containsExactly(monday.plusWeeks(2));
        for (UUID account : List.of(noWaist, waited, early, sparse, cycle)) {
            assertThat(jdbc.sql("""
                    select count(*) from decision.weekly_call
                     where account_id = :a and decision -> 'action' ->> 'type' = 'NO_DECISION_YET' and spent_free_call is distinct from false""")
                    .param("a", account).query(Long.class).single()).as("every not-yet read").isZero();
        }
        assertThat(jdbc.sql("select count(*) from decision.weekly_call where account_id = :a and application = 'APPLIED'").param("a", noWaist)
                .query(Long.class).single()).as("an opened call is kept as made, not applied").isZero();
    }

    private List<LocalDate> heldWeeks(UUID account) {
        return jdbc.sql("select week_of from decision.weekly_call where held_back and account_id = :a order by week_of").param("a", account)
                .query(LocalDate.class).list();
    }

    private void call(UUID account, int week, String type, String rule, String phase, int reviewInDays, boolean held, Boolean spent) {
        LocalDate day = monday.plusWeeks(week);
        String decision = """
                {"action": {"type": "%s"}, "reasons": [{"rule": "%s", "source": {"reference": "arastirma/x.md#1", "tag": "LITERATURE"}}],
                 "confidence": "LOW", "nextReview": "%s", "copyKey": "decision.x"}""".formatted(type, rule, day.plusDays(reviewInDays));
        jdbc.sql("""
                insert into decision.weekly_call (id, account_id, client_id, week_of, made_on, decided_at, parameters_hash, snapshot, decision,
                                                  application, held_back, spent_free_call)
                values (:id, :account, :client, :week, :day, :at, 'h', cast(:snapshot as jsonb), cast(:decision as jsonb), :application, :held,
                        :spent)""")
                .param("id", UUID.randomUUID()).param("account", account).param("client", UUID.randomUUID()).param("week", day).param("day", day)
                .param("at", OffsetDateTime.of(day.atTime(9, 0), ZoneOffset.UTC))
                .param("snapshot", "{\"today\": \"%s\", \"phase\": \"%s\"}".formatted(day, phase)).param("decision", decision)
                .param("application", "NO_DECISION_YET".equals(type) ? "NOT_NEEDED" : "PENDING").param("held", held).param("spent", spent).update();
    }

    private void used(UUID account, int used) {
        jdbc.sql("insert into subscription.free_call_use (account_id, used) values (:a, :u)").param("a", account).param("u", used).update();
    }

    private long used(UUID account) {
        return jdbc.sql("select used from subscription.free_call_use where account_id = :a").param("a", account).query(Long.class).single();
    }
}
