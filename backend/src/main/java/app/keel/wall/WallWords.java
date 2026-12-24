package app.keel.wall;

import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Every sentence the wall can hold (data/wall/lines.json, ADR-282 #2): patterns, some with a place for one word, the words, and
 * the finish notes, whole as they stand (ADR-284 #4). A line is written here, in the reader's language, from two ids; English where the language is not one we have.
 */
@Component
class WallWords {

    private static final String FILE = "/data/wall/lines.json";
    private static final String PLACE = "{word}";
    private static final String PLACE_CAPITAL = "{Word}";
    private static final Locale FALLBACK = Locale.ENGLISH;
    static final List<Locale> LANGUAGES = List.of(FALLBACK, Locale.of("tr"));

    /** One entry: its texts by language, and whether it can still be chosen. */
    record Entry(String id, Map<String, String> texts, boolean retired) {

        String in(Locale language) {
            return texts.get(language.getLanguage());
        }

        boolean takesWord() {
            return texts.get(FALLBACK.getLanguage()).contains(PLACE) || texts.get(FALLBACK.getLanguage()).contains(PLACE_CAPITAL);
        }
    }

    private final Map<String, Entry> patterns;
    private final Map<String, Entry> words;
    private final Map<String, Entry> notes;

    WallWords() {
        try (InputStream file = WallWords.class.getResourceAsStream(FILE)) {
            JsonNode root = JsonMapper.builder().build().readTree(file);
            this.patterns = entries(root.get("patterns"));
            this.words = entries(root.get("words"));
            this.notes = entries(root.get("notes"));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** The sentence of a line or a finish note, or empty as above. */
    Optional<String> write(WallStore.Item item, Locale language) {
        return item.note() ? writeNote(item.pattern(), language) : write(item.pattern(), item.word(), language);
    }

    /** The reader's languages as the request lists them (Accept-Language), best first. */
    static Locale language(HttpServletRequest request) {
        return language(Collections.list(request.getLocales()));
    }

    /** The first of the reader's languages we have, or English. */
    static Locale language(List<Locale> wanted) {
        return wanted.stream().map(locale -> Locale.of(locale.getLanguage())).filter(LANGUAGES::contains).findFirst().orElse(FALLBACK);
    }

    /** What can be chosen now, as the file orders it. */
    List<Entry> patterns() {
        return offered(patterns);
    }

    List<Entry> words() {
        return offered(words);
    }

    List<Entry> notes() {
        return offered(notes);
    }

    private static List<Entry> offered(Map<String, Entry> entries) {
        return entries.values().stream().filter(entry -> !entry.retired()).toList();
    }

    /** Whether a new finish note can be this: known and not retired. */
    boolean allowsNote(String note) {
        Entry chosen = notes.get(note);
        return chosen != null && !chosen.retired();
    }

    /** The finish note's sentence, or empty when its id is not in the file (it is then not shown). */
    Optional<String> writeNote(String note, Locale language) {
        return Optional.ofNullable(notes.get(note)).map(entry -> entry.in(language));
    }

    /** Whether a new line can be this: both known and not retired, and a word exactly where the pattern takes one. */
    boolean allows(String pattern, String word) {
        Entry chosen = patterns.get(pattern);
        if (chosen == null || chosen.retired() || chosen.takesWord() != (word != null)) {
            return false;
        }
        return word == null || (words.containsKey(word) && !words.get(word).retired());
    }

    /** The sentence, or empty when an id is not in the file (it is then not shown). */
    Optional<String> write(String pattern, String word, Locale language) {
        Entry chosen = patterns.get(pattern);
        if (chosen == null) {
            return Optional.empty();
        }
        String text = chosen.in(language);
        if (!chosen.takesWord()) {
            return Optional.of(text);
        }
        Entry fits = word == null ? null : words.get(word);
        if (fits == null) {
            return Optional.empty();
        }
        String plain = fits.in(language);
        int first = plain.offsetByCodePoints(0, 1);
        String capital = plain.substring(0, first).toUpperCase(language) + plain.substring(first);
        return Optional.of(text.replace(PLACE, plain).replace(PLACE_CAPITAL, capital));
    }

    private static Map<String, Entry> entries(JsonNode list) {
        Map<String, Entry> entries = new LinkedHashMap<>();
        for (JsonNode node : list) {
            Map<String, String> texts = new LinkedHashMap<>();
            for (Locale language : LANGUAGES) {
                texts.put(language.getLanguage(), node.get(language.getLanguage()).asString());
            }
            Entry entry = new Entry(node.get("id").asString(), texts, node.has("retired") && node.get("retired").asBoolean());
            if (entries.put(entry.id(), entry) != null) {
                throw new IllegalStateException(FILE + " has " + entry.id() + " twice");
            }
        }
        return entries;
    }
}
