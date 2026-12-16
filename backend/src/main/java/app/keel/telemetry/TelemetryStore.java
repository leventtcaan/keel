package app.keel.telemetry;

import app.keel.shared.AccountId;
import app.keel.telemetry.EventFields.AnonymousEventName;
import app.keel.telemetry.EventFields.EventOutcome;
import app.keel.telemetry.TelemetryController.ClientError;
import app.keel.telemetry.TelemetryController.Event;
import java.sql.Array;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** The telemetry schema's rows (K-1430, ADR-230): written as they come, read back only for the account's own export. */
@Component
class TelemetryStore {

    private final JdbcClient jdbc;
    private final JdbcTemplate template;

    TelemetryStore(JdbcClient jdbc, JdbcTemplate template) {
        this.jdbc = jdbc;
        this.template = template;
    }

    void events(AccountId account, Instant received, String appVersion, String osVersion, List<Event> events) {
        for (Event event : events) {
            jdbc.sql("""
                    insert into telemetry.product_event (account_id, name, occurred_at, received_at, app_version, os_version, step, source,
                        outcome, duration_ms, answer, changed, plan, channel, kind)
                    values (:account, :name, :at, :received, :appVersion, :osVersion, :step, :source, :outcome, :durationMs, :answer, :changed, :plan,
                        :channel, :kind)""")
                    .param("account", account.value()).param("name", event.name().name()).param("at", utc(event.at()))
                    .param("received", utc(received)).param("appVersion", appVersion).param("osVersion", osVersion)
                    .param("step", name(event.step())).param("source", name(event.source())).param("outcome", name(event.outcome()))
                    .param("durationMs", event.durationMs()).param("answer", name(event.answer())).param("changed", event.changed())
                    .param("plan", name(event.plan())).param("channel", name(event.channel())).param("kind", name(event.kind())).update();
        }
    }

    /** The app version a day's counters keep apart in place of any further one (ADR-280 #3). */
    static final String OTHER_VERSION = "other";

    /**
     * One more of a step before sign-in on this day (ADR-280 #3): a counter, never a row of a person. A version the day has not
     * seen, once it already holds {@code versionsPerDay} of them, is counted as "other": the route is open, so its rows are bounded.
     */
    void count(LocalDate day, String appVersion, AnonymousEventName name, EventOutcome outcome, int versionsPerDay) {
        boolean known = jdbc.sql("""
                select exists (select 1 from telemetry.anonymous_count where day = :day and app_version = :appVersion)
                    or (select count(distinct app_version) from telemetry.anonymous_count where day = :day and app_version <> :other) < :limit""")
                .param("day", day).param("appVersion", appVersion).param("other", OTHER_VERSION).param("limit", versionsPerDay)
                .query(Boolean.class).single();
        String version = known ? appVersion : OTHER_VERSION;
        jdbc.sql("""
                insert into telemetry.anonymous_count (day, app_version, name, outcome, count) values (:day, :appVersion, :name, :outcome, 1)
                on conflict on constraint anonymous_count_key do update set count = telemetry.anonymous_count.count + 1""")
                .param("day", day).param("appVersion", version).param("name", name.name()).param("outcome", name(outcome)).update();
    }

