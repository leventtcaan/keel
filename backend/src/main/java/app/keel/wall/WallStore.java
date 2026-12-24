package app.keel.wall;

import app.keel.shared.AccountId;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** The wall schema's rows (K-1550, ADR-282): the lines and, since ADR-284 (K-1562), the finish notes, read as one list. */
@Component
class WallStore {

    /**
     * A line or a finish note as a reader's page needs it: never whose it is, only whether it is the reader's own.
     *
     * @param pattern the line's pattern, or the note's sentence (then without a word)
     * @param nods    this week's in {@link #week}, all of them elsewhere
     */
    record Item(UUID id, boolean note, String pattern, String word, Instant leftAt, boolean own, boolean nodded, int nods) {
    }

    /** One's own line with its nods. */
    record Own(UUID id, String pattern, String word, int nods, int newNods) {
    }

    /** Whose an id is, for the server's own use. */
    record Owner(UUID account, boolean note) {
    }

    /**
     * What stands, both kinds alike (a note past its keep does not), who nodded at it and who hid it; {@code shown} is what this
     * reader may see: not hidden by enough people, not by them, and by nobody they hid.
     */
    private static final String STANDING = """
            with item as (
                select id, account_id, false as is_note, pattern, word, left_at from wall.line
                union all
                select id, account_id, true, note, null, shared_at from wall.note where shared_at > :notesFrom),
            nodded as (
                select line_id as id, account_id, nodded_at from wall.nod
                union all
                select note_id, account_id, nodded_at from wall.note_nod),
            hidden as (
                select line_id as id, account_id from wall.hidden_line
                union all
                select note_id, account_id from wall.hidden_note),
            standing as (
                select i.* from item i where (select count(*) from hidden h where h.id = i.id) < :hiddenAt),
            shown as (
                select s.*, s.account_id = :reader as own,
                       exists (select 1 from nodded n where n.id = s.id and n.account_id = :reader) as by_reader
                from standing s
                where not exists (select 1 from hidden h where h.id = s.id and h.account_id = :reader)
                  and not exists (select 1 from wall.hidden_person p where p.account_id = :reader and p.hidden_account_id = s.account_id))
            """;

    private final JdbcClient jdbc;

