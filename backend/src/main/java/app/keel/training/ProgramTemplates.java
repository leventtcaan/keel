package app.keel.training;

import app.keel.engine.Parameters;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * The program templates (K-211): data/programs/<n>-days.yaml, one per number of training days, each day a list of
 * catalog moves with their sets; data/programs/<kit>-<n>-days.yaml for a kit with a program of its own (K-1593). Data, not code (K2): the split and the moves are coaching content the product owner
 * approves. Checked as they load, like the catalog: a broken template stops the application.
 */
final class ProgramTemplates {

    record Slot(String exerciseId, int sets) {
    }

    /** A template day; {@code key} names it in data/copy/en.json › programDays. */
    record Day(String key, List<Slot> exercises) {

        String nameKey() {
            return "programDays." + key + ".name";
        }
    }

    private static final Pattern FILE = Pattern.compile("(?:([a-z_]+)-)?([1-9])-days\\.yaml");
    private static final Set<String> DAY_FIELDS = Set.of("day", "exercises");
    private static final Set<String> SLOT_FIELDS = Set.of("exercise", "sets");

    private final Map<Integer, List<Day>> byDayCount;
    private final Map<ProgramEquipment, ProgramTemplates> kits;
    /** The kits with a program of their own, as their files say; {@link #withKits} checks them. */
    private final Map<ProgramEquipment, Map<Integer, List<Day>>> own;

    private ProgramTemplates(Map<Integer, List<Day>> byDayCount, Map<ProgramEquipment, Map<Integer, List<Day>>> own,
            Map<ProgramEquipment, ProgramTemplates> kits) {
        this.byDayCount = byDayCount;
        this.own = own;
        this.kits = kits;
    }

    /** The templates from their files (file name → parsed YAML); IllegalArgumentException naming the first problem. */
    static ProgramTemplates of(Map<String, Object> filesByName, ExerciseCatalog catalog) {
        Map<Integer, List<Day>> byDayCount = new HashMap<>();
        Map<ProgramEquipment, Map<Integer, List<Day>>> own = new EnumMap<>(ProgramEquipment.class);
        filesByName.forEach((file, document) -> {
            try {
                List<Day> days = parse(file, document, catalog);
                kit(file).ifPresentOrElse(kit -> own.computeIfAbsent(kit, k -> new HashMap<>()).put(days.size(), days),
                        () -> byDayCount.put(days.size(), days));
            } catch (ClassCastException | NullPointerException wrongShape) {
                // A list where a map was expected, a number where text was: named as the template's problem.
                throw new IllegalArgumentException("Program templates: " + file + " is not shaped as a template", wrongShape);
            }
        });
        return new ProgramTemplates(Map.copyOf(byDayCount), own, Map.of());
    }

    /** The kit a file's name says it is for; none for a full gym's. */
    private static Optional<ProgramEquipment> kit(String file) {
        Matcher name = FILE.matcher(file);
        if (!name.matches() || name.group(1) == null) {
            return Optional.empty();
        }
        return Stream.of(ProgramEquipment.values()).filter(kit -> kit != ProgramEquipment.FULL_GYM && kit.name().equalsIgnoreCase(name.group(1)))
                .findFirst().or(() -> {
                    throw new IllegalArgumentException("Program templates: " + file + ": " + name.group(1) + " is not a kit");
                });
    }

    /**
     * These templates, and each kit's: its own where it has files (K-1593), else these with the moves it lacks replaced (K-1583,
     * KitTemplates). Made once, so a kit that cannot fill a day, or whose own program asks for a move it has not, stops the application.
     */
    ProgramTemplates withKits(ExerciseCatalog catalog, Parameters parameters) {
        Map<ProgramEquipment, ProgramTemplates> made = new EnumMap<>(ProgramEquipment.class);
        for (ProgramEquipment kit : ProgramEquipment.values()) {
            if (kit != ProgramEquipment.FULL_GYM) {
                Map<Integer, List<Day>> days = new HashMap<>();
                if (own.containsKey(kit)) {
                    days.putAll(own.get(kit));
                    require(days.keySet().equals(byDayCount.keySet()), kit + " has a program for the same numbers of days as a gym");
                    days.values().stream().flatMap(List::stream).flatMap(day -> day.exercises().stream()).forEach(slot -> require(
                            catalog.canDo(kit, catalog.find(slot.exerciseId()).orElseThrow()), slot.exerciseId() + " is not in the kit " + kit));
                } else {
                    byDayCount.forEach((count, template) -> days.put(count,
                            template.stream().map(day -> KitTemplates.day(day, kit, catalog, parameters)).toList()));
                }
                made.put(kit, new ProgramTemplates(Map.copyOf(days), Map.of(), Map.of()));
            }
        }
        return new ProgramTemplates(byDayCount, own, made);
    }

    /** The templates for what the person trains with; null (never said) is a full gym. */
    ProgramTemplates with(ProgramEquipment equipment) {
        return equipment == null || equipment == ProgramEquipment.FULL_GYM ? this
                : Optional.ofNullable(kits.get(equipment)).orElseThrow(() -> new IllegalStateException("No program templates for " + equipment));
    }

    @SuppressWarnings("unchecked")
    private static List<Day> parse(String file, Object document, ExerciseCatalog catalog) {
        Matcher name = FILE.matcher(file);
        require(name.matches(), file + ": a template is named <days>-days.yaml or <kit>-<days>-days.yaml");
        require(document instanceof Map<?, ?> map && map.keySet().equals(Set.of("days")), file + ": a template holds days");
        List<Day> days = new ArrayList<>();
        for (Object rawDay : (List<Object>) ((Map<String, Object>) document).get("days")) {
            Map<String, Object> day = (Map<String, Object>) rawDay;
            require(DAY_FIELDS.equals(day.keySet()), file + ": a day is " + new TreeSet<>(DAY_FIELDS));
            List<Slot> slots = new ArrayList<>();
            for (Object rawSlot : (List<Object>) day.get("exercises")) {
                Map<String, Object> slot = (Map<String, Object>) rawSlot;
                require(SLOT_FIELDS.equals(slot.keySet()), file + ": an exercise is " + new TreeSet<>(SLOT_FIELDS));
                require(slot.get("exercise") instanceof String && catalog.find((String) slot.get("exercise")).isPresent(), file + ": " + slot.get("exercise") + " is not in the catalog");
                require(slot.get("sets") instanceof Integer sets && sets >= 1, file + ": sets are a whole number, at least 1");
                slots.add(new Slot((String) slot.get("exercise"), (Integer) slot.get("sets")));
            }
            require(!slots.isEmpty(), file + ": a day has at least one exercise");
            require(day.get("day") instanceof String, file + ": a day has its key");
            days.add(new Day((String) day.get("day"), List.copyOf(slots)));
        }
        require(days.size() == Integer.parseInt(name.group(2)), file + ": holds " + days.size() + " days");
        require(days.stream().map(Day::key).distinct().count() == days.size(), file + ": each day is named once");
        return List.copyOf(days);
    }

    Optional<List<Day>> forDays(int count) {
        return Optional.ofNullable(byDayCount.get(count));
    }

    private static void require(boolean ok, String problem) {
        if (!ok) {
            throw new IllegalArgumentException("Program templates: " + problem);
        }
    }
}
