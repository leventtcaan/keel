package app.keel.coach;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.nutrition.FoodFinder;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The coach's meal draft takes the cooked staple for the everyday word (K-1495, ADR-100 Ek 11): "pirinç" is cooked rice, as the names file now
 * says; "çiğ pirinç" is the raw one. Each food is built as the finder gives it: its stored USDA name and the repository's names file's names.
 */
class CookedStapleDraftTests {

    private static final JsonNode NAMES = read();

    private static JsonNode read() {
        try {
            return JsonMapper.builder().build().readTree(Files.readString(Path.of("../data/food/names.json")));
        } catch (IOException unreadable) {
            throw new IllegalStateException(unreadable);
        }
    }

    private static FoodFinder.FoodMatch food(String id, String stored) {
        List<String> names = new ArrayList<>();
        for (JsonNode food : NAMES.path("foods")) {
            if (food.path("food").asString().equals(id)) {
                food.path("names").forEach(name -> {
                    names.add(name.path("name").asString());
                    name.path("aliases").forEach(alias -> names.add(alias.asString()));
                });
            }
        }
        return new FoodFinder.FoodMatch(id, stored, null, names);
    }

    private static final FoodFinder.FoodMatch RAW_RICE = food("fdc:168877", "Rice, white, long-grain, regular, raw, enriched");
    private static final FoodFinder.FoodMatch COOKED_RICE = food("fdc:168878", "Rice, white, long-grain, regular, enriched, cooked");
    private static final FoodFinder.FoodMatch RICE_PRODUCT = new FoodFinder.FoodMatch("off:1", "Pirinç", "Ovadan");
    private static final FoodFinder.FoodMatch RAW_PASTA = food("fdc:169736", "Pasta, dry, enriched");
    private static final FoodFinder.FoodMatch COOKED_PASTA = food("fdc:169737", "Pasta, cooked, enriched, without added salt");
    private static final FoodFinder.FoodMatch RAW_LENTILS = food("fdc:172420", "Lentils, raw");
    private static final FoodFinder.FoodMatch COOKED_LENTILS = food("fdc:172421", "Lentils, mature seeds, cooked, boiled, without salt");
    private static final FoodFinder.FoodMatch LENTIL_SOUP = food("tr:mercimek-corbasi", "Mercimek çorbası");

    @Test
    void theEverydayWordIsTheCookedFood() {
        assertThat(MealDraft.unambiguous(List.of("pirinç"), List.of(RAW_RICE, COOKED_RICE))).contains(COOKED_RICE);
        assertThat(MealDraft.unambiguous(List.of("rice"), List.of(RAW_RICE, COOKED_RICE))).contains(COOKED_RICE);
        assertThat(MealDraft.unambiguous(List.of("makarna"), List.of(RAW_PASTA, COOKED_PASTA))).contains(COOKED_PASTA);
        assertThat(MealDraft.unambiguous(List.of("pasta"), List.of(RAW_PASTA, COOKED_PASTA))).contains(COOKED_PASTA);
        assertThat(MealDraft.unambiguous(List.of("mercimek"), List.of(RAW_LENTILS, LENTIL_SOUP, COOKED_LENTILS))).contains(COOKED_LENTILS);
        assertThat(MealDraft.unambiguous(List.of("lentils"), List.of(RAW_LENTILS, COOKED_LENTILS))).contains(COOKED_LENTILS);
    }

    @Test
    void aProductNamedTheSameWordIsStillThePersonsPick() {
        // ADR-277 Ek 5 unchanged: two foods named the words are not guessed; the search puts the cooked generic first among the candidates.
        assertThat(MealDraft.unambiguous(List.of("pirinç"), List.of(RAW_RICE, RICE_PRODUCT, COOKED_RICE))).isEmpty();
    }

    @Test
    void theRawFoodIsTheOneAskedForRaw() {
        assertThat(MealDraft.unambiguous(List.of("çiğ", "pirinç"), List.of(RAW_RICE, RICE_PRODUCT, COOKED_RICE))).contains(RAW_RICE);
        assertThat(MealDraft.unambiguous(List.of("kuru", "makarna"), List.of(RAW_PASTA, COOKED_PASTA))).contains(RAW_PASTA);
        assertThat(MealDraft.unambiguous(List.of("raw", "lentils"), List.of(RAW_LENTILS, COOKED_LENTILS))).contains(RAW_LENTILS);
    }
}
