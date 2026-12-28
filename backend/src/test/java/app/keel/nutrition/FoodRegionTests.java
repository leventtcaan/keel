package app.keel.nutrition;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.ZoneId;
import java.util.Optional;
import org.junit.jupiter.api.Test;

/** Which region's foods come first (K-1061): from the device's languages, else the profile's time zone; no preference otherwise. */
class FoodRegionTests {

    @Test
    void theNamesAreShownInTheFirstLanguage() {
        // K-1287: the two-letter code of the first language by weight; none without a header.
        assertThat(FoodRegion.language("tr-TR")).contains("tr");
        assertThat(FoodRegion.language("en-GB, en;q=0.8")).contains("en");
        assertThat(FoodRegion.language("de;q=0.2, tr;q=0.9")).contains("tr");
        assertThat(FoodRegion.language(null)).isEmpty();
        assertThat(FoodRegion.language("??")).isEmpty();
    }

    @Test
    void theCountryOfTheFirstLanguageDecides() {
        assertThat(FoodRegion.of("en-US", Optional.empty())).contains("US");
        assertThat(FoodRegion.of("tr-TR,tr;q=0.9,en;q=0.8", Optional.empty())).contains("TR");
        assertThat(FoodRegion.of("en-US,tr;q=0.5", Optional.empty())).contains("US");
    }

    @Test
    void theWeightsOrderTheLanguagesNotTheirPlaceInTheHeader() {
        assertThat(FoodRegion.of("en-US;q=0.5, tr-TR", Optional.empty())).contains("TR");
    }

    @Test
    void aLanguageWithoutACountryPointsToItsUsualRegion() {
        assertThat(FoodRegion.of("tr", Optional.empty())).contains("TR");
        assertThat(FoodRegion.of("en", Optional.empty())).contains("US");
    }

    @Test
    void aCountryTheDatabaseHasNoFoodsForFallsThroughToTheNextLanguage() {
        assertThat(FoodRegion.of("en-AU,en;q=0.9", Optional.empty())).as("en-AU, then en").contains("US");
        assertThat(FoodRegion.of("fr-FR", Optional.empty())).isEmpty();
        assertThat(FoodRegion.of("de-DE,fr;q=0.5", Optional.empty())).isEmpty();
    }

    @Test
    void noHeaderOrABrokenOneIsNoPreferenceAndThenTheTimeZoneSpeaks() {
        assertThat(FoodRegion.of(null, Optional.empty())).isEmpty();
        assertThat(FoodRegion.of("  ", Optional.empty())).isEmpty();
        assertThat(FoodRegion.of("not a header;;;", Optional.empty())).isEmpty();
        assertThat(FoodRegion.of(null, Optional.of(ZoneId.of("America/New_York")))).contains("US");
        assertThat(FoodRegion.of(null, Optional.of(ZoneId.of("Europe/Istanbul")))).contains("TR");
        assertThat(FoodRegion.of(null, Optional.of(ZoneId.of("Europe/Paris")))).isEmpty();
        assertThat(FoodRegion.of("*", Optional.of(ZoneId.of("America/Chicago")))).as("a wildcard says nothing").contains("US");
    }

    @Test
    void theLanguageBeatsTheTimeZone() {
        assertThat(FoodRegion.of("tr-TR", Optional.of(ZoneId.of("America/New_York")))).contains("TR");
    }

    @Test
    void aLanguageWithoutACountryIsOnlyAGuessTheTimeZoneOfTheProfileBeats() {
        // K-1410: the app sends its language alone ("en"); an English user in Istanbul was read as American and saw US products first.
        assertThat(FoodRegion.of("en", Optional.of(ZoneId.of("Europe/Istanbul")))).contains("TR");
        assertThat(FoodRegion.of("tr", Optional.of(ZoneId.of("America/Chicago")))).as("where they shop").contains("US");
        assertThat(FoodRegion.of("en-AU,en;q=0.9", Optional.of(ZoneId.of("Europe/Istanbul")))).as("a country without foods says nothing").contains("TR");
        assertThat(FoodRegion.of("en", Optional.of(ZoneId.of("Europe/Paris")))).as("a zone without foods leaves the guess").contains("US");
        assertThat(FoodRegion.of("tr", Optional.of(ZoneId.of("America/Toronto")))).as("America is not the United States").contains("TR");
        assertThat(FoodRegion.of(null, Optional.of(ZoneId.of("America/Indiana/Indianapolis")))).contains("US");
        assertThat(FoodRegion.of(null, Optional.of(ZoneId.of("America/Mexico_City")))).isEmpty();
    }

    @Test
    void theUnitedKingdomByItsCountryOrItsTimeZone() {
        // K-1581 (ADR-100 #3, #5): the app sends "en" alone, so in Britain the profile's time zone is what says it.
        assertThat(FoodRegion.of("en-GB,en;q=0.9", Optional.empty())).contains("GB");
        assertThat(FoodRegion.of("en", Optional.of(ZoneId.of("Europe/London")))).contains("GB");
        assertThat(FoodRegion.of("en", Optional.of(ZoneId.of("Europe/Dublin")))).as("Ireland is not the United Kingdom").contains("US");
    }
}
