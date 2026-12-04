package app.keel.nutrition;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The words a person writes for a measure (K-1484, data/food/measure-words.json; K2: no word in the code): "dilim" may be a food's
 * "1 slice", "bardak" a su bardağı (tr:su-bardagi), "tablespoon" a "1 tbsp". Words only: what a measure weighs is the food's serving or
 * the Turkish household measure, never this file. A word is read as the search folds it.
 */
final class MeasureWords {

    private static final String RESOURCE = "/data/food/measure-words.json";

    private final Map<String, List<String>> units;

    private MeasureWords(Map<String, List<String>> units) {
        this.units = Map.copyOf(units);
    }

    /** The words this build ships with; a word twice stops the start. */
    static MeasureWords load() {
        try (InputStream in = MeasureWords.class.getResourceAsStream(RESOURCE)) {
            if (in == null) {
                throw new IllegalStateException("missing " + RESOURCE);
            }
            JsonNode root = JsonMapper.builder().build().readTree(new String(in.readAllBytes(), StandardCharsets.UTF_8));
            Map<String, List<String>> units = new HashMap<>();
            for (JsonNode word : root.path("words")) {
                List<String> named = new ArrayList<>();
                word.path("units").forEach(unit -> named.add(unit.asString()));
                for (JsonNode said : word.path("said")) {
                    if (named.isEmpty() || units.putIfAbsent(FoodSearchTerms.fold(said.asString().strip()), List.copyOf(named)) != null) {
                        throw new IllegalStateException(RESOURCE + ": every word once, with a unit (" + said.asString() + ")");
                    }
                }
            }
            return new MeasureWords(units);
        } catch (IOException unreadable) {
            throw new UncheckedIOException(unreadable);
        }
    }

    /** The units the word may be, in order (a plural "s" read as its singular); none for a word the file does not have. */
    List<String> units(String word) {
        String folded = FoodSearchTerms.fold(word.strip());
        return units.getOrDefault(folded, folded.endsWith("s") ? units.getOrDefault(folded.substring(0, folded.length() - 1), List.of()) : List.of());
    }

    /** The words without the measures in them ("dilim pide": pide; "çay bardağı süt": süt), two-word measures first; as written. */
    String without(String words) {
        String[] said = words.strip().split("\\s+");
        List<String> kept = new ArrayList<>();
        for (int at = 0; at < said.length; at++) {
            if (at + 1 < said.length && units.containsKey(FoodSearchTerms.fold(said[at] + " " + said[at + 1]))) {
                at++;
            } else if (!isMeasure(said[at])) {
                kept.add(said[at]);
            }
        }
        return String.join(" ", kept);
    }

    /** Whether the word names a measure: one the file has, or a serving's measure word it reads them as (a plural "s" too). */
    boolean isMeasure(String word) {
        String folded = FoodSearchTerms.fold(word.strip());
        String singular = folded.endsWith("s") ? folded.substring(0, folded.length() - 1) : folded;
        return units.containsKey(folded) || units.values().stream().flatMap(List::stream)
                .anyMatch(unit -> !unit.startsWith(TurkishMeasures.PREFIX) && (unit.equals(folded) || unit.equals(singular)));
    }
}