    void errors(AccountId account, Instant received, String appVersion, String osVersion, List<ClientError> errors) {
        for (ClientError error : errors) {
            template.execute((java.sql.Connection connection) -> {
                Array frames = connection.createArrayOf("text", error.frames().toArray());
                try (var insert = connection.prepareStatement("""
                        insert into telemetry.client_error (account_id, occurred_at, received_at, app_version, os_version, fatal, error_name,
                            message, frames, screen)
                        values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")) {
                    insert.setObject(1, account.value());
                    insert.setObject(2, utc(error.at()));
                    insert.setObject(3, utc(received));
                    insert.setString(4, appVersion);
                    insert.setString(5, osVersion);
                    insert.setBoolean(6, error.fatal());
                    insert.setString(7, error.name());
                    insert.setString(8, error.message());
                    insert.setArray(9, frames);
                    insert.setString(10, error.screen());
                    return insert.executeUpdate();
                } finally {
                    frames.free();
                }
            });
        }
    }

    void feedback(AccountId account, Instant sent, String appVersion, String osVersion, String body, String deviceModel) {
        jdbc.sql("""
                insert into telemetry.feedback (id, account_id, sent_at, body, app_version, os_version, device_model)
                values (:id, :account, :sent, :body, :appVersion, :osVersion, :deviceModel)""")
                .param("id", UUID.randomUUID()).param("account", account.value()).param("sent", utc(sent)).param("body", body)
                .param("appVersion", appVersion).param("osVersion", osVersion).param("deviceModel", deviceModel).update();
    }

    /** Everything kept of the account, for its export (K-214): the rows as they are, oldest first. */
    Map<String, Object> export(AccountId account) {
        Map<String, Object> section = new LinkedHashMap<>();
        section.put("events", jdbc.sql("""
                select name, occurred_at, app_version, os_version, step, source, outcome, duration_ms, answer, changed, plan, channel, kind
                from telemetry.product_event where account_id = :account order by occurred_at, id""")
                .param("account", account.value()).query((row, n) -> {
                    Map<String, Object> event = new LinkedHashMap<>();
                    event.put("name", row.getString("name"));
                    event.put("at", row.getObject("occurred_at", java.time.OffsetDateTime.class).toInstant());
                    event.put("appVersion", row.getString("app_version"));
                    event.put("osVersion", row.getString("os_version"));
                    putIfPresent(event, "step", row.getString("step"));
                    putIfPresent(event, "source", row.getString("source"));
                    putIfPresent(event, "outcome", row.getString("outcome"));
                    putIfPresent(event, "durationMs", row.getObject("duration_ms"));
                    putIfPresent(event, "answer", row.getString("answer"));
                    putIfPresent(event, "changed", row.getObject("changed"));
                    putIfPresent(event, "plan", row.getString("plan"));
                    putIfPresent(event, "channel", row.getString("channel"));
                    putIfPresent(event, "kind", row.getString("kind"));
                    return event;
                }).list());
        section.put("errors", jdbc.sql("""
                select occurred_at, app_version, os_version, fatal, error_name, message, frames, screen
                from telemetry.client_error where account_id = :account order by occurred_at, id""")
                .param("account", account.value()).query((row, n) -> {
                    Map<String, Object> error = new LinkedHashMap<>();
                    error.put("at", row.getObject("occurred_at", java.time.OffsetDateTime.class).toInstant());
                    error.put("appVersion", row.getString("app_version"));
                    error.put("osVersion", row.getString("os_version"));
                    error.put("fatal", row.getBoolean("fatal"));
                    error.put("name", row.getString("error_name"));
                    error.put("message", row.getString("message"));
                    error.put("frames", List.of((String[]) row.getArray("frames").getArray()));
                    putIfPresent(error, "screen", row.getString("screen"));
                    return error;
                }).list());
        section.put("feedback", jdbc.sql("""
                select sent_at, body, app_version, os_version, device_model from telemetry.feedback where account_id = :account order by sent_at""")
                .param("account", account.value()).query((row, n) -> {
                    Map<String, Object> feedback = new LinkedHashMap<>();
                    feedback.put("sentAt", row.getObject("sent_at", java.time.OffsetDateTime.class).toInstant());
                    feedback.put("text", row.getString("body"));
                    feedback.put("appVersion", row.getString("app_version"));
                    feedback.put("osVersion", row.getString("os_version"));
                    feedback.put("deviceModel", row.getString("device_model"));
                    return feedback;
                }).list());
        return section;
    }

    void deleteAccount(AccountId account) {
        for (String table : List.of("telemetry.product_event", "telemetry.client_error", "telemetry.feedback")) {
            jdbc.sql("delete from " + table + " where account_id = :account").param("account", account.value()).update();
        }
    }

    /** Deletes every row older than its keep (ADR-230 #8); the counters before sign-in go with the events' keep (ADR-280 #3). */
    void deleteOlderThan(Instant events, Instant errors, Instant feedback) {
        jdbc.sql("delete from telemetry.product_event where occurred_at < :cutoff").param("cutoff", utc(events)).update();
        jdbc.sql("delete from telemetry.anonymous_count where day < :cutoff").param("cutoff", LocalDate.ofInstant(events, ZoneOffset.UTC)).update();
        jdbc.sql("delete from telemetry.client_error where received_at < :cutoff").param("cutoff", utc(errors)).update();
        jdbc.sql("delete from telemetry.feedback where sent_at < :cutoff").param("cutoff", utc(feedback)).update();
    }

    private static java.time.OffsetDateTime utc(Instant instant) {
        return instant.atOffset(ZoneOffset.UTC);
    }

    private static String name(Enum<?> value) {
        return value == null ? null : value.name();
    }

    private static void putIfPresent(Map<String, Object> map, String key, Object value) {
        if (value != null) {
            map.put(key, value);
        }
    }
}
