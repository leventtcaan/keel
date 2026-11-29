package app.keel.nutrition;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Writes the names file (K-1287, {@link FoodNames}) into nutrition.food_name and each named food's search text (nutrition.food.localized, which the
 * fold trigger adds to search_folded), so loading gives exactly the file's names again and again: a name the file no longer has goes, and so does
 * its food's localized text. An id the database lacks (a release dropped it) is skipped and counted. Recorded in nutrition.food_import (NAMES).
 */
@Service
class FoodNameImporter {

    /** {@code foods} named, {@code skipped} ids the database lacks. */
    record Imported(int foods, int skipped) {
    }

    private final NamedParameterJdbcTemplate jdbc;
    private final Clock clock;

    FoodNameImporter(NamedParameterJdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Transactional
    Imported load(List<FoodNames.Entry> entries, String release) {
        String[] ids = entries.stream().map(FoodNames.Entry::food).toArray(String[]::new);
        jdbc.update("delete from nutrition.food_name where not (food_id = any (cast(:ids as text[])))", Map.of("ids", ids));
        jdbc.update("update nutrition.food set localized = null, name = name where localized is not null and not (id = any (cast(:ids as text[])))",
                Map.of("ids", ids));
        int named = 0;
        for (FoodNames.Entry entry : entries) {
            Integer there = jdbc.queryForObject("select count(*) from nutrition.food where id = :id", Map.of("id", entry.food()), Integer.class);
            if (there == null || there == 0) {
                continue;
            }
            jdbc.update("delete from nutrition.food_name where food_id = :id", Map.of("id", entry.food()));
            for (Map.Entry<String, FoodNames.Name> name : entry.names().entrySet()) {
                jdbc.update("insert into nutrition.food_name (food_id, lang, name, aliases) values (:id, :lang, :name, :aliases)",
                        new MapSqlParameterSource("id", entry.food()).addValue("lang", name.getKey()).addValue("name", name.getValue().name())
                                .addValue("aliases", String.join(" | ", name.getValue().aliases())));
            }
            // Written only when it changed: an unchanged text does not fire the fold trigger again on every start. "name = name" fires it (V64's
            // trigger is on update of name, brand or aliases), so the search text takes the names.
            jdbc.update("update nutrition.food set localized = :localized, name = name where id = :id and localized is distinct from :localized",
                    new MapSqlParameterSource("id", entry.food()).addValue("localized", entry.localized()));
            named++;
        }
        jdbc.update("""
                insert into nutrition.food_import (dataset, release, sha256, imported_at, foods, skipped)
                values ('NAMES', :release, :sha, :at, :foods, :skipped)
                on conflict (dataset, release) do update set sha256 = excluded.sha256, imported_at = excluded.imported_at, foods = excluded.foods,
                skipped = excluded.skipped""",
                new MapSqlParameterSource(Map.of("release", release, "sha", sha256(entries.toString()), "at", clock.instant().atOffset(ZoneOffset.UTC),
                        "foods", named, "skipped", entries.size() - named)));
        return new Imported(named, entries.size() - named);
    }

    private static String sha256(String text) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }
}
