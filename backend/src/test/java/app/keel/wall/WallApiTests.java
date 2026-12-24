package app.keel.wall;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.identity.TestSessions;
import app.keel.persistence.PostgresTestConfiguration;
import app.keel.shared.AccountId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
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
import tools.jackson.databind.json.JsonMapper;

/** The wall (K-1550, ADR-282): one line a person, read in the reader's language and never as anyone's, one nod, and hiding. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestConfiguration.class)
class WallApiTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Autowired
    MockMvcTester mvc;

    @Autowired
    ApplicationContext context;

    @Autowired
    JdbcClient jdbc;

    private final AccountId ada = TestSessions.newAccount();
    private final AccountId bora = TestSessions.newAccount();

    @BeforeEach
    void anEmptyWall() {
        jdbc.sql("delete from wall.line").update();
        // Finish notes are read among the lines (ADR-284 #7): another suite's would be counted here.
        jdbc.sql("delete from wall.note").update();
    }

    @Test
    void anotherPersonsLineIsReadInTheReadersLanguageAndSaysNothingOfThem() throws Exception {
        UUID line = leave(ada, "score", "monday");

        Map<String, Object> turkish = wall(bora, "tr-TR");
        assertThat(lines(turkish)).singleElement().satisfies(shown -> assertThat(shown).containsExactlyInAnyOrderEntriesOf(
                Map.of("id", line.toString(), "text", "Ben: 0. Pazartesi: 1.", "daysAgo", 0, "nodded", false)));
        assertThat(lines(wall(bora, "en-US"))).singleElement().satisfies(shown -> assertThat(shown).containsEntry("text", "Me: 0. Monday: 1."));
        assertThat(JSON.writeValueAsString(turkish)).doesNotContain(ada.value().toString());
    }

    @Test
    void onesOwnLineIsNotAmongTheLinesAndIsToldApart() throws Exception {
        leave(ada, "alone", null);

        Map<String, Object> wall = wall(ada, "en");

        assertThat(lines(wall)).isEmpty();
        assertThat((Map<String, Object>) wall.get("own")).containsEntry("text", "Came alone. Turns out I'm not.").containsEntry("nods", 0)
                .containsEntry("newNods", 0).doesNotContainKey("word");
        assertThat(wall(bora, "en")).doesNotContainKey("own");
    }

    @Test
    void aNewLineTakesThePlaceOfTheOneBeforeWithItsNods() throws Exception {
        UUID first = leave(ada, "alone", null);
        act(bora, "/v1/wall/lines/" + first + "/nod");

        leave(ada, "same_song", null);

        assertThat(lines(wall(bora, "en"))).singleElement().satisfies(shown -> assertThat(shown).containsEntry("text", "Same song, third time.")
                .containsEntry("nodded", false));
        assertThat((Map<String, Object>) wall(ada, "en").get("own")).containsEntry("nods", 0);
    }

    @Test
    void theSameIdAgainChangesNothing() throws Exception {
        UUID line = leave(ada, "alone", null);
        act(bora, "/v1/wall/lines/" + line + "/nod");

        MvcTestResult again = send(ada, line, "same_song", null);

        assertThat(again).hasStatusOk();
        assertThat(JSON.readValue(again.getResponse().getContentAsString(), Map.class)).containsEntry("pattern", "alone").containsEntry("nods", 1);
    }

    @Test
    void anotherPersonsIdIsAConflictAndTheirLineStands() throws Exception {
        UUID line = leave(ada, "alone", null);

        assertThat(send(bora, line, "same_song", null)).hasStatus(409);
        assertThat((Map<String, Object>) wall(ada, "en").get("own")).containsEntry("pattern", "alone");
    }

    @Test
    void whatIsNotOnTheListIsRefused() throws Exception {
        assertThat(send(ada, UUID.randomUUID(), "score", null)).hasStatus(400);
        assertThat(send(ada, UUID.randomUUID(), "alone", "monday")).hasStatus(400);
        assertThat(send(ada, UUID.randomUUID(), "score", "82 kg")).hasStatus(400);
        assertThat(send(ada, UUID.randomUUID(), "You can do it", null)).hasStatus(400);
        assertThat(send(ada, null, "alone", null)).hasStatus(400);
        assertThat(wall(ada, "en")).doesNotContainKey("own");
    }

    @Test
    void aNodCountsOnceIsToldToTheOwnerOnlyAndIsNewUntilSeen() throws Exception {
        UUID line = leave(ada, "alone", null);

        act(bora, "/v1/wall/lines/" + line + "/nod");
        act(bora, "/v1/wall/lines/" + line + "/nod");
        act(ada, "/v1/wall/lines/" + line + "/nod");

        assertThat((Map<String, Object>) wall(ada, "en").get("own")).containsEntry("nods", 1).containsEntry("newNods", 1);
        assertThat(lines(wall(bora, "en"))).singleElement().satisfies(shown -> assertThat(shown).containsEntry("nodded", true).doesNotContainKey("nods"));
        assertThat(mvc.post().uri("/v1/wall/line/nods-seen").header("Authorization", bearer(ada)).exchange()).hasStatus(204);
        assertThat((Map<String, Object>) wall(ada, "en").get("own")).containsEntry("nods", 1).containsEntry("newNods", 0);
    }

    @Test
    void linesNotNoddedAtComeFirst() throws Exception {
        UUID known = leave(ada, "alone", null);
        act(bora, "/v1/wall/lines/" + known + "/nod");
        leave(TestSessions.newAccount(), "same_song", null);

        for (int read = 0; read < 5; read++) {
            assertThat(lines(wall(bora, "en"))).extracting(shown -> shown.get("nodded")).containsExactly(false, true);
        }
    }

    @Test
    void aHiddenLineIsGoneForThatReaderAndForEveryoneAtTheThird() throws Exception {
        UUID line = leave(ada, "alone", null);
        AccountId reader = TestSessions.newAccount();

        act(bora, "/v1/wall/lines/" + line + "/hide");
        act(bora, "/v1/wall/lines/" + line + "/hide");
        assertThat(lines(wall(bora, "en"))).isEmpty();
        assertThat(lines(wall(reader, "en"))).hasSize(1);

        act(TestSessions.newAccount(), "/v1/wall/lines/" + line + "/hide");
        assertThat(lines(wall(reader, "en"))).hasSize(1);
        act(TestSessions.newAccount(), "/v1/wall/lines/" + line + "/hide");
        assertThat(lines(wall(reader, "en"))).isEmpty();
    }

    @Test
    void howManyPeopleIsSaidFromFive() throws Exception {
        for (int person = 0; person < 4; person++) {
            leave(TestSessions.newAccount(), "alone", null);
        }
        assertThat(wall(ada, "en")).doesNotContainKey("people");

        leave(TestSessions.newAccount(), "alone", null);
        assertThat(wall(ada, "en")).containsEntry("people", 5);
    }

    @Test
    void aReadIsAtMostADozenLines() throws Exception {
        for (int person = 0; person < 14; person++) {
            leave(TestSessions.newAccount(), "alone", null);
        }
        assertThat(lines(wall(ada, "en"))).hasSize(12);
    }

    @Test
    void aLineTakenDownIsGoneAndANodAtAGoneLineIsStillAnswered() throws Exception {
        UUID line = leave(ada, "alone", null);

        assertThat(mvc.delete().uri("/v1/wall/line").header("Authorization", bearer(ada)).exchange()).hasStatus(204);

        assertThat(lines(wall(bora, "en"))).isEmpty();
        act(bora, "/v1/wall/lines/" + line + "/nod");
        assertThat(jdbc.sql("select count(*) from wall.nod").query(Integer.class).single()).isZero();
    }

    @Test
    void theWallNeedsASession() {
        assertThat(mvc.get().uri("/v1/wall").exchange()).hasStatus(401);
    }

    private UUID leave(AccountId account, String pattern, String word) {
        UUID id = UUID.randomUUID();
        assertThat(send(account, id, pattern, word)).hasStatusOk();
        return id;
    }

    private MvcTestResult send(AccountId account, UUID id, String pattern, String word) {
        Map<String, Object> body = new HashMap<>();
        body.put("id", id);
        body.put("pattern", pattern);
        if (word != null) {
            body.put("word", word);
        }
        return mvc.post().uri("/v1/wall/line").header("Authorization", bearer(account)).contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(body)).exchange();
    }

    private void act(AccountId account, String uri) {
        assertThat(mvc.post().uri(uri).header("Authorization", bearer(account)).exchange()).hasStatus(204);
    }

    private Map<String, Object> wall(AccountId account, String language) throws Exception {
        MvcTestResult result = mvc.get().uri("/v1/wall").header("Authorization", bearer(account)).header("Accept-Language", language).exchange();
        assertThat(result).hasStatusOk();
        return JSON.readValue(result.getResponse().getContentAsString(), Map.class);
    }

    private static List<Map<String, Object>> lines(Map<String, Object> wall) {
        return (List<Map<String, Object>>) wall.get("lines");
    }

    private String bearer(AccountId account) {
        return TestSessions.bearer(context, account);
    }
}
