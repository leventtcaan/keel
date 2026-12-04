package app.keel.nutrition;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

/**
 * A staple's everyday word names the cooked food (K-1495, ADR-100 Ek 11): "pirinç", "makarna", "mercimek" are what a person ate, and the raw
 * (dry) food weighs about three times the energy. The raw one stays reachable by "çiğ"/"raw" ("kuru"/"dry" for pasta). The ids and stored names
 * are USDA SR Legacy rows read on the production food table (4 Dec 2026).
 */
class CookedStaplesTests {

    /** A staple: its raw row, its cooked row, the everyday words (cooked) and the words that ask for the raw one, in en and tr. */
    private record Staple(String raw, String rawStored, String cooked, String cookedStored, List<String> everyday, List<String> rawWords) {
    }

    private static final List<Staple> STAPLES = List.of(
            new Staple("fdc:168877", "Rice, white, long-grain, regular, raw, enriched", "fdc:168878", "Rice, white, long-grain, regular, enriched, cooked",
                    List.of("rice", "white rice", "pirinç", "beyaz pirinç"), List.of("raw rice", "çiğ pirinç")),
            new Staple("fdc:169703", "Rice, brown, long-grain, raw (Includes foods for USDA's Food Distribution Program)", "fdc:169704",
                    "Rice, brown, long-grain, cooked (Includes foods for USDA's Food Distribution Program)",
                    List.of("brown rice", "esmer pirinç"), List.of("raw brown rice", "çiğ esmer pirinç")),
            new Staple("fdc:170688", "Bulgur, dry", "fdc:170287", "Bulgur, cooked", List.of("bulgur"), List.of("dry bulgur", "çiğ bulgur")),
            new Staple("fdc:169736", "Pasta, dry, enriched", "fdc:169737", "Pasta, cooked, enriched, without added salt",
                    List.of("pasta", "spaghetti", "makarna", "spagetti"), List.of("dry pasta", "kuru makarna")),
            new Staple("fdc:169699", "Couscous, dry", "fdc:169700", "Couscous, cooked", List.of("couscous", "kuskus"), List.of("dry couscous", "çiğ kuskus")),
            new Staple("fdc:168874", "Quinoa, uncooked", "fdc:168917", "Quinoa, cooked", List.of("quinoa", "kinoa"), List.of("raw quinoa", "çiğ kinoa")),
            new Staple("fdc:172420", "Lentils, raw", "fdc:172421", "Lentils, mature seeds, cooked, boiled, without salt",
                    List.of("lentils", "lentil", "mercimek"), List.of("raw lentils", "çiğ mercimek")),
            new Staple("fdc:173756", "Chickpeas (garbanzo beans, bengal gram), mature seeds, raw", "fdc:173757",
                    "Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt",
                    List.of("chickpeas", "chickpea", "nohut"), List.of("raw chickpeas", "çiğ nohut")),
            new Staple("fdc:175202", "Beans, white, mature seeds, raw", "fdc:175203", "Beans, white, mature seeds, cooked, boiled, without salt",
                    List.of("white beans", "fasulye"), List.of("raw white beans", "çiğ kuru fasulye")),
            new Staple("fdc:175193", "Beans, kidney, all types, mature seeds, raw", "fdc:173740",
                    "Beans, kidney, all types, mature seeds, cooked, boiled, without salt",
                    List.of("kidney beans", "kırmızı fasulye"), List.of("raw kidney beans", "çiğ kırmızı fasulye")));

    private static Map<String, FoodNames.Entry> file() throws IOException {
        return FoodNames.read(Files.readString(Path.of("../data/food/names.json"))).stream()
                .collect(Collectors.toMap(FoodNames.Entry::food, Function.identity()));
    }

    /** Every name and alias of a food, folded as the search folds them. */
    private static List<String> said(FoodNames.Entry entry) {
        List<String> all = new ArrayList<>();
        entry.names().values().forEach(name -> {
            all.add(FoodSearchTerms.fold(name.name()));
            name.aliases().forEach(alias -> all.add(FoodSearchTerms.fold(alias)));
        });
        return all;
    }

