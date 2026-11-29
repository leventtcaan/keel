package app.keel.nutrition;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The names file (K-1287, ADR-100 #4 and Ek 4: data/food/names.json): for a generic food, its name in a language and the other words a user
 * may type for it, written by the project and each checked (a Wikidata item, whose labels are CC0, or "manual"). Pure: the text in, the names out;
 * a file that breaks a rule (a food twice, a language code that is not two letters, an empty name, no check) is refused whole.
 */
final class FoodNames {

    /** A food's name in one language and its aliases. */
    record Name(String name, List<String> aliases) {
    }

    /** One food's names, by language code. */
    record Entry(String food, String check, Map<String, Name> names) {

        /** Every name and alias in every language, one text: what the search may match the food by (nutrition.food.localized). */
        String localized() {
            List<String> words = new ArrayList<>();
            names.values().forEach(name -> {
                words.add(name.name());
                words.addAll(name.aliases());
            });
            return String.join(" | ", words);
        }
    }

    private static final Pattern LANGUAGE = Pattern.compile("^[a-z]{2}$");
    private static final Pattern CHECK = Pattern.compile("^(Q[0-9]+|manual)$");

    private FoodNames() {
    }

    static String version(String json) {
        return JsonMapper.builder().build().readTree(json).path("version").asString();
    }

    static List<Entry> read(String json) {
        JsonNode root = JsonMapper.builder().build().readTree(json);
        List<Entry> entries = new ArrayList<>();
        Set<String> foods = new HashSet<>();
        for (JsonNode node : root.path("foods")) {
            String food = node.path("food").asString("");
            String check = node.path("check").asString("");
            if (food.isBlank() || !foods.add(food)) {
                throw new IllegalArgumentException("names: a food id is missing or twice: " + food);
            }
            if (!CHECK.matcher(check).matches()) {
                throw new IllegalArgumentException("names: " + food + " has no check (a Wikidata item or \"manual\")");
            }
            Map<String, Name> names = new LinkedHashMap<>();
            for (var field : node.path("names").properties()) {
                String lang = field.getKey();
                String name = field.getValue().path("name").asString("").strip();
                if (!LANGUAGE.matcher(lang).matches() || name.isEmpty()) {
                    throw new IllegalArgumentException("names: " + food + " has a bad language or an empty name: " + lang);
                }
                List<String> aliases = new ArrayList<>();
                field.getValue().path("aliases").forEach(alias -> aliases.add(alias.asString().strip()));
                names.put(lang, new Name(name, List.copyOf(aliases)));
            }
            if (names.isEmpty()) {
                throw new IllegalArgumentException("names: " + food + " has no name");
            }
            entries.add(new Entry(food, check, Map.copyOf(names)));
        }
        return List.copyOf(entries);
    }
}
