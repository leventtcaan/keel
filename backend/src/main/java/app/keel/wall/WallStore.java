package app.keel.wall;

import app.keel.shared.AccountId;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** The wall schema's rows (K-1550, ADR-282). */
@Component
class WallStore {

    /** Another person's line as the reader's page needs it: never whose it is. */
    record Line(UUID id, String pattern, String word, Instant leftAt, boolean nodded) {
    }

    /** One's own line with its nods. */
    record Own(UUID id, String pattern, String word, int nods, int newNods) {
    }

    private final JdbcClient jdbc;

    WallStore(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Lines for this reader: not their own, not hidden by them, not hidden by enough others; the ones not nodded at first, else at random. */
    List<Line> lines(AccountId reader, int hiddenAt, int limit) {
        return jdbc.sql("""
                select l.id, l.pattern, l.word, l.left_at,
                       exists (select 1 from wall.nod n where n.line_id = l.id and n.account_id = :reader) as nodded
                from wall.line l
                where l.account_id <> :reader
                  and not exists (select 1 from wall.hidden_line h where h.line_id = l.id and h.account_id = :reader)
                  and (select count(*) from wall.hidden_line h where h.line_id = l.id) < :hiddenAt
                order by nodded, random()
                limit :limit""")
                .param("reader", reader.value()).param("hiddenAt", hiddenAt).param("limit", limit)
                .query((row, n) -> new Line(row.getObject("id", UUID.class), row.getString("pattern"), row.getString("word"),
                        instant(row, "left_at"), row.getBoolean("nodded"))).list();
    }

    int people() {
        return jdbc.sql("select count(*) from wall.line").query(Integer.class).single();
    }

    Optional<Own> own(AccountId account) {
        return jdbc.sql("""
                select l.id, l.pattern, l.word, count(n.line_id) as nods,
                       count(n.line_id) filter (where n.nodded_at > l.nods_seen_at) as new_nods
                from wall.line l left join wall.nod n on n.line_id = l.id
                where l.account_id = :account
                group by l.account_id, l.id, l.pattern, l.word""")
                .param("account", account.value())
                .query((row, n) -> new Own(row.getObject("id", UUID.class), row.getString("pattern"), row.getString("word"),
                        row.getInt("nods"), row.getInt("new_nods"))).optional();
    }

    Optional<UUID> ownerOf(UUID line) {
        return jdbc.sql("select account_id from wall.line where id = :id").param("id", line).query(UUID.class).optional();
    }

    /** The account's line from now on; the one before goes with its nods and hides (the cascade). Two at once: the first stands. */
    void leave(AccountId account, UUID id, String pattern, String word, Instant now) {
        takeDown(account);
        jdbc.sql("""
                insert into wall.line (account_id, id, pattern, word, left_at, nods_seen_at)
                values (:account, :id, :pattern, :word, :now, :now)
                on conflict (account_id) do nothing""")
                .param("account", account.value()).param("id", id).param("pattern", pattern).param("word", word).param("now", utc(now)).update();
    }

    void takeDown(AccountId account) {
        jdbc.sql("delete from wall.line where account_id = :account").param("account", account.value()).update();
    }

    void nodsSeen(AccountId account, Instant now) {
        jdbc.sql("update wall.line set nods_seen_at = :now where account_id = :account").param("now", utc(now)).param("account", account.value()).update();
    }

    /** Once a person and line; nothing at one's own or at one that is gone. */
    void nod(AccountId account, UUID line, Instant now) {
        mark("nod", "nodded_at", account, line, now);
    }

    void hide(AccountId account, UUID line, Instant now) {
        mark("hidden_line", "hidden_at", account, line, now);
    }

    private void mark(String table, String at, AccountId account, UUID line, Instant now) {
        jdbc.sql("insert into wall." + table + " (line_id, account_id, " + at + ") "
                + "select l.id, :account, :now from wall.line l where l.id = :line and l.account_id <> :account "
                + "on conflict (line_id, account_id) do nothing")
                .param("account", account.value()).param("now", utc(now)).param("line", line).update();
    }

    /** Everything kept of the account, for its export (K-214): ids and moments, never whose line was nodded at or hidden. */
    Map<String, Object> export(AccountId account) {
        Map<String, Object> section = new LinkedHashMap<>();
        section.put("lines", jdbc.sql("select pattern, word, left_at from wall.line where account_id = :account").param("account", account.value())
                .query((row, n) -> {
                    Map<String, Object> line = new LinkedHashMap<>();
                    line.put("pattern", row.getString("pattern"));
                    if (row.getString("word") != null) {
                        line.put("word", row.getString("word"));
                    }
                    line.put("leftAt", instant(row, "left_at"));
                    return line;
                }).list());
        section.put("nods", moments("nod", "nodded_at", account));
        section.put("hidden", moments("hidden_line", "hidden_at", account));
        return section;
    }

    private List<Map<String, Object>> moments(String table, String at, AccountId account) {
        return jdbc.sql("select " + at + " from wall." + table + " where account_id = :account order by " + at).param("account", account.value())
                .query((row, n) -> Map.<String, Object>of("at", instant(row, at))).list();
    }

    void deleteAccount(AccountId account) {
        takeDown(account);
        for (String table : List.of("wall.nod", "wall.hidden_line")) {
            jdbc.sql("delete from " + table + " where account_id = :account").param("account", account.value()).update();
        }
    }

    private static Instant instant(ResultSet row, String column) throws SQLException {
        return row.getObject(column, OffsetDateTime.class).toInstant();
    }

    private static OffsetDateTime utc(Instant instant) {
        return instant.atOffset(ZoneOffset.UTC);
    }
}