    @Test
    void theEverydayWordNamesTheCookedFoodAndNoOtherFood() throws IOException {
        Map<String, FoodNames.Entry> file = file();
        for (Staple staple : STAPLES) {
            assertThat(file).as(staple.cooked()).containsKey(staple.cooked());
            for (String word : staple.everyday()) {
                assertThat(said(file.get(staple.cooked()))).as(word + " names " + staple.cookedStored()).contains(FoodSearchTerms.fold(word));
                assertThat(file.values().stream().filter(entry -> !entry.food().equals(staple.cooked())).filter(entry -> said(entry).contains(FoodSearchTerms.fold(word)))
                        .map(FoodNames.Entry::food).toList()).as("no other food is named " + word).isEmpty();
            }
        }
    }

    @Test
    void theRawFoodIsReachedByAskingForItRaw() throws IOException {
        Map<String, FoodNames.Entry> file = file();
        for (Staple staple : STAPLES) {
            assertThat(file).as(staple.raw()).containsKey(staple.raw());
            for (String word : staple.rawWords()) {
                assertThat(said(file.get(staple.raw()))).as(word + " names " + staple.rawStored()).contains(FoodSearchTerms.fold(word));
            }
            // Its shown name says the state in each language: a person who sees it knows it is not what is on the plate.
            file.get(staple.raw()).names().forEach((language, name) -> assertThat(FoodSearchTerms.fold(name.name()))
                    .as(language + " name of " + staple.rawStored()).containsPattern("\\b(raw|dry|cig|kuru)\\b"));
            file.get(staple.cooked()).names().forEach((language, name) -> assertThat(FoodSearchTerms.fold(name.name()))
                    .as(language + " name of " + staple.cookedStored()).containsPattern("\\b(cooked|pismis|haslanmis)\\b"));
        }
    }

    private static final TurkishMeasures MEASURES = TurkishMeasures.load();

    private static BigDecimal cup(String stored) {
        return MEASURES.grams(stored, "tr:su-bardagi").orElseThrow(() -> new AssertionError("no su bardağı of " + stored));
    }

    @Test
    void aGlassOfTheRawGrainOrLegumeWeighsTheRawRowAndTheCookedTheCookedRow() {
        // TÜBER 2022 + Rakıcıoğlu, Tablo 2 (tr-measures.json): pirinç/bulgur çiğ 160-170 g, pişmiş 140-150 g; kuru baklagil çiğ 160-180 g, pişmiş 150 g.
        assertThat(cup("Rice, white, long-grain, regular, raw, enriched")).isEqualByComparingTo("165");
        assertThat(cup("Bulgur, dry")).isEqualByComparingTo("165");
        assertThat(cup("Rice, white, long-grain, regular, enriched, cooked")).isEqualByComparingTo("145");
        assertThat(cup("Bulgur, cooked")).isEqualByComparingTo("145");
        assertThat(cup("Lentils, raw")).isEqualByComparingTo("170");
        assertThat(cup("Beans, white, mature seeds, raw")).isEqualByComparingTo("170");
        assertThat(cup("Lentils, mature seeds, cooked, boiled, without salt")).isEqualByComparingTo("150");
        assertThat(MEASURES.grams("Rice, white, long-grain, regular, raw, enriched", "tr:yemek-kasigi")).contains(new BigDecimal("15"));
    }

    @Test
    void aPilafIsCookedGrainEvenWithItsPossessiveEnding() {
        assertThat(cup("Pirinç pilavı")).isEqualByComparingTo("145");
        assertThat(cup("Bulgur pilavı")).isEqualByComparingTo("145");
        assertThat(cup("Şehriyeli pilav")).isEqualByComparingTo("145");
    }

    @Test
    void freshPodsSproutsAndFlourAreNoDryLegumeOrGrain() {
        assertThat(MEASURES.forFood("Peas, green, raw")).isEmpty();
        assertThat(MEASURES.forFood("Beans, snap, green, raw")).isEmpty();
        assertThat(MEASURES.forFood("Lentils, sprouted, raw")).isEmpty();
        assertThat(MEASURES.forFood("Beans, lima, immature seeds, raw")).isEmpty();
        assertThat(MEASURES.forFood("Rice noodles, dry")).isEmpty();
        assertThat(cup("Rice flour, white, unenriched")).as("flour stays flour").isEqualByComparingTo("105");
        assertThat(cup("Chickpea flour (besan)")).as("flour stays flour").isEqualByComparingTo("105");
    }
}
