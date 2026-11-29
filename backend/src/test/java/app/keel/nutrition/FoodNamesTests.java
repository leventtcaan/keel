package app.keel.nutrition;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;

/** The names file (K-1287): read, checked, and the repository's own file keeps its rules. */
class FoodNamesTests {

    private static final String ONE = """
            {"version": "t", "foods": [
              {"food": "fdc:169640", "check": "Q10987", "names": {"en": {"name": "Honey"}, "tr": {"name": "Bal", "aliases": ["süzme bal", "çiçek balı"]}}}
            ]}""";

    @Test
    void aFoodHasItsNamesByLanguageAndOneSearchTextOfThemAll() {
        List<FoodNames.Entry> entries = FoodNames.read(ONE);

        assertThat(entries).hasSize(1);
        assertThat(entries.getFirst().names().get("tr").name()).isEqualTo("Bal");
        assertThat(entries.getFirst().names().get("tr").aliases()).containsExactly("süzme bal", "çiçek balı");
        assertThat(entries.getFirst().localized().split(" \\| ")).containsExactlyInAnyOrder("Honey", "Bal", "süzme bal", "çiçek balı");
        assertThat(FoodNames.version(ONE)).isEqualTo("t");
    }

    @Test
    void aFileThatBreaksARuleIsRefusedWhole() {
        assertThatThrownBy(() -> FoodNames.read("""
                {"foods": [{"food": "fdc:1", "check": "manual", "names": {"en": {"name": "A"}}}, {"food": "fdc:1", "check": "manual", "names": {"en": {"name": "B"}}}]}"""))
                .as("a food twice").isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> FoodNames.read("""
                {"foods": [{"food": "fdc:1", "names": {"en": {"name": "A"}}}]}""")).as("no check").isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> FoodNames.read("""
                {"foods": [{"food": "fdc:1", "check": "manual", "names": {"eng": {"name": "A"}}}]}""")).as("not two letters").isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> FoodNames.read("""
                {"foods": [{"food": "fdc:1", "check": "manual", "names": {"tr": {"name": " "}}}]}""")).as("empty name").isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void theRepositorysNamesFileReadsAndNamesEveryFoodInTurkish() throws IOException {
        String json = Files.readString(Path.of("../data/food/names.json"));
        List<FoodNames.Entry> entries = FoodNames.read(json);

        assertThat(FoodNames.version(json)).isNotBlank();
        assertThat(entries).isNotEmpty().allSatisfy(entry -> assertThat(entry.food()).matches("^(fdc:[0-9]+|tr:[a-z0-9-]+)$"));
        assertThat(entries).filteredOn(entry -> entry.food().startsWith("fdc:")).allSatisfy(entry -> assertThat(entry.names()).containsKey("tr"));
        assertThat(entries).filteredOn(entry -> entry.food().startsWith("tr:")).allSatisfy(entry -> assertThat(entry.names()).containsKey("en"));
    }
}
