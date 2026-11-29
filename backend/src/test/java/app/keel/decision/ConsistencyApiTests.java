package app.keel.decision;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.consent.ConsentTextVersions;
import app.keel.identity.TestSessions;
import app.keel.persistence.PostgresTestConfiguration;
import app.keel.profile.TestOnboarding;
import app.keel.shared.AccountId;
import app.keel.training.TrainingCalls;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.json.JsonMapper;

/**
 * The daily number on the Today screen (K-420, K-111, U15): this week's four kinds of planned action counted from the
 * logs on the user's calendar, and the record of weeks on track since the first call — never reset (U7).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestConfiguration.class)
class ConsistencyApiTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final ZoneId ISTANBUL = ZoneId.of("Europe/Istanbul");

    @Autowired
    MockMvcTester mvc;

    @Autowired
    ApplicationContext context;

    @Autowired
    JdbcClient jdbc;

    @Test
    void thisWeeksActionsAreCountedFromTheLogsOnTheUsersCalendar() throws Exception {
        LocalDate today = LocalDate.now(ISTANBUL);
        AccountId account = afterTheFirstCall();
        // Today: a session and a weigh-in (done today), and a step count (today is not over: not judged yet).
        workout(account, "WORKING");
        send(account, "POST", "/v1/weigh-ins", Map.of("clientId", UUID.randomUUID(), "measuredAt", Instant.now().minusSeconds(1).toString(),
                "kg", 82.0, "source", "MANUAL"));
        send(account, "PUT", "/v1/activity-days", Map.of("day", today.toString(), "steps", 12000));

        Map<String, Object> consistency = read(get(account));

        assertThat(consistency).containsEntry("weekOf", today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).toString());
        assertThat(consistency.get("training")).isEqualTo(Map.of("planned", 2, "done", 1));
        assertThat((Map<String, Object>) consistency.get("weighIns")).containsEntry("done", 1);
        assertThat(consistency.get("steps")).isEqualTo(Map.of("planned", 0, "done", 0));
        assertThat((int) consistency.get("done")).isEqualTo(2);
        assertThat(consistency).containsKeys("planned", "percent");
        // The first call is this week: no week is over since, nothing counted yet.
        assertThat(consistency.get("record")).isEqualTo(Map.of("onTrackWeeks", 0, "countedWeeks", 0, "currentRun", 0, "forgivenWeeks", 0));
    }

    @Test
    @SuppressWarnings("unchecked")
    void theBlockTheNextCallReadsIsThereEveryWeekAfterTheFirstCall() throws Exception {
        // K-1278 (ADR-098 #5): the weigh-in counter goes on past the first weeks; the engine's own block, from the minimum it needs.
        AccountId account = afterTheFirstCall();
        send(account, "POST", "/v1/weigh-ins", Map.of("clientId", UUID.randomUUID(), "measuredAt", Instant.now().minusSeconds(1).toString(),
                "kg", 82.0, "source", "MANUAL"));

        Map<String, Object> block = (Map<String, Object>) read(get(account)).get("weighInWeek");

        assertThat(block).containsKeys("from", "to", "weighedDays", "needed");
        // The block is the seven days ending on the next call (WeighInWeek.of). On the check-in day (Monday here) the call made
        // today has read this morning's weigh-in and the next block starts tomorrow: none of its days is weighed yet.
        LocalDate today = LocalDate.now(ISTANBUL);
        LocalDate to = LocalDate.parse((String) block.get("to"));
        assertThat(LocalDate.parse((String) block.get("from"))).isEqualTo(to.minusDays(6));
        List<String> weighedToday = today.getDayOfWeek() == DayOfWeek.MONDAY ? List.of() : List.of(today.toString());
        assertThat((List<String>) block.get("weighedDays")).containsExactlyElementsOf(weighedToday);
        assertThat((int) block.get("needed")).isGreaterThanOrEqualTo(1);
    }

    @Test
    void onlyAWorkoutWithAWorkingSetIsASessionDone() throws Exception {
        // K-431 (ADR-037 #39): a workout opened and left, or only warmed up in, is not a session done.
        AccountId account = afterTheFirstCall();
        workout(account, null);
        workout(account, "WARM_UP");

        assertThat(read(get(account)).get("training")).isEqualTo(Map.of("planned", 2, "done", 0));

        workout(account, "WORKING");

        assertThat(read(get(account)).get("training")).isEqualTo(Map.of("planned", 2, "done", 1));
    }

    @Test
    void aWorkoutOfSetsToFailureIsASessionDone() throws Exception {
        // A working set is any set that is not a warm-up, close to failure (docs/sozluk.md): a set taken to failure is
        // one, logged as FAILURE (K-218). Push-ups to failure are a session done.
        AccountId account = afterTheFirstCall();
        workout(account, "FAILURE");

        assertThat(read(get(account)).get("training")).isEqualTo(Map.of("planned", 2, "done", 1));
    }

    @Test
    void aPlanWithoutACallCountsFromThePlansPhase() throws Exception {
        // K-420 review: no call yet (a plan set some other way) — the record begins where the phase began, not a 500.
        AccountId account = consenting();
        LocalDate began = LocalDate.now(ISTANBUL).minusDays(30);
        jdbc.sql("""
                insert into decision.plan (account_id, phase, phase_start, plan_start, target_kcal, observing_maintenance)
                values (:a, 'CUT', :began, :began, 2600, false)""").param("a", account.value()).param("began", began).update();

        // The Monday weeks from the phase's start that are over by today — worked out here, not by the code: 3 or 4.
        int over = 0;
        for (LocalDate day = began; day.plusDays(6).isBefore(LocalDate.now(ISTANBUL)); day = day.plusDays(1)) {
            over += day.getDayOfWeek() == DayOfWeek.MONDAY ? 1 : 0;
        }

        Map<String, Object> consistency = read(get(account));

        // Nothing logged in them: every week counted (two sessions asked), none on track (U7: counted, never reset).
        assertThat((Map<String, Object>) consistency.get("record")).containsEntry("countedWeeks", over).containsEntry("onTrackWeeks", 0);
    }

    @Test
    void theProgramsDaysAreTheSessionsAskedWhateverTheProfileSays() throws Exception {
        // K-530 (ADR-043 #74): a program built on four days, a profile saying three — one number, the program's.
        AccountId account = afterTheFirstCall();
        trainingDays(account, "MONDAY", "WEDNESDAY", "FRIDAY");
        program(account, "MONDAY", "TUESDAY", "THURSDAY", "SATURDAY");
        inForceSinceLastWeek(account);

        assertThat(read(get(account)).get("training")).isEqualTo(Map.of("planned", 4, "done", 0));
    }

    @Test
    void aProgramDayWithoutAWeekdayIsStillASessionAsked() throws Exception {
        // The program's days are counted, put on a weekday or not; the weekdays only say which day (K-527).
        AccountId account = afterTheFirstCall();
        trainingDays(account, "MONDAY", "WEDNESDAY", "FRIDAY");
        program(account, "MONDAY", null, null, null);
        inForceSinceLastWeek(account);

        assertThat(read(get(account)).get("training")).isEqualTo(Map.of("planned", 4, "done", 0));
    }

    @Test
    void withoutAProgramTheProfilesDaysAreTheSessionsAsked() throws Exception {
        AccountId account = afterTheFirstCall();
        trainingDays(account, "MONDAY", "WEDNESDAY", "FRIDAY");

        assertThat(read(get(account)).get("training")).isEqualTo(Map.of("planned", 3, "done", 0));
    }

    @Test
    void aProgramRaisedFromThreeToFiveDaysLeavesTheWeeksGoneByAsTheyWere() throws Exception {
        // K-535 (ADR-045 #79): each week is judged by the program it had. Three sessions and two weigh-ins a week are 5
        // of 7, on track (on_track_min_ratio); judged by five days they would be 5 of 9, not (U7: a better plan does not
        // make the weeks before look worse).
        AccountId account = consenting();
        LocalDate today = LocalDate.now(ISTANBUL);
        LocalDate began = today.minusDays(22);
        jdbc.sql("""
                insert into decision.plan (account_id, phase, phase_start, plan_start, target_kcal, observing_maintenance)
                values (:a, 'CUT', :began, :began, 2600, false)""").param("a", account.value()).param("began", began).update();
        program(account, "MONDAY", "WEDNESDAY", "FRIDAY");
        // The API makes a program only now: this one is moved back to before the plan, as if made then.
        jdbc.sql("update training.program_history set effective_from = :then where account_id = :a").param("a", account.value())
                .param("then", began.minusDays(7).atStartOfDay(ISTANBUL).toOffsetDateTime()).update();
        for (LocalDate week = began.with(TemporalAdjusters.nextOrSame(DayOfWeek.MONDAY)); week.plusDays(6).isBefore(today); week = week.plusWeeks(1)) {
            for (int day : new int[] {0, 2, 4}) {
                workout(account, "WORKING", week.plusDays(day).atTime(12, 0).atZone(ISTANBUL).toInstant());
            }
            for (int day : new int[] {0, 1}) {
                send(account, "POST", "/v1/weigh-ins", Map.of("clientId", UUID.randomUUID(), "measuredAt",
                        week.plusDays(day).atTime(8, 0).atZone(ISTANBUL).toInstant().toString(), "kg", 82.0, "source", "MANUAL"));
            }
        }
        Map<String, Object> before = (Map<String, Object>) read(get(account)).get("record");
        assertThat((int) before.get("countedWeeks")).as("weeks over since the plan began").isGreaterThanOrEqualTo(2);
        assertThat(before.get("onTrackWeeks")).isEqualTo(before.get("countedWeeks"));

        program(account, "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY");

        Map<String, Object> after = read(get(account));
        assertThat(after.get("record")).isEqualTo(before);
        // This week began with three days asked: the five are asked from next Monday.
        assertThat(after.get("training")).isEqualTo(Map.of("planned", 3, "done", 0));
    }

    @Test
    void aLoneMissedWeekInARunIsAForgivenWeekInTheRecord() throws Exception {
        // K-608: "11 of 12 weeks on track · 1 forgiven week used". On track, missed, then on track: the miss is forgiven.
        // Two sessions (the profile's days) and three weigh-ins of four are 5 of 6, on track (on_track_min_ratio).
        AccountId account = consenting();
        LocalDate today = LocalDate.now(ISTANBUL);
        LocalDate began = today.minusDays(30);
        jdbc.sql("""
                insert into decision.plan (account_id, phase, phase_start, plan_start, target_kcal, observing_maintenance)
                values (:a, 'CUT', :began, :began, 2600, false)""").param("a", account.value()).param("began", began).update();
        int index = 0;
        for (LocalDate week = began.with(TemporalAdjusters.nextOrSame(DayOfWeek.MONDAY)); week.plusDays(6).isBefore(today); week = week.plusWeeks(1)) {
            if (index++ == 1) {
                continue; // the second week: nothing done
            }
            for (int day : new int[] {0, 3}) {
                workout(account, "WORKING", week.plusDays(day).atTime(12, 0).atZone(ISTANBUL).toInstant());
            }
            for (int day : new int[] {0, 1, 2}) {
                send(account, "POST", "/v1/weigh-ins", Map.of("clientId", UUID.randomUUID(), "measuredAt",
                        week.plusDays(day).atTime(8, 0).atZone(ISTANBUL).toInstant().toString(), "kg", 82.0, "source", "MANUAL"));
            }
        }

        Map<String, Object> record = (Map<String, Object>) read(get(account)).get("record");

        assertThat(index).as("weeks over since the plan began").isGreaterThanOrEqualTo(3);
        assertThat(record).containsEntry("countedWeeks", index).containsEntry("onTrackWeeks", index - 1).containsEntry("forgivenWeeks", 1);
    }

    @Test
    void theWeeksOverAreOneCellEachFromTheSameWalkAsTheRecord() throws Exception {
        // K-1016 (ADR-078 #2): on track, a lone miss (spare), on track, a week under a declared state (paused), on track.
        // Two sessions (the profile's days) and three weigh-ins of four are 5 of 6, on track (on_track_min_ratio).
        AccountId account = consenting();
        LocalDate today = LocalDate.now(ISTANBUL);
        LocalDate began = today.minusDays(45);
        jdbc.sql("""
                insert into decision.plan (account_id, phase, phase_start, plan_start, target_kcal, observing_maintenance)
                values (:a, 'CUT', :began, :began, 2600, false)""").param("a", account.value()).param("began", began).update();
        List<String> mondays = new java.util.ArrayList<>();
        for (LocalDate week = began.with(TemporalAdjusters.nextOrSame(DayOfWeek.MONDAY)); week.plusDays(6).isBefore(today); week = week.plusWeeks(1)) {
            int index = mondays.size();
            mondays.add(week.toString());
            if (index == 3) {
                declared(account, week.plusDays(2)); // a state on a day of the week pauses it, whatever was done
            }
            if (index == 1 || index == 3) {
                continue; // nothing done
            }
            for (int day : new int[] {0, 3}) {
                workout(account, "WORKING", week.plusDays(day).atTime(12, 0).atZone(ISTANBUL).toInstant());
            }
            for (int day : new int[] {0, 1, 2}) {
                send(account, "POST", "/v1/weigh-ins", Map.of("clientId", UUID.randomUUID(), "measuredAt",
                        week.plusDays(day).atTime(8, 0).atZone(ISTANBUL).toInstant().toString(), "kg", 82.0, "source", "MANUAL"));
            }
        }
        assertThat(mondays).as("weeks over since the plan began").hasSizeGreaterThanOrEqualTo(5);

        Map<String, Object> consistency = read(get(account));

        List<Map<String, Object>> cells = (List<Map<String, Object>>) consistency.get("weeks");
        assertThat(cells).extracting(cell -> cell.get("weekOf")).as("oldest first, the weeks over and not this one").isEqualTo(mondays);
        assertThat(cells).extracting(cell -> cell.get("state")).startsWith("ON_TRACK", "SPARE", "ON_TRACK", "PAUSED", "ON_TRACK")
                .containsOnly("ON_TRACK", "SPARE", "PAUSED");
        Map<String, Object> record = (Map<String, Object>) consistency.get("record");
        assertThat(cells.stream().filter(cell -> cell.get("state").equals("SPARE")).count()).isEqualTo(((Number) record.get("forgivenWeeks")).longValue());
        assertThat(cells.stream().filter(cell -> cell.get("state").equals("ON_TRACK")).count()).isEqualTo(((Number) record.get("onTrackWeeks")).longValue());
        assertThat(cells.stream().filter(cell -> !cell.get("state").equals("PAUSED")).count()).isEqualTo(((Number) record.get("countedWeeks")).longValue());
    }

    @Test
    void noWeekIsOverOnTheFirstWeekSoTheListIsEmpty() throws Exception {
        // K-1016: a record shorter than the grid is a shorter list, never padded; none at all is an empty one.
        Map<String, Object> consistency = read(get(afterTheFirstCall()));

        assertThat(consistency).containsEntry("weeks", List.of());
    }

    @Test
    void theGridIsTheLastTwelveWeeksAndTheRecordIsTheWholeHistory() throws Exception {
        // K-1016, ADR-078 #2 (progress_grid_weeks 12): twenty weeks nothing was done in, so the first is a miss with no run
        // to forgive and so is each after it. The grid shows the last twelve of the weeks over; the record counts them all.
        AccountId account = consenting();
        LocalDate thisMonday = LocalDate.now(ISTANBUL).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        LocalDate began = thisMonday.minusWeeks(20);
        jdbc.sql("""
                insert into decision.plan (account_id, phase, phase_start, plan_start, target_kcal, observing_maintenance)
                values (:a, 'CUT', :began, :began, 2600, false)""").param("a", account.value()).param("began", began).update();

        Map<String, Object> consistency = read(get(account));

        List<Map<String, Object>> cells = (List<Map<String, Object>>) consistency.get("weeks");
        assertThat(cells).hasSize(12);
        assertThat(cells.getLast()).isEqualTo(Map.of("weekOf", thisMonday.minusWeeks(1).toString(), "state", "MISSED"));
        assertThat(cells.getFirst().get("weekOf")).isEqualTo(thisMonday.minusWeeks(12).toString());
        assertThat(cells).extracting(cell -> cell.get("state")).containsOnly("MISSED");
        assertThat((Map<String, Object>) consistency.get("record")).containsEntry("countedWeeks", 20).containsEntry("forgivenWeeks", 0);
    }

    @Test
    void theLaddersWeekOffIsPausedAndALighterWeekStillCounts() throws Exception {
        // K-1022 (ADR-040, K-435): on track, a week off the engine called (nothing done: planned rest), a lone miss, on track,
        // a lighter week with nothing done. The rest is neither a miss nor the spare week, so the miss after it is forgiven;
        // the lighter week was still asked, so it is a miss like any (spare, after a run).
        AccountId account = consenting();
        List<LocalDate> mondays = recordOfWeeks(account);
        TrainingCalls calls = context.getBean(TrainingCalls.class);
        assertThat(calls.restWeek(account, UUID.randomUUID(), mondays.get(1), mondays.get(1).plusDays(6))).isTrue();
        assertThat(calls.lighterWeek(account, UUID.randomUUID(), new java.math.BigDecimal("0.5"), mondays.get(4), mondays.get(4).plusDays(6))).isTrue();
        for (int index = 0; index < mondays.size(); index++) {
            if (index != 1 && index != 2 && index != 4) {
                onTrackWeek(account, mondays.get(index));
            }
        }

        Map<String, Object> consistency = read(get(account));

        List<Map<String, Object>> cells = (List<Map<String, Object>>) consistency.get("weeks");
        assertThat(cells).extracting(cell -> cell.get("state")).startsWith("ON_TRACK", "PAUSED", "SPARE", "ON_TRACK", "SPARE");
        Map<String, Object> record = (Map<String, Object>) consistency.get("record");
        assertThat(record).containsEntry("forgivenWeeks", 2).containsEntry("countedWeeks", mondays.size() - 1);
    }

    @Test
    void aWeekOffTheUserUndidIsNotAWeekOff() throws Exception {
        // K-1022: undoing the call deletes its change; the week it covered is judged by what was asked of it again.
        AccountId account = consenting();
        List<LocalDate> mondays = recordOfWeeks(account);
        UUID call = UUID.randomUUID();
        TrainingCalls calls = context.getBean(TrainingCalls.class);
        calls.restWeek(account, call, mondays.get(1), mondays.get(1).plusDays(6));
        for (int index = 0; index < mondays.size(); index++) {
            if (index != 1) {
                onTrackWeek(account, mondays.get(index));
            }
        }
        List<Map<String, Object>> rested = (List<Map<String, Object>>) read(get(account)).get("weeks");
        assertThat(rested.get(1).get("state")).isEqualTo("PAUSED");

        calls.undo(account, call);

        Map<String, Object> consistency = read(get(account));
        assertThat(((List<Map<String, Object>>) consistency.get("weeks")).get(1).get("state")).isEqualTo("SPARE");
        assertThat((Map<String, Object>) consistency.get("record")).containsEntry("forgivenWeeks", 1).containsEntry("countedWeeks", mondays.size());
    }

    /** A plan begun 45 days ago (five or six whole weeks since): the Mondays of the weeks over, oldest first, nothing logged yet. */
    private List<LocalDate> recordOfWeeks(AccountId account) {
        // The ladder changes a program, so there is one: two days, as the profile's, so the weeks gone by ask the same.
        program(account, "MONDAY", "THURSDAY");
        LocalDate today = LocalDate.now(ISTANBUL);
        LocalDate began = today.minusDays(45);
        jdbc.sql("""
                insert into decision.plan (account_id, phase, phase_start, plan_start, target_kcal, observing_maintenance)
                values (:a, 'CUT', :began, :began, 2600, false)""").param("a", account.value()).param("began", began).update();
        List<LocalDate> mondays = new java.util.ArrayList<>();
        for (LocalDate week = began.with(TemporalAdjusters.nextOrSame(DayOfWeek.MONDAY)); week.plusDays(6).isBefore(today); week = week.plusWeeks(1)) {
            mondays.add(week);
        }
        assertThat(mondays).as("weeks over since the plan began").hasSizeGreaterThanOrEqualTo(5);
        return mondays;
    }

    /** Two sessions (the profile's days) and three weigh-ins of four are 5 of 6, on track (on_track_min_ratio). */
    private void onTrackWeek(AccountId account, LocalDate monday) throws Exception {
        for (int day : new int[] {0, 3}) {
            workout(account, "WORKING", monday.plusDays(day).atTime(12, 0).atZone(ISTANBUL).toInstant());
        }
        for (int day : new int[] {0, 1, 2}) {
            send(account, "POST", "/v1/weigh-ins", Map.of("clientId", UUID.randomUUID(), "measuredAt",
                    monday.plusDays(day).atTime(8, 0).atZone(ISTANBUL).toInstant().toString(), "kg", 82.0, "source", "MANUAL"));
        }
    }

    /** A state declared on that one day (K-516): the week it falls in is paused. */
    private void declared(AccountId account, LocalDate day) {
        jdbc.sql("""
                insert into decision.declared_state (id, account_id, kind, starts_on, ends_on, created_at)
                values (:id, :a, 'SICK', :day, :day, now())""").param("id", UUID.randomUUID()).param("a", account.value()).param("day", day).update();
    }

    @Test
    void aSessionBackDatedOrFilledInLaterCountsInTheWeekItStarted() throws Exception {
        // ADR-071 #3, ADR-075 #5: every week here is logged after it ended. Monday's session is back-dated and finished;
        // Sunday evening's is "filled in later" — its set comes now and it is never finished. Both are the week they
        // started in: two sessions and three weigh-ins of four are 5 of 6, on track. Without Sunday's, 4 of 6 is not.
        AccountId account = consenting();
        LocalDate today = LocalDate.now(ISTANBUL);
        LocalDate began = today.minusDays(30);
        jdbc.sql("""
                insert into decision.plan (account_id, phase, phase_start, plan_start, target_kcal, observing_maintenance)
                values (:a, 'CUT', :began, :began, 2600, false)""").param("a", account.value()).param("began", began).update();
        int weeks = 0;
        for (LocalDate week = began.with(TemporalAdjusters.nextOrSame(DayOfWeek.MONDAY)); week.plusDays(6).isBefore(today); week = week.plusWeeks(1)) {
            weeks++;
            String monday = workout(account, "WORKING", week.atTime(12, 0).atZone(ISTANBUL).toInstant());
            send(account, "POST", "/v1/workouts/" + monday + "/finish", Map.of("endedAt", Instant.now().toString(), "uncleanExerciseIds", List.of()));
            workout(account, "WORKING", week.plusDays(6).atTime(20, 0).atZone(ISTANBUL).toInstant());
            for (int day : new int[] {0, 1, 2}) {
                send(account, "POST", "/v1/weigh-ins", Map.of("clientId", UUID.randomUUID(), "measuredAt",
                        week.plusDays(day).atTime(8, 0).atZone(ISTANBUL).toInstant().toString(), "kg", 82.0, "source", "MANUAL"));
            }
        }

        Map<String, Object> record = (Map<String, Object>) read(get(account)).get("record");

        assertThat(weeks).as("weeks over since the plan began").isGreaterThanOrEqualTo(3);
        assertThat(record).containsEntry("countedWeeks", weeks).containsEntry("onTrackWeeks", weeks);
    }

    @Test
    void thePeriodsWeightChangeIsTheTwoTrendsDifferenceOnlyWithEnoughWeighIns() throws Exception {
        // K-988 (ADR-078 Ek 1): the first call made three weeks ago; 90 kg the week up to it, 87.5 kg the last week.
        AccountId account = afterTheFirstCall();
        LocalDate today = LocalDate.now(ISTANBUL);
        LocalDate since = today.minusWeeks(3);
        jdbc.sql("update decision.weekly_call set made_on = :since where account_id = :a").param("since", since).param("a", account.value()).update();
        assertThat(read(get(account))).doesNotContainKey("weightChange");
        for (int back = 0; back < 7; back++) {
            weighIn(account, since.minusDays(back), 90.0);
        }
        assertThat(read(get(account))).as("nothing yet in the last week").doesNotContainKey("weightChange");
        // Yesterday back: a morning today may not have come yet in Istanbul.
        for (int back = 1; back < 7; back++) {
            weighIn(account, today.minusDays(back), 87.5);
        }

        Map<String, Object> consistency = read(get(account));

        assertThat(consistency.get("weightChange")).isEqualTo(Map.of("kg", -2.5, "direction", "DOWN", "since", since.toString()));
    }

    @Test
    void appleHealthWeighInsCountAndHistoryImportedOnceDoesNot() throws Exception {
        // #522 review (ADR-078 Ek 1): Apple Health's daily sync is the user's own weighing; an IMPORT is history only.
        AccountId account = afterTheFirstCall();
        LocalDate today = LocalDate.now(ISTANBUL);
        LocalDate since = today.minusWeeks(3);
        jdbc.sql("update decision.weekly_call set made_on = :since where account_id = :a").param("since", since).param("a", account.value()).update();
        for (int back = 0; back < 7; back++) {
            weighIn(account, since.minusDays(back), 90.0, "IMPORT");
        }
        for (int back = 1; back < 7; back++) {
            weighIn(account, today.minusDays(back), 89.8, "APPLE_HEALTH");
        }
        assertThat(read(get(account))).as("the start window is imported history only").doesNotContainKey("weightChange");

        for (int back = 0; back < 7; back++) {
            weighIn(account, since.minusDays(back), 90.0, "APPLE_HEALTH");
        }

        // A day's first weigh-in counts; the Apple Health ones now fill the start window: 0.2 kg is within the flat margin.
        assertThat(read(get(account)).get("weightChange")).isEqualTo(Map.of("kg", -0.2, "direction", "STEADY", "since", since.toString()));
    }

    @Test
    void beforeTheFirstCallNothingIsPlannedYet() {
        AccountId account = consenting();

        assertThat(get(account)).hasStatus(404).bodyJson().extractingPath("$.code").isEqualTo("NOT_FOUND");
    }

    @Test
    void itIsHealthDataSoItNeedsTheConsent() {
        AccountId account = afterTheFirstCall();
        assertThat(mvc.delete().uri("/v1/consents/HEALTH_DATA?confirmDataDeletion=true").header("Authorization", TestSessions.bearer(context, account))
                .exchange()).hasStatusOk();

        assertThat(get(account)).hasStatus(403).bodyJson().extractingPath("$.code").isEqualTo("CONSENT_REQUIRED");
    }

    /** A weigh-in at 07:00 on {@code day} in Istanbul, typed in. */
    private void weighIn(AccountId account, LocalDate day, double kg) {
        weighIn(account, day, kg, "MANUAL");
    }

    /** A weigh-in on {@code day} in Istanbul from {@code source}: an Apple Health one at 06:00, before a typed one. */
    private void weighIn(AccountId account, LocalDate day, double kg, String source) {
        int hour = "MANUAL".equals(source) ? 7 : 6;
        assertThat(send(account, "POST", "/v1/weigh-ins", Map.of("clientId", UUID.randomUUID(), "measuredAt",
                day.atTime(hour, 0).atZone(ISTANBUL).toInstant().toString(), "kg", kg, "source", source))).hasStatus(201);
    }

    /** A man in Istanbul training on Mondays and Thursdays, whose first weekly call was made this week. */
    private AccountId afterTheFirstCall() {
        AccountId account = consenting();
        LocalDate today = LocalDate.now(ISTANBUL);
        send(account, "POST", "/v1/check-ins/current/answers", Map.of("clientId", UUID.randomUUID(),
                "weekOf", CheckInWeek.weekOf(today, DayOfWeek.MONDAY).toString(), "answers", List.of()));
        return account;
    }

    private AccountId consenting() {
        AccountId account = TestSessions.newAccount();
        send(account, "PUT", "/v1/consents/HEALTH_DATA", Map.of("textVersion", ConsentTextVersions.HEALTH_DATA));
        send(account, "PUT", "/v1/profile", Map.of("goal", "LOSE_FAT", "sex", "MALE", "heightCm", 180, "birthYear", 1996,
                "programChoice", "BUILD_ONE_FOR_ME", "units", "METRIC",
                "schedule", Map.of("trainingDays", List.of("MONDAY", "THURSDAY"), "checkInDay", "MONDAY", "timeZone", ISTANBUL.getId())));
        TestOnboarding.finishedTwoWeeksAgo(context, account);
        return account;
    }

    /** The profile's training days, the rest of it as {@link #consenting} has it. */
    private void trainingDays(AccountId account, String... days) {
        send(account, "PUT", "/v1/profile", Map.of("goal", "LOSE_FAT", "sex", "MALE", "heightCm", 180, "birthYear", 1996,
                "programChoice", "BUILD_ONE_FOR_ME", "units", "METRIC",
                "schedule", Map.of("trainingDays", List.of(days), "checkInDay", "MONDAY", "timeZone", ISTANBUL.getId())));
    }

    /**
     * The program in force since before this week began (K-535, ADR-049): a program made during the week asks that week
     * only the fewer of its days and the ones before it.
     */
    private void inForceSinceLastWeek(AccountId account) {
        jdbc.sql("update training.program_history set effective_from = now() - interval '8 days' where account_id = :a")
                .param("a", account.value()).update();
    }

    /** The user's own program: a day on each weekday given (null: a day without one). */
    private void program(AccountId account, String... weekdays) {
        List<Map<String, Object>> days = java.util.Arrays.stream(weekdays).map(weekday -> {
            Map<String, Object> day = new java.util.HashMap<>(Map.of("name", "Full body", "exercises",
                    List.of(Map.of("exerciseId", "bench_press", "sets", 3, "reps", Map.of("min", 6, "max", 10)))));
            if (weekday != null) {
                day.put("weekday", weekday);
            }
            return day;
        }).toList();
        send(account, "PUT", "/v1/program", Map.of("days", days));
    }

    private MvcTestResult get(AccountId account) {
        return mvc.get().uri("/v1/consistency").header("Authorization", TestSessions.bearer(context, account)).exchange();
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> read(MvcTestResult result) throws Exception {
        assertThat(result).hasStatusOk();
        return JSON.readValue(result.getResponse().getContentAsString(), Map.class);
    }

    /** A workout started a second ago, with one set of this type — or none. */
    private void workout(AccountId account, String setType) throws Exception {
        workout(account, setType, Instant.now().minusSeconds(1));
    }

    /** A workout started then, with one set of this type — or none; its id. */
    private String workout(AccountId account, String setType, Instant startedAt) throws Exception {
        MvcTestResult started = send(account, "POST", "/v1/workouts", Map.of("clientId", UUID.randomUUID(), "startedAt", startedAt.toString()));
        String id = (String) JSON.readValue(started.getResponse().getContentAsString(), Map.class).get("id");
        if (setType != null) {
            // A set to failure has no reps in reserve to give (K-218): none is sent.
            Map<String, Object> set = new java.util.HashMap<>(Map.of("clientId", UUID.randomUUID(), "exerciseId", "bench_press",
                    "setType", setType, "loadKg", 60, "reps", 8));
            if (!"FAILURE".equals(setType)) {
                set.put("rir", 2);
            }
            send(account, "POST", "/v1/workouts/" + id + "/sets", set);
        }
        return id;
    }

    private MvcTestResult send(AccountId account, String method, String uri, Object body) {
        var request = "PUT".equals(method) ? mvc.put() : mvc.post();
        MvcTestResult result = request.uri(uri).header("Authorization", TestSessions.bearer(context, account))
                .contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(body)).exchange();
        assertThat(result.getResponse().getStatus()).as(method + " " + uri).isLessThan(300);
        return result;
    }
}
