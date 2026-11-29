package app.keel.nutrition;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/**
 * Loads the food names (K-1287) at startup, after the FoodData Central releases and the Turkish dishes they name (FdcImportRunner
 * imports them first, TurkishDishRunner the dishes): on whenever that import is. What came in and which ids the database lacks
 * is in nutrition.food_import (dataset NAMES), not in the log.
 */
@Component
@ConditionalOnProperty("keel.fdc.import-dir")
@Order(3)
class FoodNameRunner implements ApplicationRunner {

    private final FoodNameImporter importer;

    FoodNameRunner(FoodNameImporter importer) {
        this.importer = importer;
    }

    @Override
    public void run(ApplicationArguments args) {
        try (InputStream in = FoodNameRunner.class.getResourceAsStream("/data/food/names.json")) {
            String json = new String(in.readAllBytes(), StandardCharsets.UTF_8);
            importer.load(FoodNames.read(json), FoodNames.version(json));
        } catch (IOException unreadable) {
            throw new UncheckedIOException(unreadable);
        }
    }
}
