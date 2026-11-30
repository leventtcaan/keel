package app.keel.telemetry;

import java.util.regex.Pattern;

/**
 * Cleans a caught error's text before it is kept (ADR-230 #4, V3). An error's message can carry what a person typed (a
 * search, a number); after this it carries its shape only: e-mail and web addresses go, quoted text becomes "…", every
 * run of digits becomes "#", whitespace is one space, and the result is cut to its length. A stack line keeps its digits
 * (they are the bundle's line and column, what a source map needs) and loses the rest the same way. The phone cleans the
 * same way first (apps/mobile/src/telemetry/clean.ts); this is the server not trusting it.
 */
final class ClientText {

    private static final Pattern EMAIL = Pattern.compile("[\\w.+-]+@[\\w-]+(\\.[\\w-]+)+");
    private static final Pattern URL = Pattern.compile("(?i)\\b(https?|keel)://\\S+");
    private static final Pattern FOLDERS = Pattern.compile("(?:/[^/\\s():]+)+/");
    private static final Pattern QUOTED = Pattern.compile("\"[^\"]*\"|'[^']*'|“[^”]*”|‘[^’]*’|`[^`]*`");
    private static final Pattern DIGITS = Pattern.compile("\\d+");
    private static final Pattern SPACE = Pattern.compile("\\s+");

    private ClientText() {
    }

    /** An error's name or message: its shape, no digits. */
    static String message(String text, int maxLength) {
        return cut(SPACE.matcher(DIGITS.matcher(common(text)).replaceAll("#")).replaceAll(" ").strip(), maxLength);
    }

    /** A stack line: its code location (digits kept), nothing quoted, no address. */
    static String frame(String text, int maxLength) {
        return cut(SPACE.matcher(common(text)).replaceAll(" ").strip(), maxLength);
    }

    private static String common(String text) {
        if (text == null) {
            return "";
        }
        String cleaned = EMAIL.matcher(text).replaceAll("");
        cleaned = URL.matcher(cleaned).replaceAll("");
        // A file's folders hold the app's container id on this phone: only the file's own name stays.
        cleaned = FOLDERS.matcher(cleaned).replaceAll("");
        return QUOTED.matcher(cleaned).replaceAll("…");
    }

    private static String cut(String text, int maxLength) {
        return text.length() <= maxLength ? text : text.substring(0, maxLength);
    }
}
