package app.keel.coach;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The numbers a person wrote for a draft, and what they count (K-1481, ADR-277 #6; data/coach/draft-words.json, K2): every number of
 * theirs, digits or words (ReplyNumbers; "a", "one", "bir" count as one), and the numbers written right before a word of a kind
 * ("100 kg", "5 tekrar", "30 dk", "yarım saat"). A draft's number is one of theirs, and when they wrote numbers with a word of its kind,
 * one of those; a unit is the person's own word, never the model's.
 */
final class DraftWords {

    /** What a number may count: the words after it in the file. */
    enum Kind { KG, LB, MINUTES, HOURS, REPS, SETS }

    private static final Pattern DIGIT_LETTER = Pattern.compile("(?<=\\p{N})(?=\\p{L})|(?<=\\p{L})(?=\\p{N})");
    private static final Pattern BETWEEN = Pattern.compile("[^\\p{L}\\p{N}.,]+|(?<!\\p{N})[.,]|[.,](?!\\p{N})");
    // A number run is at most a few words long ("two hundred and fifty").
    private static final int RUN = 5;

    private final Map<String, Kind> kinds;
    private final Set<String> ones;
    private final BigDecimal minutesPerHour;

    private final int moveChoices;
    // The longest first: "remember that" before "remember".
    private final List<String> memoryLeads;

    private DraftWords(Map<String, Kind> kinds, Set<String> ones, BigDecimal minutesPerHour, int moveChoices, List<String> memoryLeads) {
        this.kinds = Map.copyOf(kinds);
        this.ones = Set.copyOf(ones);
        this.minutesPerHour = minutesPerHour;
        this.moveChoices = moveChoices;
        this.memoryLeads = memoryLeads.stream().sorted(java.util.Comparator.comparingInt(String::length).reversed()).toList();
    }

    /** How many moves a set card to choose the move on offers at most. */
    int moveChoices() {
        return moveChoices;
    }

    /** The words without the ones a person asks to be remembered with in front ("remember I'm vegetarian": "I'm vegetarian"); as written. */
    String withoutLead(String words) {
        String lower = words.toLowerCase(Locale.ROOT);
        for (String lead : memoryLeads) {
            if (lower.startsWith(lead) && (lower.length() == lead.length() || !Character.isLetterOrDigit(lower.charAt(lead.length())))) {
                String rest = words.substring(lead.length()).replaceFirst("^[\\s:,;.-]+", "");
                return rest.isEmpty() ? words : rest;
            }
        }
        return words;
    }

    static DraftWords fromClasspath() {
        return read(CoachInstructions.read("draft-words.json"));
    }

    /** The words of the file; a word of two kinds, a kind the code does not know or no hour's minutes stops the start. */
    static DraftWords read(String json) {
        JsonNode root = JsonMapper.builder().build().readTree(json);
        Map<String, Kind> kinds = new HashMap<>();
        root.path("kinds").properties().forEach(kind -> {
            Kind named = Arrays.stream(Kind.values()).filter(known -> known.name().equalsIgnoreCase(kind.getKey())).findFirst()
                    .orElseThrow(() -> new IllegalStateException("data/coach/draft-words.json: no kind " + kind.getKey()));
            kind.getValue().forEach(word -> {
                if (kinds.putIfAbsent(word.asString().toLowerCase(Locale.ROOT), named) != null) {
                    throw new IllegalStateException("data/coach/draft-words.json: every word of one kind (" + word.asString() + ")");
                }
            });
        });
        List<String> ones = new ArrayList<>();
        root.path("ones").forEach(word -> ones.add(word.asString().toLowerCase(Locale.ROOT)));
        if (!root.path("minutesPerHour").isNumber() || !root.path("moveChoices").isIntegralNumber() || root.path("moveChoices").asInt() < 2
                || kinds.values().stream().distinct().count() != Kind.values().length) {
            throw new IllegalStateException("data/coach/draft-words.json: every kind has its words, an hour its minutes, a choice two moves or more");
        }
        List<String> leads = new ArrayList<>();
        root.path("memoryLeads").forEach(word -> leads.add(word.asString().toLowerCase(Locale.ROOT)));
        return new DraftWords(kinds, Set.copyOf(ones), root.path("minutesPerHour").decimalValue(), root.path("moveChoices").asInt(), leads);
    }

    /** Every number the person wrote, digits or words, and one when they wrote "a", "one" or "bir". */
    List<BigDecimal> written(String said) {
        List<BigDecimal> numbers = new ArrayList<>(ReplyNumbers.in(said).stream().map(ReplyNumbers.Said::value).toList());
        if (tokens(said).stream().anyMatch(ones::contains)) {
            numbers.add(BigDecimal.ONE);
        }
        return numbers;
    }

    /** Whether {@code number} is one the person wrote. */
    boolean isWritten(BigDecimal number, String said) {
        return written(said).stream().anyMatch(value -> value.compareTo(number) == 0);
    }

    /** The numbers written right before a word of this kind, in order. */
    List<BigDecimal> before(String said, Kind kind) {
        List<String> tokens = tokens(said);
        List<BigDecimal> numbers = new ArrayList<>();
        for (int at = 0; at < tokens.size(); at++) {
            if (kinds.get(tokens.get(at)) == kind) {
                number(tokens.subList(Math.max(0, at - RUN), at)).ifPresent(numbers::add);
            }
        }
        return numbers;
    }

    /** Minutes the person wrote: a number before a minutes word, or one before an hours word in its minutes ("yarım saat": 30). */
    List<BigDecimal> minutes(String said) {
        List<BigDecimal> minutes = new ArrayList<>(before(said, Kind.MINUTES));
        before(said, Kind.HOURS).forEach(hours -> minutes.add(hours.multiply(minutesPerHour)));
        return minutes;
    }

    /** The unit the person wrote: kg or lb when only one of them is in their words; none otherwise. */
    Optional<String> unit(String said) {
        List<String> tokens = tokens(said);
        boolean kg = tokens.stream().anyMatch(token -> kinds.get(token) == Kind.KG);
        boolean lb = tokens.stream().anyMatch(token -> kinds.get(token) == Kind.LB);
        return kg == lb ? Optional.empty() : Optional.of(kg ? "kg" : "lb");
    }

    /** The number the words just before a kind's word make, the longest run that is one number ("two hundred", "yarım", "bir"). */
    private Optional<BigDecimal> number(List<String> before) {
        for (int from = 0; from < before.size(); from++) {
            List<String> run = before.subList(from, before.size());
            if (run.stream().allMatch(token -> ones.contains(token) || "and".equals(token) || !ReplyNumbers.in(token).isEmpty())) {
                List<ReplyNumbers.Said> read = ReplyNumbers.in(String.join(" ", run));
                if (read.size() == 1) {
                    return Optional.of(read.getFirst().value());
                }
                if (read.isEmpty() && run.size() == 1 && ones.contains(run.getFirst())) {
                    return Optional.of(BigDecimal.ONE);
                }
            }
        }
        return Optional.empty();
    }

    /** The words and numbers, lower case, a number and a word written together apart ("100kg", "30dk"). */
    private static List<String> tokens(String said) {
        String read = DIGIT_LETTER.matcher(Words.normalize(said).toLowerCase(Locale.ROOT)).replaceAll(" ");
        return Arrays.stream(BETWEEN.split(read)).filter(token -> !token.isBlank()).toList();
    }
}
