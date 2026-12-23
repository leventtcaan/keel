package app.keel.architecture;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.KeelApplication;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;

class ModularityTests {

    // The module map agreed in plan/kararlar/ADR-015-modul-haritasi.md. Changing it is a reviewed change (K5).
    private static final List<String> EXPECTED_MODULES = List.of(
            "coach", "consent", "decision", "engine", "identity", "measurement",
            "nutrition", "privacy", "profile", "shared", "subscription", "telemetry", "training", "wall");

    private final ApplicationModules modules = ApplicationModules.of(KeelApplication.class);

    @Test
    void verifiesModuleBoundaries() {
        // No cycles, no access to another module's internals, only the dependencies each package-info allows.
        modules.verify();
    }

    @Test
    void moduleListMatchesAgreedMap() {
        List<String> actual = modules.stream()
                .map(module -> module.getIdentifier().toString())
                .toList();

        assertThat(actual).containsExactlyInAnyOrderElementsOf(EXPECTED_MODULES);
    }

    @Test
    void theModuleMapOfAdr015IsWhatEachModuleAllows() throws Exception {
        // ADR-015 (K-1479, ADR-277 #10): the map's dependency column is each package-info's allowedDependencies, so a widened boundary is
        // a widened map. The shared module is everyone's and is named in neither.
        String map = java.nio.file.Files.readString(java.nio.file.Path.of("../plan/kararlar/ADR-015-modul-haritasi.md"));
        for (String module : EXPECTED_MODULES.stream().filter(name -> !name.equals("shared")).toList()) {
            java.util.regex.Matcher row = java.util.regex.Pattern.compile("^\\| `" + module + "` \\|[^|]*\\|([^|]*)\\|", java.util.regex.Pattern.MULTILINE)
                    .matcher(map);
            assertThat(row.find()).as(module + " has a row").isTrue();
            List<String> documented = EXPECTED_MODULES.stream().filter(other -> !other.equals("shared"))
                    .filter(other -> java.util.regex.Pattern.compile("\\b" + other + "\\b").matcher(row.group(1)).find()).toList();
            String[] allowed = Class.forName("app.keel." + module + ".package-info").getAnnotation(org.springframework.modulith.ApplicationModule.class)
                    .allowedDependencies();
            assertThat(documented).as(module).containsExactlyInAnyOrder(allowed);
        }
    }
}
