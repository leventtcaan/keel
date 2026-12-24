package app.keel.wall;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import app.keel.identity.TestSessions;
import app.keel.persistence.PostgresTestConfiguration;
import app.keel.shared.AccountId;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CyclicBarrier;
import java.util.function.Supplier;
import java.util.stream.Stream;
import org.assertj.core.api.InstanceOfAssertFactories;
import org.junit.jupiter.api.BeforeEach;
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
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

/** The floor (K-1562, ADR-284): everyone's lines and finish notes, the week's three, and hiding a person nobody names. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestConfiguration.class)
class FloorApiTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Autowired
    MockMvcTester mvc;

    @Autowired
    ApplicationContext context;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    WallCleanup cleanup;

    @Autowired
    WallStore store;

    @Autowired
    TransactionTemplate transactions;

    private final AccountId ada = TestSessions.newAccount();
    private final AccountId bora = TestSessions.newAccount();
    private final AccountId reader = TestSessions.newAccount();

    @BeforeEach
    void anEmptyFloor() {
        jdbc.sql("delete from wall.line").update();
        jdbc.sql("delete from wall.note").update();
        jdbc.sql("delete from wall.hidden_person").update();
    }

    // --- Nothing ties two things to one person ---

    @Test
    void aPersonsLineAndNoteReadExactlyAsTwoPeoplesWould() throws Exception {
        at(leave(ada, "alone", null), 1);
        at(share(ada, "bar_stays"), 2);
        String ofOne = withoutIds(floor(reader, "en"));
        String wallOfOne = withoutIds(wallLines(reader));

        anEmptyFloor();
        at(leave(ada, "alone", null), 1);
        at(share(bora, "bar_stays"), 2);

        // Ids apart (made by the phone for each), the reader's answers are the same to the letter: there is nothing to tell by.
        assertThat(withoutIds(floor(reader, "en"))).isEqualTo(ofOne);
        assertThat(withoutIds(wallLines(reader))).isEqualTo(wallOfOne);
    }

    @Test
    void anotherPersonsItemHasFourFieldsAndNoAnswerNamesAnAccount() throws Exception {
        UUID line = leave(ada, "alone", null);
        UUID note = share(ada, "bar_stays");
        act(bora, "/v1/wall/lines/" + note + "/nod");

        Map<String, Object> floor = floor(reader, "en");

        assertThat(floor.keySet()).containsExactlyInAnyOrder("week", "items", "whole", "own", "notes");
        assertThat(own(floor)).as("own is the reader's, never another's").isEmpty();
        assertThat(items(floor)).hasSize(2).allSatisfy(item -> assertThat(item.keySet()).containsExactlyInAnyOrder("id", "text", "daysAgo", "nodded"));
        assertThat(ids(floor)).containsExactlyInAnyOrder(line.toString(), note.toString());
        for (AccountId anyone : List.of(ada, bora, reader)) {
            assertThat(JSON.writeValueAsString(floor)).doesNotContain(anyone.value().toString());
            assertThat(JSON.writeValueAsString(floor(ada, "en"))).doesNotContain(anyone.value().toString());
        }
    }

    @Test
    void aPersonsLinesAreToldApartToThemselvesOnly() throws Exception {
        leave(ada, "alone", null);
        UUID note = share(ada, "bar_stays");
        act(bora, "/v1/wall/lines/" + note + "/nod");

        assertThat(items(floor(ada, "en"))).extracting(item -> item.get("mine"), item -> item.get("nods"))
                .containsExactlyInAnyOrder(tuple("LINE", 0), tuple("NOTE", 1));
        assertThat(items(floor(bora, "en"))).allSatisfy(item -> assertThat(item).doesNotContainKeys("mine", "nods"));
    }

    @Test
    void whatIsOnesOwnIsAlwaysGivenToTakeDownHoweverMuchCameAfter() throws Exception {
        UUID line = leave(ada, "alone", null);
        at(line, 6);
        UUID note = share(ada, "bar_stays");
        at(note, 5);
        act(bora, "/v1/wall/lines/" + note + "/nod");
        for (int person = 0; person < 50; person++) {
            leave(TestSessions.newAccount(), "same_song", null);
        }

        Map<String, Object> floor = floor(ada, "en");

        assertThat(ids(floor)).doesNotContain(line.toString(), note.toString());
        assertThat(own(floor)).extracting(item -> item.get("id"), item -> item.get("mine"), item -> item.get("nods")).containsExactly(
                tuple(note.toString(), "NOTE", 1), tuple(line.toString(), "LINE", 0));
        assertThat(own(floor(bora, "en"))).isEmpty();
    }

    // --- The feed ---

    @Test
    void everyonesIsListedNewestFirstInTheReadersLanguageWithDaysOnly() throws Exception {
        at(leave(ada, "alone", null), 3);
        at(share(bora, "bar_stays"), 1);

        Map<String, Object> floor = floor(reader, "tr-TR");

        assertThat(items(floor)).extracting(item -> item.get("text"), item -> item.get("daysAgo")).containsExactly(
                tuple("Bugünlük bu kadar. Bar burada kalıyor.", 1),
                tuple("Tek geldim. Tek değilmişim.", 3));
        assertThat(floor).containsEntry("whole", true).containsEntry("week", List.of());
        assertThat((List<Map<String, Object>>) floor.get("notes")).hasSizeGreaterThanOrEqualTo(20).first().asInstanceOf(
                InstanceOfAssertFactories.MAP).containsEntry("text", "Bugünlük bu kadar. Bar burada kalıyor.");
    }

    @Test
    void atMostFiftyAndItSaysWhenThereAreMore() throws Exception {
        for (int person = 0; person < 50; person++) {
            leave(TestSessions.newAccount(), "alone", null);
        }
        assertThat(floor(reader, "en")).containsEntry("whole", true);

        at(leave(ada, "same_song", null), 9);

        Map<String, Object> floor = floor(reader, "en");
        assertThat(items(floor)).hasSize(50).noneMatch(item -> item.get("text").equals("Same song, third time."));
        assertThat(floor).containsEntry("whole", false);
    }

    @Test
    void aNodIsSaidBackToWhoGaveItAndCountedForNobodyElse() throws Exception {
        UUID note = share(ada, "bar_stays");

        act(bora, "/v1/wall/lines/" + note + "/nod");
        act(bora, "/v1/wall/lines/" + note + "/nod");
        act(ada, "/v1/wall/lines/" + note + "/nod");

        assertThat(items(floor(bora, "en"))).singleElement().satisfies(item -> assertThat(item).containsEntry("nodded", true));
        assertThat(items(floor(reader, "en"))).singleElement().satisfies(item -> assertThat(item).containsEntry("nodded", false).doesNotContainKey("nods"));
        assertThat(items(floor(ada, "en"))).singleElement().satisfies(item -> assertThat(item).containsEntry("nods", 1));
    }

    @Test
    void theRestCardMayShowAFinishNoteInTheShapeOfALine() throws Exception {
        UUID note = share(ada, "bar_stays");

        assertThat(wallLines(reader)).singleElement().satisfies(line -> assertThat(line).containsExactlyInAnyOrderEntriesOf(
                Map.of("id", note.toString(), "text", "Done for today. The bar stays.", "daysAgo", 0, "nodded", false)));
        assertThat(wallLines(ada)).isEmpty();
        act(bora, "/v1/wall/lines/" + note + "/hide");
        assertThat(wallLines(bora)).isEmpty();
    }

    // --- The week's three ---

    @Test
    void theWeeksThreeAreTheMostNoddedAtTheOlderFirstWhereTheyTie() throws Exception {
        UUID older = leave(ada, "alone", null);
        at(older, 2);
        UUID most = share(bora, "bar_stays");
        UUID newer = leave(TestSessions.newAccount(), "same_song", null);
        UUID fourth = share(TestSessions.newAccount(), "towel");
        at(older, 3);
        at(newer, 2);
        at(fourth, 1);
        UUID once = leave(TestSessions.newAccount(), "stretching", null);
        nods(most, 3);
        nods(older, 2);
        nods(newer, 2);
        nods(fourth, 2);
        nods(once, 1);

        Map<String, Object> floor = floor(reader, "en");

        assertThat(week(floor)).extracting(item -> item.get("id"), item -> item.get("nods")).containsExactly(
                tuple(most.toString(), 3), tuple(older.toString(), 2),
                tuple(newer.toString(), 2));
        assertThat(ids(floor)).as("the three are not repeated below, and nothing below has a count").containsExactly(once.toString(), fourth.toString());
        assertThat(items(floor)).noneMatch(item -> item.containsKey("nods"));
        assertThat(week(floor(ada, "en"))).filteredOn(item -> item.get("id").equals(older.toString())).singleElement()
                .satisfies(item -> assertThat(item).containsEntry("mine", "LINE"));
    }

    @Test
    void withFewerThanFivePeopleNothingIsRankedHoweverManyNods() throws Exception {
        UUID line = leave(ada, "alone", null);
        nods(line, 4);
        share(ada, "bar_stays");
        for (int person = 0; person < 3; person++) {
            leave(TestSessions.newAccount(), "same_song", null);
        }
        assertThat(week(floor(reader, "en"))).as("four people, five things").isEmpty();

        leave(TestSessions.newAccount(), "same_song", null);
        assertThat(week(floor(reader, "en"))).hasSize(1);
    }

    @Test
    void aNodIsOfTheWeekItWasGivenIn() throws Exception {
        UUID line = leave(ada, "alone", null);
        nods(line, 3);
        for (int person = 0; person < 4; person++) {
            leave(TestSessions.newAccount(), "same_song", null);
        }
        Instant monday = FloorController.weekStart(Instant.now());
        jdbc.sql("update wall.nod set nodded_at = :at").param("at", utc(monday.minusMillis(1))).update();
        assertThat(week(floor(reader, "en"))).isEmpty();

        jdbc.sql("update wall.nod set nodded_at = :at").param("at", utc(monday)).update();
        assertThat(week(floor(reader, "en"))).singleElement().satisfies(item -> assertThat(item).containsEntry("nods", 3));
    }

    // --- Don't show me this person ---

    @Test
    void aHiddenPersonIsGoneForThatReaderWithEverythingTheyLeftAndLeaveLater() throws Exception {
        UUID line = leave(ada, "alone", null);
        share(ada, "bar_stays");
        UUID others = share(bora, "towel");

        act(reader, "/v1/wall/lines/" + line + "/hide-person");

        assertThat(ids(floor(reader, "en"))).containsExactly(others.toString());
        assertThat(wallLines(reader)).extracting(shown -> shown.get("id")).containsExactly(others.toString());
        leave(ada, "same_song", null);
        assertThat(ids(floor(reader, "en"))).as("what they leave later too").containsExactly(others.toString());
        assertThat(items(floor(bora, "en"))).as("nobody else's floor changes").hasSize(3);
        assertThat(items(floor(ada, "en"))).as("nor is the person told").hasSize(3);
    }

    @Test
    void aHiddenPersonIsNotAmongTheWeeksThreeEither() throws Exception {
        UUID line = leave(ada, "alone", null);
        nods(line, 2);
        for (int person = 0; person < 4; person++) {
            leave(TestSessions.newAccount(), "same_song", null);
        }
        assertThat(week(floor(reader, "en"))).hasSize(1);

        act(reader, "/v1/wall/lines/" + line + "/hide-person");

        assertThat(week(floor(reader, "en"))).isEmpty();
    }

    @Test
    void threePeopleHidingThePersonByOneNoteTakeThatNoteDownForEveryone() throws Exception {
        UUID line = leave(ada, "alone", null);
        UUID note = share(ada, "bar_stays");

        act(TestSessions.newAccount(), "/v1/wall/lines/" + note + "/hide-person");
        AccountId twice = TestSessions.newAccount();
        act(twice, "/v1/wall/lines/" + note + "/hide-person");
        act(twice, "/v1/wall/lines/" + note + "/hide-person");
        assertThat(items(floor(reader, "en"))).as("two people").hasSize(2);

        act(TestSessions.newAccount(), "/v1/wall/lines/" + note + "/hide-person");

        assertThat(ids(floor(reader, "en"))).as("the note they hid is gone, the line nobody hid stands").containsExactly(line.toString());
    }

    @Test
    void aPersonCannotBeHiddenByWhatIsGoneOrByOnesOwnAndThatIsSaid() throws Exception {
        UUID line = leave(ada, "alone", null);

        assertThat(post(ada, "/v1/wall/lines/" + line + "/hide-person")).hasStatus(404);
        leave(ada, "same_song", null);
        assertThat(post(reader, "/v1/wall/lines/" + line + "/hide-person")).hasStatus(404);

        assertThat(jdbc.sql("select count(*) from wall.hidden_person").query(Integer.class).single()).isZero();
    }

    @Test
    void anIdSentAtOnceForALineAndANoteIsGivenToOneAndItsOwnerCanBeHidden() throws Exception {
        for (int round = 0; round < 20; round++) {
            AccountId person = TestSessions.newAccount();
            UUID id = UUID.randomUUID();

            List<Integer> answers = together(() -> sendLine(person, id, "alone", null), () -> sendNote(person, id, "bar_stays"));

            assertThat(answers).containsExactlyInAnyOrder(200, 409);
            assertThat(jdbc.sql("select (select count(*) from wall.line where id = :id) + (select count(*) from wall.note where id = :id)")
                    .param("id", id).query(Integer.class).single()).isEqualTo(1);
            act(reader, "/v1/wall/lines/" + id + "/hide-person");
        }
        assertThat(items(floor(reader, "en"))).isEmpty();
    }

    @Test
    void aPersonWhoseIdWasGivenTwiceCanStillBeHidden() throws Exception {
        UUID id = leave(ada, "alone", null);
        OffsetDateTime now = utc(Instant.now());
        for (AccountId owner : List.of(ada, bora)) {
            jdbc.sql("delete from wall.note").update();
            jdbc.sql("insert into wall.note (id, account_id, note, shared_on, shared_at) values (:id, :account, 'towel', :day, :now)").param("id", id)
                    .param("account", owner.value()).param("day", now.toLocalDate()).param("now", now).update();
            AccountId hiding = TestSessions.newAccount();

            act(hiding, "/v1/wall/lines/" + id + "/hide-person");

            assertThat(items(floor(hiding, "en"))).isEmpty();
        }
    }

    // --- Finish notes ---

    @Test
    void oneNoteADayTheSecondTakesTheFirstsPlaceAndTheLineStands() throws Exception {
        UUID line = leave(ada, "alone", null);
        UUID first = share(ada, "bar_stays");
        act(bora, "/v1/wall/lines/" + first + "/nod");

        UUID second = share(ada, "towel");

        assertThat(items(floor(ada, "en"))).extracting(item -> item.get("id"), item -> item.get("nods")).containsExactlyInAnyOrder(
                tuple(line.toString(), 0), tuple(second.toString(), 0));
    }

    @Test
    void yesterdaysNoteStandsBesideTodays() throws Exception {
        UUID yesterday = share(ada, "bar_stays");
        at(yesterday, 1);

        UUID today = share(ada, "towel");

        assertThat(ids(floor(reader, "en"))).containsExactly(today.toString(), yesterday.toString());
    }

    @Test
    void theSameIdAgainChangesNothing() throws Exception {
        UUID note = share(ada, "bar_stays");
        act(bora, "/v1/wall/lines/" + note + "/nod");

        MvcTestResult again = sendNote(ada, note, "towel");

        assertThat(again).hasStatusOk();
        assertThat(JSON.readValue(again.getResponse().getContentAsString(), Map.class)).containsEntry("text", "Done for today. The bar stays.")
                .containsEntry("nods", 1).containsEntry("mine", "NOTE");
    }

    @Test
    void anIdInUseIsAConflictForANoteAndForALine() throws Exception {
        UUID line = leave(ada, "alone", null);
        UUID note = share(ada, "bar_stays");

        assertThat(sendNote(bora, note, "towel")).hasStatus(409);
        assertThat(sendNote(ada, line, "towel")).hasStatus(409);
        assertThat(sendLine(ada, note, "same_song", null)).hasStatus(409);
        assertThat(items(floor(ada, "en"))).hasSize(2);
    }

    @Test
    void whatIsNotOnTheListIsRefused() throws Exception {
        assertThat(sendNote(ada, UUID.randomUUID(), "Squatted 140 today")).hasStatus(400);
        assertThat(sendNote(ada, UUID.randomUUID(), "alone")).hasStatus(400);
        assertThat(sendNote(ada, UUID.randomUUID(), null)).hasStatus(400);
        assertThat(sendNote(ada, null, "bar_stays")).hasStatus(400);
        assertThat(items(floor(ada, "en"))).isEmpty();
    }

    @Test
    void aNoteIsGoneAfterSevenDaysAndDeletedThatNight() throws Exception {
        UUID old = share(ada, "bar_stays");
        jdbc.sql("update wall.note set shared_at = :at, shared_on = :day where id = :id").param("at", utc(Instant.now().minus(7, ChronoUnit.DAYS)))
                .param("day", utc(Instant.now().minus(7, ChronoUnit.DAYS)).toLocalDate()).param("id", old).update();
        UUID young = share(ada, "towel");

        assertThat(ids(floor(reader, "en"))).containsExactly(young.toString());
        assertThat(wallLines(reader)).extracting(shown -> shown.get("id")).containsExactly(young.toString());

        cleanup.cleanUp(Instant.now());
        assertThat(jdbc.sql("select id from wall.note").query(UUID.class).list()).containsExactly(young);
    }

    @Test
    void ofTwoNotesSharedAtOnceTheOneThatDoesNotStandIsToldSo() throws Exception {
        for (int round = 0; round < 20; round++) {
            AccountId person = TestSessions.newAccount();
            UUID one = UUID.randomUUID();
            UUID other = UUID.randomUUID();

            List<Integer> answers = together(() -> sendNote(person, one, "bar_stays"), () -> sendNote(person, other, "towel"));

            // One after the other, the second takes the first's place and both are 200; never is a note answered that was not put up.
            List<UUID> standing = jdbc.sql("select id from wall.note where account_id = :account").param("account", person.value()).query(UUID.class).list();
            assertThat(standing).hasSize(1);
            assertThat(answers.get(standing.getFirst().equals(one) ? 0 : 1)).isEqualTo(200);
            assertThat(answers).allMatch(status -> status == 200 || status == 409);
        }
    }

    @Test
    void aNoteThatLostToAnotherOfTheSameMomentIsAConflict() {
        UUID standing = UUID.randomUUID();
        // The other phone's note is written but not yet committed while this one is sent: it waits, and then it is not the one.
        int answer = transactions.execute(status -> {
            store.share(ada, standing, "bar_stays", Instant.now());
            var sending = CompletableFuture.supplyAsync(() -> sendNote(ada, UUID.randomUUID(), "towel").getResponse().getStatus());
            waitsForALock();
            return sending;
        }).join();

        assertThat(answer).isEqualTo(409);
        assertThat(jdbc.sql("select id from wall.note where account_id = :account").param("account", ada.value()).query(UUID.class).list())
                .containsExactly(standing);
    }

    @Test
    void takingALineDownByItsIdLeavesTheOneLeftSince() throws Exception {
        UUID old = leave(ada, "alone", null);
        UUID since = leave(ada, "same_song", null);

        assertThat(delete(ada, "/v1/wall/lines/" + old)).hasStatus(204);
        assertThat(delete(bora, "/v1/wall/lines/" + since)).hasStatus(204);
        assertThat(ids(floor(reader, "en"))).containsExactly(since.toString());

        assertThat(delete(ada, "/v1/wall/lines/" + since)).hasStatus(204);
        assertThat(items(floor(reader, "en"))).isEmpty();
    }

    @Test
    void aNoteIsTakenDownByItsOwnerOnly() throws Exception {
        UUID note = share(ada, "bar_stays");
        act(bora, "/v1/wall/lines/" + note + "/nod");

        assertThat(mvc.delete().uri("/v1/wall/notes/" + note).header("Authorization", bearer(bora)).exchange()).hasStatus(204);
        assertThat(items(floor(reader, "en"))).hasSize(1);

        assertThat(mvc.delete().uri("/v1/wall/notes/" + note).header("Authorization", bearer(ada)).exchange()).hasStatus(204);
        assertThat(items(floor(reader, "en"))).isEmpty();
        assertThat(jdbc.sql("select count(*) from wall.note_nod where note_id = :note").param("note", note).query(Integer.class).single()).isZero();
    }

    @Test
    void theFloorNeedsASession() {
        assertThat(mvc.get().uri("/v1/wall/floor").exchange()).hasStatus(401);
    }

    /** Both sent at the same moment; their statuses in the order given. */
    @SafeVarargs
    private static List<Integer> together(Supplier<MvcTestResult>... requests) {
        CyclicBarrier start = new CyclicBarrier(requests.length);
        return Stream.of(requests).map(request -> CompletableFuture.supplyAsync(() -> {
            try {
                start.await();
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
            return request.get().getResponse().getStatus();
        }, task -> new Thread(task).start())).toList().stream().map(CompletableFuture::join).toList();
    }

    private void waitsForALock() {
        Instant until = Instant.now().plusSeconds(10);
        while (jdbc.sql("select count(*) from pg_stat_activity where wait_event_type = 'Lock' and query like '%wall.note%'").query(Integer.class).single() == 0) {
            // Inside a transaction the activity is read once and kept, until it is let go of.
            jdbc.sql("select 1 from (select pg_stat_clear_snapshot()) cleared").query(Integer.class).single();
            assertThat(Instant.now()).as("the other request waits for this one").isBefore(until);
            Thread.onSpinWait();
        }
    }

    private MvcTestResult delete(AccountId account, String uri) {
        return mvc.delete().uri(uri).header("Authorization", bearer(account)).exchange();
    }

    private static List<Map<String, Object>> own(Map<String, Object> floor) {
        return (List<Map<String, Object>>) floor.get("own");
    }

    private UUID leave(AccountId account, String pattern, String word) {
        UUID id = UUID.randomUUID();
        assertThat(sendLine(account, id, pattern, word)).hasStatusOk();
        return id;
    }

    private MvcTestResult sendLine(AccountId account, UUID id, String pattern, String word) {
        Map<String, Object> body = new HashMap<>(Map.of("id", id, "pattern", pattern));
        if (word != null) {
            body.put("word", word);
        }
        return send(account, "/v1/wall/line", body);
    }

    private UUID share(AccountId account, String note) {
        UUID id = UUID.randomUUID();
        assertThat(sendNote(account, id, note)).hasStatusOk();
        return id;
    }

    private MvcTestResult sendNote(AccountId account, UUID id, String note) {
        Map<String, Object> body = new HashMap<>();
        body.put("id", id);
        body.put("note", note);
        return send(account, "/v1/wall/note", body);
    }

    private MvcTestResult send(AccountId account, String uri, Map<String, Object> body) {
        return mvc.post().uri(uri).header("Authorization", bearer(account)).contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(body)).exchange();
    }

    private MvcTestResult post(AccountId account, String uri) {
        return mvc.post().uri(uri).header("Authorization", bearer(account)).exchange();
    }

    private void act(AccountId account, String uri) {
        assertThat(post(account, uri)).hasStatus(204);
    }

    private void nods(UUID item, int people) {
        for (int person = 0; person < people; person++) {
            act(TestSessions.newAccount(), "/v1/wall/lines/" + item + "/nod");
        }
    }

    /** As if left that many days ago (and an hour, so the day is whole). */
    private void at(UUID item, int daysAgo) {
        OffsetDateTime then = utc(Instant.now().minus(daysAgo, ChronoUnit.DAYS).minus(1, ChronoUnit.HOURS));
        jdbc.sql("update wall.line set left_at = :then where id = :id").param("then", then).param("id", item).update();
        jdbc.sql("update wall.note set shared_at = :then, shared_on = :day where id = :id").param("then", then).param("day", then.toLocalDate())
                .param("id", item).update();
    }

    private static OffsetDateTime utc(Instant instant) {
        return instant.atOffset(ZoneOffset.UTC);
    }

    private Map<String, Object> floor(AccountId account, String language) throws Exception {
        return read(account, "/v1/wall/floor", language);
    }

    /** Sorted by text: the wall's own order is by chance. */
    private List<Map<String, Object>> wallLines(AccountId account) throws Exception {
        List<Map<String, Object>> lines = new ArrayList<>((List<Map<String, Object>>) read(account, "/v1/wall", "en").get("lines"));
        lines.sort(Comparator.comparing(line -> (String) line.get("text")));
        return lines;
    }

    private Map<String, Object> read(AccountId account, String uri, String language) throws Exception {
        MvcTestResult result = mvc.get().uri(uri).header("Authorization", bearer(account)).header("Accept-Language", language).exchange();
        assertThat(result).hasStatusOk();
        return JSON.readValue(result.getResponse().getContentAsString(), Map.class);
    }

    private static String withoutIds(Object answer) {
        return JSON.writeValueAsString(answer).replaceAll("[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}", "id");
    }

    private static List<Map<String, Object>> items(Map<String, Object> floor) {
        return (List<Map<String, Object>>) floor.get("items");
    }

    private static List<Map<String, Object>> week(Map<String, Object> floor) {
        return (List<Map<String, Object>>) floor.get("week");
    }

    private static List<Object> ids(Map<String, Object> floor) {
        return items(floor).stream().map(item -> item.get("id")).toList();
    }

    private String bearer(AccountId account) {
        return TestSessions.bearer(context, account);
    }
}