    WallStore(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** What a rest can show this reader: not their own; the ones not nodded at first, else at random. */
    List<Item> lines(AccountId reader, int hiddenAt, Instant notesFrom, int limit) {
        return standing("select *, 0 as nods from shown where not own order by by_reader, random() limit :limit", reader, hiddenAt, notesFrom)
                .param("limit", limit).query(WallStore::item).list();
    }

    /** Everything this reader may see, newest first. */
    List<Item> newest(AccountId reader, int hiddenAt, Instant notesFrom, int limit) {
        return standing("""
                select s.*, (select count(*) from nodded n where n.id = s.id) as nods
                from shown s order by s.left_at desc, s.id limit :limit""", reader, hiddenAt, notesFrom)
                .param("limit", limit).query(WallStore::item).list();
    }

    /** The most nodded at since {@code weekStart} of what this reader may see, from {@code minNods} up; where they tie, the older first. */
    List<Item> week(AccountId reader, int hiddenAt, Instant notesFrom, Instant weekStart, int minNods, int limit) {
        return standing("""
                select s.*, w.nods
                from shown s join (select id, count(*) as nods from nodded where nodded_at >= :weekStart group by id) w on w.id = s.id
                where w.nods >= :minNods
                order by w.nods desc, s.left_at, s.id limit :limit""", reader, hiddenAt, notesFrom)
                .param("weekStart", utc(weekStart)).param("minNods", minNods).param("limit", limit).query(WallStore::item).list();
    }

    /** How many different people have something on the floor, whoever reads it. */
    int peopleOnTheFloor(AccountId reader, int hiddenAt, Instant notesFrom) {
        return standing("select count(distinct account_id) from standing", reader, hiddenAt, notesFrom).query(Integer.class).single();
    }

    private JdbcClient.StatementSpec standing(String select, AccountId reader, int hiddenAt, Instant notesFrom) {
        return jdbc.sql(STANDING + select).param("reader", reader.value()).param("hiddenAt", hiddenAt).param("notesFrom", utc(notesFrom));
    }

    private static Item item(ResultSet row, int n) throws SQLException {
        return new Item(row.getObject("id", UUID.class), row.getBoolean("is_note"), row.getString("pattern"), row.getString("word"),
                instant(row, "left_at"), row.getBoolean("own"), row.getBoolean("by_reader"), row.getInt("nods"));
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

    /**
     * Whose id this is before it is given to a line or a note: one id is one thing, across both tables. Two requests with the same id
     * take turns here until their transactions end, so the second sees what the first made of it.
     */
    List<Owner> claim(UUID id) {
        jdbc.sql("select 1 from pg_advisory_xact_lock(hashtextextended(:scope, 0))").param("scope", "wall:" + id).query(Integer.class).single();
        return ownersOf(id);
    }

    /** Whose line or note this is; more than one only where an id was given twice, before {@link #claim}. */
    List<Owner> ownersOf(UUID id) {
        return jdbc.sql("""
                select account_id, false as is_note from wall.line where id = :id
                union all
                select account_id, true from wall.note where id = :id""").param("id", id)
                .query((row, n) -> new Owner(row.getObject("account_id", UUID.class), row.getBoolean("is_note"))).list();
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

    /** Only this line of the account's: one left since stands. */
    void takeDown(AccountId account, UUID id) {
        jdbc.sql("delete from wall.line where id = :id and account_id = :account").param("id", id).param("account", account.value()).update();
    }

    /**
     * The account's finish note of this UTC day; the day's earlier one goes with its nods and hides. Two at once: the first stands, and
     * the answer is false for the other.
     */
    boolean share(AccountId account, UUID id, String note, Instant now) {
        jdbc.sql("delete from wall.note where account_id = :account and shared_on = :day").param("account", account.value()).param("day", day(now)).update();
        return jdbc.sql("""
                insert into wall.note (id, account_id, note, shared_on, shared_at) values (:id, :account, :note, :day, :now)
                on conflict (account_id, shared_on) do nothing""")
                .param("id", id).param("account", account.value()).param("note", note).param("day", day(now)).param("now", utc(now)).update() == 1;
    }

    /** Everything of the account's own that is kept, newest first: whatever the feed's limit or others' hiding leaves out. */
    List<Item> owned(AccountId account, Instant notesFrom) {
        return jdbc.sql("""
                select l.id, false as is_note, l.pattern, l.word, l.left_at, true as own, false as by_reader,
                       (select count(*) from wall.nod n where n.line_id = l.id) as nods
                from wall.line l where l.account_id = :account
                union all
                select t.id, true, t.note, null, t.shared_at, true, false, (select count(*) from wall.note_nod n where n.note_id = t.id)
                from wall.note t where t.account_id = :account and t.shared_at > :notesFrom
                order by left_at desc, id""")
                .param("account", account.value()).param("notesFrom", utc(notesFrom)).query(WallStore::item).list();
    }

    void takeNoteDown(AccountId account, UUID id) {
        jdbc.sql("delete from wall.note where id = :id and account_id = :account").param("id", id).param("account", account.value()).update();
    }

    void deleteNotesUpTo(Instant last) {
        jdbc.sql("delete from wall.note where shared_at <= :last").param("last", utc(last)).update();
    }

    void nodsSeen(AccountId account, Instant now) {
        jdbc.sql("update wall.line set nods_seen_at = :now where account_id = :account").param("now", utc(now)).param("account", account.value()).update();
    }

    /** Once a person and line or note; nothing at one's own or at one that is gone. */
    void nod(AccountId account, UUID id, Instant now) {
        mark("nod", "line_id", "line", "nodded_at", account, id, now);
        mark("note_nod", "note_id", "note", "nodded_at", account, id, now);
    }

    void hide(AccountId account, UUID id, Instant now) {
        mark("hidden_line", "line_id", "line", "hidden_at", account, id, now);
        mark("hidden_note", "note_id", "note", "hidden_at", account, id, now);
    }

    /** Nothing by {@code hidden} is shown to the account again, what they leave later included. */
    void hidePerson(AccountId account, UUID hidden, Instant now) {
        jdbc.sql("""
                insert into wall.hidden_person (account_id, hidden_account_id, hidden_at) values (:account, :hidden, :now)
                on conflict (account_id, hidden_account_id) do nothing""")
                .param("account", account.value()).param("hidden", hidden).param("now", utc(now)).update();
    }

    private void mark(String table, String key, String of, String at, AccountId account, UUID id, Instant now) {
        jdbc.sql("insert into wall." + table + " (" + key + ", account_id, " + at + ") "
                + "select i.id, :account, :now from wall." + of + " i where i.id = :id and i.account_id <> :account "
                + "on conflict (" + key + ", account_id) do nothing")
                .param("account", account.value()).param("now", utc(now)).param("id", id).update();
    }

    /** Everything kept of the account, for its export (K-214): ids and moments, never whose line was nodded at, or who was hidden. */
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
        section.put("notes", jdbc.sql("select note, shared_at from wall.note where account_id = :account order by shared_at").param("account", account.value())
                .query((row, n) -> Map.<String, Object>of("note", row.getString("note"), "sharedAt", instant(row, "shared_at"))).list());
        section.put("noteNods", moments("note_nod", "nodded_at", account));
        section.put("hiddenNotes", moments("hidden_note", "hidden_at", account));
        section.put("hiddenPeople", moments("hidden_person", "hidden_at", account));
        return section;
    }

    private List<Map<String, Object>> moments(String table, String at, AccountId account) {
        return jdbc.sql("select " + at + " from wall." + table + " where account_id = :account order by " + at).param("account", account.value())
                .query((row, n) -> Map.<String, Object>of("at", instant(row, at))).list();
    }

    void deleteAccount(AccountId account) {
        for (String table : List.of("line", "note", "nod", "note_nod", "hidden_line", "hidden_note", "hidden_person")) {
            jdbc.sql("delete from wall." + table + " where account_id = :account").param("account", account.value()).update();
        }
        jdbc.sql("delete from wall.hidden_person where hidden_account_id = :account").param("account", account.value()).update();
    }

    private static Instant instant(ResultSet row, String column) throws SQLException {
        return row.getObject(column, OffsetDateTime.class).toInstant();
    }

    private static LocalDate day(Instant instant) {
        return utc(instant).toLocalDate();
    }

    private static OffsetDateTime utc(Instant instant) {
        return instant.atOffset(ZoneOffset.UTC);
    }
}
