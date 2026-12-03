package app.keel.measurement;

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
 * V76 (K-1477, ADR-276): health data text 8 no longer names sleep and active energy, so what an earlier app sent of them is
 * deleted for good. A day keeps its steps; a day that held nothing else goes. Run here on rows in the old form, since the
 * migration itself ran at start.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@Import(PostgresTestConfiguration.class)
class SleepAndActiveEnergyDeletedMigrationTests {

    private static final Path V76 = Path.of("src/main/resources/db/migration/V76__measurement_activity_day_sleep_energy_deleted.sql");

    @Autowired
    JdbcClient jdbc;

    private void day(UUID account, LocalDate day, Integer steps, Integer sleep, Integer energy) {
        jdbc.sql("""
                insert into measurement.activity_day (account_id, day, steps, sleep_minutes, active_energy_kcal)
                values (:account, :day, :steps, :sleep, :energy)""")
                .param("account", account).param("day", day).param("steps", steps).param("sleep", sleep).param("energy", energy).update();
    }

    private List<List<String>> days(UUID account) {
        return jdbc.sql("select day, steps, sleep_minutes, active_energy_kcal from measurement.activity_day where account_id = :account order by day")
                .param("account", account)
                .query((row, n) -> List.of(row.getObject("day", LocalDate.class).toString(), String.valueOf(row.getObject("steps")),
                        String.valueOf(row.getObject("sleep_minutes")), String.valueOf(row.getObject("active_energy_kcal"))))
                .list();
    }

    @Test
    void sleepAndActiveEnergyAreDeletedAndADayLeftWithNothingGoes() throws Exception {
        UUID account = UUID.randomUUID();
        day(account, LocalDate.of(2026, 9, 28), 7000, 431, 517);
        day(account, LocalDate.of(2026, 9, 29), null, 420, null);
        day(account, LocalDate.of(2026, 9, 30), null, null, 300);
        day(account, LocalDate.of(2026, 10, 1), 8200, null, null);

        // The comments go first: they may hold a semicolon, and the statements are run one by one.
        String sql = Files.readAllLines(V76).stream().filter(line -> !line.strip().startsWith("--")).collect(Collectors.joining("\n"));
        for (String statement : Arrays.stream(sql.split(";")).filter(part -> !part.isBlank()).toList()) {
            jdbc.sql(statement).update();
        }

        assertThat(days(account)).containsExactly(List.of("2026-09-28", "7000", "null", "null"), List.of("2026-10-01", "8200", "null", "null"));
    }
}
