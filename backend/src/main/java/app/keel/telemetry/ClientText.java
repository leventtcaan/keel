package app.keel.telemetry;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Cuts a caught error to its shape before it is kept (ADR-230 #4, V3): what a person typed — a food's name, a note, a number,
 * an address — never reaches a row, whatever the phone sent. An allow list, not a deny list:
 * <ul>
 *   <li>a <b>name</b> is a known identifier ("TypeError"), otherwise "Error";</li>
 *   <li>a <b>message</b> keeps its first line only; addresses and folders go; quoted text becomes "…", and an unclosed quote
 *   takes everything after it; digits become "#"; then each word stays only if it is on data/telemetry/error-words.json or
 *   is a listed API name, or is code whose every part (at dots and capitals) is a listed word — every other word becomes "…";</li>
 *   <li>a <b>stack line</b> stays only in the form {@code at <identifier> (<file>:<line>:<column>)} (or without the name, or
 *   Hermes' "address at", or {@code name@file:line:column}), rewritten to that form; any other line is dropped.</li>
 * </ul>
 * The phone cuts the same way first (apps/mobile/src/telemetry/clean.ts, the same word file); this is the server not trusting it.
 */
final class ClientText {

    private static final Set<String> WORDS = words();

    private static final Pattern EMAIL = Pattern.compile("[\\w.+-]+@[\\w-]+(\\.[\\w-]+)+");
    private static final Pattern URL = Pattern.compile("(?i)\\b[a-z][a-z0-9+.-]*://\\S*");
    private static final Pattern FOLDERS = Pattern.compile("(?:/[^/\\s():]+)+/");
    private static final Pattern QUOTED = Pattern.compile("\"[^\"\\n]*\"|'[^'\\n]*'|“[^”\\n]*”|‘[^’\\n]*’|`[^`\\n]*`|«[^»\\n]*»");
    /** A quote left after the pairs are gone opens text that never closes: it and everything after it go. */
    private static final Pattern UNCLOSED = Pattern.compile("[\"'“”‘’`«»].*$", Pattern.DOTALL);
    private static final Pattern DIGITS = Pattern.compile("\\d+");
    private static final Pattern SPACE = Pattern.compile("\\s+");
    private static final Pattern EDGE_PUNCTUATION = Pattern.compile("^([\\p{Punct}…]*)(.*?)([\\p{Punct}…]*)$");
    private static final Set<String> IDENTIFIERS = list("identifiers", false);
    private static final Pattern IDENTIFIER = Pattern.compile("^[A-Za-z_$][A-Za-z0-9_$]{0,79}$");
    /** Code: identifiers joined by dots, perhaps called ("a.b()"); each part is then cut before every capital letter. */
    private static final Pattern CODE = Pattern.compile("^[A-Za-z][A-Za-z0-9]*(\\.[A-Za-z][A-Za-z0-9]*)*(\\(\\))?$");
    private static final Pattern HUMP = Pattern.compile("(?=[A-Z])|\\.");
    private static final Pattern MARKS = Pattern.compile("^[#.…]+$");
    private static final Pattern RUN_OF_ELLIPSES = Pattern.compile("…(\\s*…)+");
    /** "at name (file:1:2)", "at name (address at file:1:2)", "at file:1:2", "name@file:1:2". Identifiers and file names only. */
    private static final Pattern FRAME = Pattern.compile(
            "^\\s*(?:at\\s+(?:([A-Za-z_$<][A-Za-z0-9_$.<>]{0,79})\\s+)?\\(?(?:address at\\s+)?|([A-Za-z_$<][A-Za-z0-9_$.<>]{0,79})@)"
                    + "([A-Za-z0-9_.-]{1,80}):(\\d{1,9}):(\\d{1,9})\\)?\\s*$");

    private ClientText() {
    }

    /** An error's type: an identifier, or "Error". */
    static String name(String text) {
        String name = text == null ? "" : text.strip();
        return IDENTIFIER.matcher(name).matches() && known(name) ? name : "Error";
    }

    /** An error's message: its shape only. */
    static String message(String text, int maxLength) {
        if (text == null) {
            return "";
        }
        String line = text.lines().findFirst().orElse("");
        line = EMAIL.matcher(line).replaceAll(" ");
        line = URL.matcher(line).replaceAll(" ");
        line = FOLDERS.matcher(line).replaceAll("");
        line = QUOTED.matcher(line).replaceAll("…");
        line = UNCLOSED.matcher(line).replaceAll("…");
        line = DIGITS.matcher(line).replaceAll("#");
        List<String> kept = new ArrayList<>();
        for (String token : SPACE.split(line.strip())) {
            if (!token.isEmpty()) {
                kept.add(keep(token));
            }
        }
        String shape = RUN_OF_ELLIPSES.matcher(String.join(" ", kept)).replaceAll("…");
        return shape.length() <= maxLength ? shape : shape.substring(0, maxLength);
    }

    /** A stack line in its one allowed form, or empty (the caller drops it). */
    static String frame(String text, int maxLength) {
        if (text == null) {
            return "";
        }
        String line = FOLDERS.matcher(text.strip()).replaceAll("");
        Matcher frame = FRAME.matcher(line);
        if (!frame.matches()) {
            return "";
        }
        String function = frame.group(1) != null ? frame.group(1) : frame.group(2);
        String place = frame.group(3) + ":" + frame.group(4) + ":" + frame.group(5);
        String clean = function == null ? "at " + place : "at " + function + " (" + place + ")";
        return clean.length() <= maxLength ? clean : "";
    }

    /** A word stays as it is only when it is known; otherwise only its place does ("…"). */
    private static String keep(String token) {
        Matcher edges = EDGE_PUNCTUATION.matcher(token);
        if (!edges.matches()) {
            return "…";
        }
        String core = edges.group(2);
        if (core.isEmpty() || MARKS.matcher(core).matches() || known(core)) {
            return edges.group(1) + core + edges.group(3);
        }
        return "…";
    }

    /**
     * Known: on the word list (ignoring case), one of the listed API identifiers exactly, or code whose every part — cut at
     * dots and before each capital — is on the word list ("TypeError", "JSON.parse()"). Unknown code goes, however much it
     * looks like code ("ada.lovelace", "KitKat", "getlure.xyz"): a missing word is the accepted cost (the K-1430 review).
     */
    private static boolean known(String core) {
        String bare = core.endsWith("()") ? core.substring(0, core.length() - 2) : core;
        if (WORDS.contains(core.toLowerCase(Locale.ROOT)) || IDENTIFIERS.contains(bare)) {
            return true;
        }
        if (!CODE.matcher(core).matches()) {
            return false;
        }
        for (String part : HUMP.split(bare)) {
            if (!part.isEmpty() && !WORDS.contains(part.toLowerCase(Locale.ROOT))) {
                return false;
            }
        }
        return true;
    }

    private static Set<String> words() {
        return list("words", true);
    }

    private static Set<String> list(String field, boolean lowerCase) {
        try (InputStream in = ClientText.class.getClassLoader().getResourceAsStream("data/telemetry/error-words.json")) {
            if (in == null) {
                throw new IllegalStateException("data/telemetry/error-words.json is not on the classpath");
            }
            JsonNode words = JsonMapper.builder().build().readTree(in).get(field);
            List<String> list = new ArrayList<>();
            words.forEach(word -> list.add(lowerCase ? word.asString().toLowerCase(Locale.ROOT) : word.asString()));
            return list.stream().collect(Collectors.toUnmodifiableSet());
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
