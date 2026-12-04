package app.keel.coach;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * A move the person named, found among the catalog's (K-1481: draft_sets, draft_swap). A move's id is its English name ("bench_press",
 * "leg_press"); the model gives the person's words in English ("bench", "leg press", "squats"). A move holds the words when every word is
 * one of its id's, a plural "s" aside; it is named by them when its id is those words and nothing more. The move is sure when it is the
 * one so named, else the only one holding the words among today's planned moves, else the only one holding them at all; otherwise the
 * person chooses (the moves found, today's first, the named ones next, the plainest next).
 */
final class MoveNames {

    /** The moves holding the words, in the order to offer them, and the one that is sure; none sure when two are alike. */
    record Found(List<String> candidates, Optional<String> sure) {

        Found {
            candidates = List.copyOf(candidates);
        }
    }

    private MoveNames() {
    }

    /**
     * The moves of {@code ids} the words name, today's planned moves ({@code today}) first. No word, or none holding them: nothing found.
     */
    static Found find(String words, Collection<String> ids, Collection<String> today) {
        List<String> said = tokens(words);
        if (said.isEmpty()) {
            return new Found(List.of(), Optional.empty());
        }
        List<String> holding = ids.stream().distinct().filter(id -> holds(id, said)).sorted(Comparator.<String, Boolean>comparing(id -> !today.contains(id))
                .thenComparing(id -> !named(id, said)).thenComparing(id -> tokens(id).size()).thenComparing(Comparator.naturalOrder())).toList();
        // Named exactly first: "deadlift" is the deadlift even on a day with a Romanian deadlift planned; then today's ("bench" on a bench day).
        return new Found(holding, only(named(holding, said)).or(() -> only(holding.stream().filter(today::contains).toList())).or(() -> only(holding)));
    }

    /** Whether two names are the same words, a plural aside ("squat", "Squats"). */
    static boolean alike(String one, String other) {
        String joined = String.join("_", tokens(other));
        return !joined.isEmpty() && named(joined, tokens(one));
    }

    private static List<String> named(List<String> ids, List<String> said) {
        return ids.stream().filter(id -> named(id, said)).toList();
    }

    private static Optional<String> only(List<String> ids) {
        return ids.size() == 1 ? Optional.of(ids.getFirst()) : Optional.empty();
    }

    private static boolean holds(String id, List<String> said) {
        List<String> own = tokens(id);
        return said.stream().allMatch(word -> own.stream().anyMatch(part -> same(word, part)));
    }

    private static boolean named(String id, List<String> said) {
        List<String> own = tokens(id);
        return own.size() == said.size() && holds(id, said) && own.stream().allMatch(part -> said.stream().anyMatch(word -> same(word, part)));
    }

    /**
     * Whether the person's words name the move: every word of its id among theirs, a plural or a Turkish suffix aside ("leg pressle" names
     * leg_press). K-1482: a swap is to a move the person named, never one the model picked.
     */
    static boolean namedIn(String id, String said) {
        List<String> words = tokens(said);
        return tokens(id).stream().allMatch(part -> words.stream().anyMatch(word -> same(word, part) || word.startsWith(part)));
    }

    /** One word, a plural aside: "squats" is "squat", "presses" "press", "ups" "up". */
    private static boolean same(String word, String part) {
        return word.equals(part) || word.equals(part + "s") || word.equals(part + "es") || part.equals(word + "s");
    }

    /** The words lower case and in plain letters (Turkish letters to their Latin base: "şınav" is "sinav"), split at anything else. */
    static List<String> tokens(String words) {
        String plain = Normalizer.normalize(Words.normalize(words).toLowerCase(Locale.ROOT).replace('ı', 'i'), Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return new ArrayList<>(Arrays.stream(plain.split("[^a-z0-9]+")).filter(word -> !word.isEmpty()).toList());
    }
}
