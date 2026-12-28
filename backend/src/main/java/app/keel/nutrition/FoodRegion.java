package app.keel.nutrition;

import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Which region's foods a user sees first (K-1061, ADR-090 #1): from the country of the request's {@code Accept-Language} ("en-US",
 * "tr-TR"), else from the time zone of the profile, else from the language alone (K-1410: the app sends "en" or "tr" only). A preference for ranking only — a region
 * the database has no foods for (or none known) is no preference, and every food stays findable.
 */
final class FoodRegion {

    /** The regions the database has foods for (nutrition.food.region). */
    static final Set<String> KNOWN = Set.of("US", "TR", "GB");

    // A language alone points to the region whose foods it is most likely about.
    private static final Map<String, String> LANGUAGE_REGION = Map.of("en", "US", "tr", "TR");

    private static final Set<String> US_ZONES = Set.of("America/New_York", "America/Detroit", "America/Chicago", "America/Menominee",
            "America/Denver", "America/Boise", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "America/Juneau", "America/Sitka",
            "America/Metlakatla", "America/Yakutat", "America/Nome", "America/Adak", "Pacific/Honolulu");

    private FoodRegion() {
    }

    /**
     * The country the first language names, when the database has foods for it ("tr-TR"); else the profile's time zone; else the region a
     * language alone points to. K-1410: the app sends its language without a country ("en"), and an English user in Istanbul was read as
     * American (US products first, Turkish ones pushed down); the time zone says where the user shops, the bare language only guesses.
     */
    static Optional<String> of(String acceptLanguage, Optional<ZoneId> zone) {
        Optional<String> country = firstCountry(acceptLanguage);
        if (country.isPresent()) {
            return country;
        }
        Optional<String> byZone = zone.flatMap(FoodRegion::fromZone);
        return byZone.isPresent() ? byZone : fromLanguages(acceptLanguage);
    }

    /** The country of the first language by weight, when it names one the database has foods for. */
    private static Optional<String> firstCountry(String header) {
        if (header == null || header.isBlank()) {
            return Optional.empty();
        }
        try {
            return Locale.LanguageRange.parse(header.strip()).stream().max(Comparator.comparingDouble(Locale.LanguageRange::getWeight))
                    .map(range -> Locale.forLanguageTag(range.getRange()).getCountry()).filter(KNOWN::contains);
        } catch (IllegalArgumentException malformed) {
            return Optional.empty();
        }
    }

    /** The first language of the header, by weight, that points to a known region ("en-GB, en;q=0.8" → US through "en"). */
    static Optional<String> fromLanguages(String header) {
        if (header == null || header.isBlank()) {
            return Optional.empty();
        }
        List<Locale.LanguageRange> ranges;
        try {
            ranges = Locale.LanguageRange.parse(header.strip());
        } catch (IllegalArgumentException malformed) {
            return Optional.empty();
        }
        return ranges.stream().sorted(Comparator.comparingDouble(Locale.LanguageRange::getWeight).reversed())
                .map(range -> region(Locale.forLanguageTag(range.getRange()))).flatMap(Optional::stream).findFirst();
    }

    /**
     * The language the food names are shown in (K-1287): the first language of the header, by weight, as its two-letter code ("tr-TR" → "tr",
     * "en-GB, en;q=0.8" → "en"); none for no header or a malformed one, which shows each food's own name.
     */
    static Optional<String> language(String header) {
        if (header == null || header.isBlank()) {
            return Optional.empty();
        }
        try {
            return Locale.LanguageRange.parse(header.strip()).stream().sorted(Comparator.comparingDouble(Locale.LanguageRange::getWeight).reversed())
                    .map(range -> Locale.forLanguageTag(range.getRange()).getLanguage()).filter(code -> code.matches("^[a-z]{2}$")).findFirst();
        } catch (IllegalArgumentException malformed) {
            return Optional.empty();
        }
    }

    private static Optional<String> region(Locale locale) {
        String country = locale.getCountry();
        if (KNOWN.contains(country)) {
            return Optional.of(country);
        }
        return country.isEmpty() ? Optional.ofNullable(LANGUAGE_REGION.get(locale.getLanguage())) : Optional.empty();
    }

    private static Optional<String> fromZone(ZoneId zone) {
        String id = zone.getId();
        if (id.equals("Europe/Istanbul") || id.equals("Asia/Istanbul") || id.equals("Turkey")) {
            return Optional.of("TR");
        }
        if (id.equals("Europe/London") || id.equals("Europe/Belfast") || id.equals("GB")) {
            return Optional.of("GB");
        }
        // The United States' own zones (IANA zone1970.tab, US): "America/" alone is a whole continent (Toronto, Mexico City, São Paulo;
        // review of #1072, now that the zone comes before a bare language).
        if (US_ZONES.contains(id) || id.startsWith("US/") || id.startsWith("America/Indiana/") || id.startsWith("America/Kentucky/")
                || id.startsWith("America/North_Dakota/")) {
            return Optional.of("US");
        }
        return Optional.empty();
    }
}
