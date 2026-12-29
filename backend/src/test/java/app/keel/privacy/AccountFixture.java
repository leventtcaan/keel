package app.keel.privacy;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.consent.ConsentTextVersions;
import app.keel.identity.TestSessions;
import app.keel.profile.TestOnboarding;
import app.keel.shared.AccountId;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import org.springframework.context.ApplicationContext;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.json.JsonMapper;

/**
 * An account as a real one would be — signed in through Apple, then data in every module — and a count of its rows in
 * every table that has an account_id column, read from the database itself so that a module added later is covered
 * (K-214, K-231).
 */
final class AccountFixture {

    static final JsonMapper JSON = JsonMapper.builder().build();

    private final MockMvcTester mvc;
    private final ApplicationContext context;
    private final JdbcClient jdbc;

    AccountFixture(MockMvcTester mvc, ApplicationContext context, JdbcClient jdbc) {
        this.mvc = mvc;
        this.context = context;
        this.jdbc = jdbc;
    }

    AccountId withDataEverywhere() throws Exception {
        AccountId account = new AccountId(UUID.fromString(jdbc.sql("""
                insert into identity.account (id, apple_subject, created_at) values (gen_random_uuid(), :subject, now()) returning id""")
                .param("subject", "apple." + UUID.randomUUID()).query(String.class).single()));
        jdbc.sql("""
                insert into identity.refresh_token (id, account_id, family_id, token_hash, expires_at, created_at)
                values (gen_random_uuid(), :account, gen_random_uuid(), :hash, now() + interval '1 day', now())""")
                .param("account", account.value()).param("hash", UUID.randomUUID().toString()).update();
        send(account, "PUT", "/v1/consents/HEALTH_DATA", Map.of("textVersion", ConsentTextVersions.HEALTH_DATA));
        send(account, "PUT", "/v1/profile", Map.of("goal", "LOSE_FAT", "sex", "MALE", "heightCm", 180, "birthYear", 1996,
                "programChoice", "BUILD_ONE_FOR_ME", "units", "METRIC",
                "schedule", Map.of("trainingDays", List.of("MONDAY"), "checkInDay", "MONDAY", "timeZone", "UTC"),
                "food", Map.of("budgetNote", "student budget")));
        TestOnboarding.finishedTwoWeeksAgo(context, account);
        // Sixty days back: inside the engine's 90 days, before its decision window. A fixed date left the 90 days on 29 December 2026.
        LocalDate measured = LocalDate.now(ZoneOffset.UTC).minusDays(60);
        send(account, "POST", "/v1/weigh-ins", Map.of("clientId", UUID.randomUUID(), "measuredAt", measured + "T05:00:00Z", "kg", 82.4,
                "source", "MANUAL"));
        send(account, "POST", "/v1/waist-measurements", Map.of("clientId", UUID.randomUUID(), "measuredOn", measured.toString(), "cm", 88));
        // A photo check and a look kept from before ADR-254: nothing writes them now, but export and erase must still cover the rows.
        jdbc.sql("insert into measurement.photo_check (id, account_id, client_id, taken_on, look) values (gen_random_uuid(), :account, gen_random_uuid(), date '2026-09-30', 'SAME')")
                .param("account", account.value()).update();
        jdbc.sql("insert into measurement.body_look (id, account_id, client_id, taken_on, level) values (gen_random_uuid(), :account, gen_random_uuid(), date '2026-09-30', 3)")
                .param("account", account.value()).update();
        send(account, "PUT", "/v1/activity-days", Map.of("day", "2026-09-30", "steps", 8000));
        // A generated program the user edited (a squat at 3 to 5 reps, outside K-21): the review has a suggestion to apply (K-1060: the
        // review no longer brings six days down, ADR-090 #3).
        MvcTestResult generated = send(account, "POST", "/v1/program/generate", Map.of("trainingDays", List.of("MONDAY", "TUESDAY", "THURSDAY", "FRIDAY")));
        Map<?, ?> first = JSON.readValue(generated.getResponse().getContentAsString(), Map.class);
        List<Map<String, Object>> edit = new java.util.ArrayList<>();
        for (Object rawDay : (List<?>) first.get("days")) {
            Map<?, ?> day = (Map<?, ?>) rawDay;
            List<Map<String, Object>> moves = new java.util.ArrayList<>();
            for (Object rawMove : (List<?>) day.get("exercises")) {
                Map<?, ?> move = (Map<?, ?>) rawMove;
                Map<String, Object> one = new java.util.HashMap<>();
                one.put("id", move.get("id"));
                one.put("exerciseId", move.get("exerciseId"));
                one.put("sets", move.get("baseSets"));
                one.put("reps", "squat".equals(move.get("exerciseId")) ? Map.of("min", 3, "max", 5) : move.get("reps"));
                moves.add(one);
            }
            edit.add(Map.of("id", day.get("id"), "weekday", day.get("weekday"), "exercises", moves));
        }
        MvcTestResult program = send(account, "PATCH", "/v1/program", Map.of("days", edit));
        assertThat(program.getResponse().getStatus()).as(program.getResponse().getContentAsString()).isEqualTo(200);
        // A suggestion of the program's review applied (K-956): the change log, with the program before and after, is the account's.
        Map<?, ?> review = (Map<?, ?>) JSON.readValue(program.getResponse().getContentAsString(), Map.class).get("review");
        List<?> suggestions = (List<?>) review.get("suggestions");
        assertThat(suggestions).as("a suggestion to apply").isNotEmpty();
        send(account, "POST", "/v1/program/review/apply", Map.of("reviewId", review.get("id"),
                "suggestionIds", List.of(((Map<?, ?>) suggestions.getFirst()).get("id"))));
        // The user's own cardio and a session done with the watch's energy (K-959): training data, its energy health data.
        send(account, "PUT", "/v1/program/cardio", Map.of("minutes", 30, "sessions", List.of(Map.of("weekday", "MONDAY", "place", "AFTER_LIFT"))));
        send(account, "POST", "/v1/cardio-sessions", Map.of("clientId", UUID.randomUUID(), "day", "2026-09-30", "minutes", 30, "source", "APPLE_HEALTH",
                "activeEnergyKcal", 280));
        // A week's change to a session of the program (K-964): stored as the endpoint stores it, on a day the clock does not pick.
        jdbc.sql("""
                insert into training.session_change (account_id, program_day_id, week_of, on_date, skipped, short_version, swaps)
                select :account, id, date '2026-09-28', null, true, false, '{"squat": "leg_press"}'::jsonb from training.program_day
                where account_id = :account order by seq limit 1""").param("account", account.value()).update();
        // What the user picked on coming back (K-1020): stored as POST /v1/return stores it, for a gap the clock does not pick.
        context.getBean(app.keel.training.ReturnAnswers.class).save(account, app.keel.training.ReturnAnswers.Choice.PICK_UP,
                LocalDate.of(2026, 9, 30), java.time.Instant.parse("2026-10-08T08:00:00Z"));
        // A gym with every part of its equipment (K-414): its plates, dumbbells and machines are rows too.
        send(account, "PUT", "/v1/gyms/" + UUID.randomUUID(), Map.of("name", "Downtown", "current", true, "barKg", 20, "platesKg", List.of(20, 10),
                "dumbbellsKg", List.of(10, 12), "stackStepKg", 5, "machines", List.of(Map.of("exerciseId", "pec_deck", "stepKg", 7))));
        // A call of the deload ladder on the program (K-217), as decision applies it.
        context.getBean(app.keel.training.TrainingCalls.class).holdLoad(account, UUID.randomUUID(), LocalDate.of(2026, 9, 28));
        jdbc.sql("insert into nutrition.food (id, name, source, kcal, protein_g, carbs_g, fat_g) values ('fdc:171477', 'Chicken breast, roasted', 'FOUNDATION', 165, 31, 0, 3.6) on conflict (id) do nothing").update();
        send(account, "POST", "/v1/meals", Map.of("clientId", UUID.randomUUID(), "eatenAt", "2026-09-30T12:30:00Z", "slot", "LUNCH",
                "items", List.of(Map.of("foodId", "fdc:171477", "amount", Map.of("quantity", 200, "unit", "g")))));
        // A recipe and its ingredients (K-413): health data, as meals are.
        send(account, "POST", "/v1/recipes", Map.of("clientId", UUID.randomUUID(), "name", "Chicken bowl", "portions", 2,
                "items", List.of(Map.of("foodId", "fdc:171477", "amount", Map.of("quantity", 300, "unit", "g")))));
        // A food of the user's own, and a star on it and on a database food (K-1063): food-log data, kept with the account as meals are.
        MvcTestResult own = send(account, "POST", "/v1/foods", Map.of("name", "Protein bar", "servingGrams", 50, "kcal", 200, "proteinG", 20,
                "carbsG", 20, "fatG", 6));
        String ownFood = (String) JSON.readValue(own.getResponse().getContentAsString(), Map.class).get("id");
        send(account, "PUT", "/v1/foods/" + ownFood + "/favorite", Map.of());
        send(account, "PUT", "/v1/foods/fdc:171477/favorite", Map.of());
        // A state declared (K-516): sickness is health data (traveling, a busy week and a new gym are not, K-1021).
        send(account, "PUT", "/v1/state", Map.of("kind", "SICK"));
        // A recap given on coming back (K-1501, ADR-278): stored as POST /v1/return/recap stores it, for a gap the clock does not pick.
        jdbc.sql("""
                insert into decision.gap_recap (id, account_id, last_log_on, answered_at, blocks)
                values (gen_random_uuid(), :account, date '2026-09-20', now(),
                        '[{"kind": "DAY", "from": "2026-09-22", "days": ["2026-09-22"], "food": "LESS", "usualPlan": "YES"}]'::jsonb)""")
                .param("account", account.value()).update();
        // A conversation with the coach and a thing it was asked to remember (ADR-092 #3): about the calls, so health data.
        jdbc.sql("insert into coach.message (id, account_id, role, spoken, created_at) values (gen_random_uuid(), :account, 'USER', 'Why less food?', now())")
                .param("account", account.value()).update();
        jdbc.sql("insert into coach.message (id, account_id, role, copy_key, topic, created_at) values (gen_random_uuid(), :account, 'COACH', 'coach.topic.why', 'WHY', now())")
                .param("account", account.value()).update();
        jdbc.sql("insert into coach.memory_item (id, account_id, sentence, created_at) values (gen_random_uuid(), :account, 'I train early in the morning', now())")
                .param("account", account.value()).update();
        // An introductory question asked without a subscription (ADR-092 #7): a count, kept outside the conversation.
        jdbc.sql("insert into subscription.coach_trial_use (account_id, used) values (:account, 1)").param("account", account.value()).update();
        // What the coach's model cost for the account this month (ADR-092 #4): money, no text.
        jdbc.sql("insert into subscription.coach_account_spend (account_id, month, cost_usd) values (:account, date_trunc('month', now())::date, 0.01)").param("account", account.value()).update();
        // A day's use of the coach (K-508): a count, the account's.
        assertThat(context.getBean(app.keel.subscription.Quota.class).take(account, app.keel.subscription.Quota.Use.COACH_MESSAGE)).isPresent();
        // The free full calls spent (ADR-091 Ek 1, K-1201): a count outside the health data.
        context.getBean(app.keel.subscription.FreeCallUse.class).record(account);
        context.getBean(app.keel.subscription.LockedCallsClients.class).mark(account);
        // A subscription from RevenueCat's webhook (K-701): the state and the event that made it, the account's.
        java.time.Instant now = java.time.Instant.now();
        assertThat(app.keel.subscription.TestWebhooks.send(mvc, context, app.keel.subscription.TestWebhooks.event("evt-" + UUID.randomUUID(),
                "INITIAL_PURCHASE", account, now, now.plus(java.time.Duration.ofDays(7)))).getResponse().getStatus()).isEqualTo(200);
        // An answer to the coach's own question (K-512): health data, as the answers to the check-in are.
        send(account, "POST", "/v1/prompts/loads_dropped/answers", Map.of("key", "2026-09-28", "choice", "OK"));
        // This week's check-in (Mondays, UTC): the plan and the call (K-212).
        send(account, "POST", "/v1/check-ins/current/answers", Map.of("clientId", UUID.randomUUID(), "answers", List.of(),
                "weekOf", LocalDate.now(ZoneOffset.UTC).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).toString()));
        // A daily target of the user's own (ADR-110): the number and the change kept, health data with the plan.
        assertThat(send(account, "PUT", "/v1/targets", Map.of("proteinG", 170)).getResponse().getStatus()).isEqualTo(200);
        MvcTestResult workout = send(account, "POST", "/v1/workouts", Map.of("clientId", UUID.randomUUID(), "startedAt", "2026-09-30T15:00:00Z"));
        String id = (String) JSON.readValue(workout.getResponse().getContentAsString(), Map.class).get("id");
        send(account, "POST", "/v1/workouts/" + id + "/sets", Map.of("clientId", UUID.randomUUID(), "exerciseId", "bench_press",
                "setType", "WORKING", "loadKg", 80, "reps", 8, "rir", 1, "supersetId", UUID.randomUUID()));
        // A move of the user's own (K-424): training data, kept with the account.
        send(account, "POST", "/v1/custom-exercises", Map.of("clientId", UUID.randomUUID(), "name", "Landmine press", "kind", "COMPOUND",
                "load", "EXTERNAL", "equipment", "BARBELL", "unilateral", true));
        // What the app counted, an error it caught and what the person wrote (K-1430, ADR-230): kept with the account.
        String sentAt = java.time.Instant.now().toString();
        send(account, "POST", "/v1/telemetry/events", Map.of("appVersion", "1.0.2", "osVersion", "26.1",
                "events", List.of(Map.of("name", "PAYWALL_VIEWED", "at", sentAt, "source", "SETTINGS"))));
        send(account, "POST", "/v1/telemetry/errors", Map.of("appVersion", "1.0.2", "osVersion", "26.1", "errors", List.of(Map.of("at", sentAt,
                "fatal", false, "name", "TypeError", "message", "Cannot read property of undefined", "frames", List.of("at render (main.jsbundle:1:2)")))));
        send(account, "POST", "/v1/feedback", Map.of("appVersion", "1.0.2", "osVersion", "26.1", "deviceModel", "iPhone 16 Pro",
                "text", "Please add a rest timer sound"));
        // A line on the wall, a nod at another person's and one hidden (K-1550, ADR-282): the account's in all three tables.
        send(account, "POST", "/v1/wall/line", Map.of("id", UUID.randomUUID(), "pattern", "same_song"));
        AccountId other = TestSessions.newAccount();
        UUID theirs = UUID.randomUUID();
        send(other, "POST", "/v1/wall/line", Map.of("id", theirs, "pattern", "alone"));
        assertThat(mvc.post().uri("/v1/wall/lines/" + theirs + "/nod").header("Authorization", bearer(account)).exchange()).hasStatus(204);
        assertThat(mvc.post().uri("/v1/wall/lines/" + theirs + "/hide").header("Authorization", bearer(account)).exchange()).hasStatus(204);
        // A finish note, a nod at another person's, that person hidden, and this account hidden by them (K-1562, ADR-284).
        UUID ownNote = UUID.randomUUID();
        UUID theirNote = UUID.randomUUID();
        send(account, "POST", "/v1/wall/note", Map.of("id", ownNote, "note", "bar_stays"));
        send(other, "POST", "/v1/wall/note", Map.of("id", theirNote, "note", "towel"));
        assertThat(mvc.post().uri("/v1/wall/lines/" + theirNote + "/nod").header("Authorization", bearer(account)).exchange()).hasStatus(204);
        assertThat(mvc.post().uri("/v1/wall/lines/" + theirNote + "/hide-person").header("Authorization", bearer(account)).exchange()).hasStatus(204);
        assertThat(mvc.post().uri("/v1/wall/lines/" + ownNote + "/hide-person").header("Authorization", bearer(other)).exchange()).hasStatus(204);
        return account;
    }

    /** Rows per schema.table with an account_id column, for this account. */
    Map<String, Integer> rowsOf(AccountId account) {
        List<String> tables = jdbc.sql("""
                select table_schema || '.' || table_name from information_schema.columns
                where column_name = 'account_id' and table_schema not in ('public', 'pg_catalog', 'information_schema')
                order by 1""").query(String.class).list();
        Map<String, Integer> rows = new TreeMap<>();
        for (String table : tables) {
            rows.put(table, jdbc.sql("select count(*) from " + table + " where account_id = :account")
                    .param("account", account.value()).query(Integer.class).single());
        }
        // identity.account is keyed by id, not account_id.
        rows.put("identity.account", jdbc.sql("select count(*) from identity.account where id = :account")
                .param("account", account.value()).query(Integer.class).single());
        return rows;
    }

    MvcTestResult send(AccountId account, String method, String uri, Object body) {
        var request = "PUT".equals(method) ? mvc.put() : "PATCH".equals(method) ? mvc.patch() : mvc.post();
        MvcTestResult result = request.uri(uri).header("Authorization", bearer(account)).contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(body)).exchange();
        assertThat(result.getResponse().getStatus()).as(method + " " + uri).isLessThan(300);
        return result;
    }

    String bearer(AccountId account) {
        return TestSessions.bearer(context, account);
    }
}
