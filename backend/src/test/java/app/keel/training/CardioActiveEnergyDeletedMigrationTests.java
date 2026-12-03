package app.keel.training;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.persistence.PostgresTestConfiguration;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * V77 (K-1477, ADR-276): health data text 8 no longer names active energy, so the watch's energy an earlier app kept with a
 * cardio session is deleted for good. The session itself is training data and stays (ADR-007). Run here on rows in the old
 * form, since the migration itself ran at start.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@Import(PostgresTestConfiguration.class)
class CardioActiveEnergyDeletedMigrationTests {

    private static final Path V77 = Path.of("src/main/resources/db/migration/V77__training_cardio_active_energy_deleted.sql");

    @Autowired
    JdbcClient jdbc;

    private void session(UUID account, String source, Integer energy) {
        jdbc.sql("""
                insert into training.cardio_session (id, account_id, client_id, day, minutes, source, active_energy_kcal)
                values (:id, :account, :client, :day, 30, :source, :energy)""")
                .param("id", UUID.randomUUID()).param("account", account).param("client", UUID.randomUUID())
                .param("day", LocalDate.of(2026, 9, 30)).param("source", source).param("energy", energy).update();
    }

    @Test
    void theEnergyIsDeletedAndTheSessionsStay() throws Exception {
        UUID account = UUID.randomUUID();
        session(account, "APPLE_HEALTH", 280);
        session(account, "APPLE_HEALTH", null);
        session(account, "MANUAL", null);

        // The comments go first: they may hold a semicolon, and the statements are run one by one.
        String sql = Files.readAllLines(V77).stream().filter(line -> !line.strip().startsWith("--")).collect(Collectors.joining("\n"));
        for (String statement : Arrays.stream(sql.split(";")).filter(part -> !part.isBlank()).toList()) {
            jdbc.sql(statement).update();
        }

        assertThat(jdbc.sql("select source, active_energy_kcal from training.cardio_session where account_id = :account order by source")
                .param("account", account)
                .query((row, n) -> row.getString("source") + ":" + row.getObject("active_energy_kcal")).list())
                .containsExactlyInAnyOrder("APPLE_HEALTH:null", "APPLE_HEALTH:null", "MANUAL:null");
    }
}
