package app.keel.training;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * The exercise catalog (K-210, K2): data/exercises/<id>.yaml, one move per file — compound or isolation (G6 K-35:
 * compound moves are kept, isolation moves may change), the muscles it trains, the moves that can take its place, how it
 * is loaded (a bar, bodyweight, bodyweight plus added load) and whether one side at a time. Checked as it loads: a
 * broken catalog stops the application instead of serving a move that points nowhere.
 */
public final class ExerciseCatalog {

    public enum Kind { COMPOUND, ISOLATION }

    public enum Load { EXTERNAL, BODYWEIGHT, BODYWEIGHT_PLUS_EXTERNAL }

    public enum Region { UPPER, LOWER }

    /**
     * What the load is made of (ADR-032), and so what {@code loadKg} means: a bar with pairs of plates (the total), one
     * dumbbell (its own weight), a machine's or a cable's stack (the reading), plates on a sled (the plates, not the sled),
     * or the body (the added load — one plate or one dumbbell).
     */
    public enum Equipment { BARBELL, DUMBBELL, MACHINE, CABLE, PLATE_LOADED, BODYWEIGHT }

    /** The two demonstration clips, paths inside the app's assets (ADR-017). */
    public record Clips(String firstRep, String lastRep) {
    }

    /**
     * A move. {@code setup}: what the user sets on the machine, kept on the phone (ADR-017 setup card). {@code clips}:
     * its two demonstrations; {@code reviewed}: they passed docs/hareket-cekim-kontrol-listesi.md — until then the app
     * is not given them. {@code image}: the drawn form image (ADR-091 #4), null when the move has none; {@code imageReviewed}:
     * it passed the checklist, a review of its own apart from the clips' — until then the app is not given it. {@code loop}: the
     * short loop drawn from that image (ADR-091 Ek 6), null when there is none; {@code loopReviewed}: its own review passed.
     */
    public record Exercise(String id, Kind kind, List<String> muscles, List<String> alternatives, Load load, Equipment equipment,
            boolean unilateral, List<String> setup, Clips clips, boolean reviewed, String image, boolean imageReviewed, String loop,
            boolean loopReviewed) {

        /** The name's key in data/copy/en.json. */
        public String nameKey() {
            return "exercises." + id + ".name";
        }
    }

    private final Map<String, Exercise> byId;
    private final Set<String> unoffered;
    /** Moves never offered as a swap (`swap: false`): a load the gym's equipment cannot round yet (kettlebells, K-1447). */
    private final Set<String> noSwap;
    /** Moves only a phone that says it has their names is given (`needs_names: true`, K-1593); an earlier one would show their raw ids. */
    private final Set<String> needsNames;
    private final Map<String, Region> regions;
    private final Set<String> arms;
    private final List<Set<String>> swapGroups;
    /** Each kit's moves by their main muscle, in the program's order (data/program-kits.yaml); a full gym has every move and no entry. */
    private final Map<ProgramEquipment, Map<String, List<Exercise>>> kits;

    private ExerciseCatalog(Map<String, Exercise> byId, Set<String> unoffered, Set<String> noSwap, Set<String> needsNames, Map<String, Region> regions,
            Set<String> arms, List<Set<String>> swapGroups, Map<ProgramEquipment, Map<String, List<Exercise>>> kits) {
        this.byId = byId;
        this.unoffered = unoffered;
        this.noSwap = noSwap;
        this.needsNames = needsNames;
        this.regions = regions;
        this.arms = arms;
        this.swapGroups = swapGroups;
        this.kits = kits;
    }

    /** The catalog from its files (file name → parsed YAML); IllegalArgumentException naming the first problem. */
    // Every field a move file may have; anything else is a typo that would silently drop data (K-210 review).
    private static final Set<String> FIELDS = Set.of("id", "kind", "muscles", "alternatives", "load", "equipment", "unilateral", "setup", "clips", "review", "image", "image_review", "loop", "loop_review", "offered", "swap", "needs_names");

    /** Whether data/muscles.yaml names it: what a user's own move may name (ADR-180 #5). */
    public boolean isMuscle(String muscle) {
        return regions.containsKey(muscle);
    }

    /** The region a muscle belongs to (data/muscles.yaml); the load step depends on it (K-217). */
    public Region region(String muscle) {
        Region region = regions.get(muscle);
        if (region == null) {
            throw new IllegalArgumentException("Not a muscle in data/muscles.yaml: " + muscle);
        }
        return region;
    }

    /**
     * The catalog from its files (file name → parsed YAML) and the muscle vocabulary (data/muscles.yaml);
     * IllegalArgumentException naming the first problem.
     */
    @SuppressWarnings("unchecked")
    static ExerciseCatalog of(Map<String, Object> filesByName, Map<String, Object> vocabulary) {
        Map<String, Region> regions = new java.util.HashMap<>();
        Set<Object> setupFields = Set.copyOf((List<Object>) vocabulary.getOrDefault("setup_fields", List.of()));
        ((Map<String, Object>) vocabulary.get("muscles")).forEach((muscle, region) -> regions.put(muscle, value(Region.class, region, "muscles.yaml")));
        Set<String> arms = Set.copyOf((List<String>) vocabulary.getOrDefault("arm_muscles", List.of()));
        for (String arm : arms) {
            require(regions.containsKey(arm), "muscles.yaml: arm " + arm + " is not a muscle");
        }
        List<Set<String>> swapGroups = new ArrayList<>();
        for (Object group : (List<Object>) vocabulary.getOrDefault("swap_groups", List.of())) {
            Set<String> muscles = Set.copyOf((List<String>) group);
            require(muscles.size() > 1, "muscles.yaml: a swap group names two muscles or more");
            for (String muscle : muscles) {
                require(regions.containsKey(muscle), "muscles.yaml: swap group muscle " + muscle + " is not a muscle");
            }
            swapGroups.add(muscles);
        }
        List<Exercise> moves = new ArrayList<>();
        Set<String> unoffered = new java.util.HashSet<>();
        Set<String> noSwap = new java.util.HashSet<>();
        Set<String> needsNames = new java.util.HashSet<>();
        filesByName.forEach((file, document) -> {
            Map<String, Object> move = (Map<String, Object>) document;
            Set<String> unknown = new java.util.TreeSet<>(move.keySet());
            unknown.removeAll(FIELDS);
            require(unknown.isEmpty(), file + ": unknown fields " + unknown);
            String id = (String) move.get("id");
            require(id != null && file.equals(id + ".yaml"), file + ": the file is named for its id");
            List<Object> muscles = (List<Object>) move.getOrDefault("muscles", List.of());
            require(muscles != null && !muscles.isEmpty(), file + ": at least one muscle");
            for (Object muscle : muscles) {
                require(regions.containsKey(muscle), file + ": " + muscle + " is not a muscle in data/muscles.yaml");
            }
            List<String> alternatives = move.get("alternatives") == null ? List.of() : (List<String>) move.get("alternatives");
            // Required, possibly empty: a missing list and a misspelt key would otherwise both read as "no setup".
            require(move.get("setup") instanceof List, file + ": setup is a list (empty when there is nothing to set)");
            List<String> setup = (List<String>) move.get("setup");
            require(Set.copyOf(setup).size() == setup.size(), file + ": a setup field is named once");
            for (String field : setup) {
                require(setupFields.contains(field), file + ": " + field + " is not a setup field in data/exercise-setup.yaml");
            }
            Clips clips = clips(file, id, move.get("clips"));
            boolean reviewed = reviewed(file, move.get("review"));
            String image = image(file, id, move.get("image"));
            require((image == null) == !move.containsKey("image_review"), file + ": a form image and its image_review come together");
            boolean imageReviewed = image != null && reviewed(file, move.get("image_review"));
            String loop = loop(file, id, move.get("loop"));
            require((loop == null) == !move.containsKey("loop_review"), file + ": a loop clip and its loop_review come together");
            require(loop == null || image != null, file + ": a loop clip is drawn from the move's form image, so it needs one");
            boolean loopReviewed = loop != null && reviewed(file, move.get("loop_review"));
            require(!alternatives.contains(id), file + ": a move is not its own alternative");
            require(move.get("unilateral") instanceof Boolean, file + ": unilateral is true or false");
            require(!move.containsKey("offered") || move.get("offered") instanceof Boolean, file + ": offered is true or false");
            require(!move.containsKey("swap") || move.get("swap") instanceof Boolean, file + ": swap is true or false");
            require(!move.containsKey("needs_names") || move.get("needs_names") instanceof Boolean, file + ": needs_names is true or false");
            if (Boolean.TRUE.equals(move.get("needs_names"))) {
                // The full gym's program and the review's top-up go to every phone (offered()).
                require(Boolean.FALSE.equals(move.get("offered")), file + ": a move that needs_names is offered: false");
                needsNames.add(id);
            }
            if (Boolean.FALSE.equals(move.get("swap"))) {
                noSwap.add(id);
            }
            if (Boolean.FALSE.equals(move.get("offered"))) {
                unoffered.add(id);
            }
            Load load = value(Load.class, move.get("load"), file);
            Equipment equipment = value(Equipment.class, move.get("equipment"), file);
            // The body carries a bodyweight move's load; any other move's load is all on the equipment.
            require((equipment == Equipment.BODYWEIGHT) == (load != Load.EXTERNAL), file + ": equipment bodyweight goes with a bodyweight load");
            moves.add(new Exercise(id, value(Kind.class, move.get("kind"), file), muscles.stream().map(String.class::cast).toList(),
                    List.copyOf(alternatives),
                    load, equipment, (Boolean) move.get("unilateral"), List.copyOf(setup), clips, reviewed, image, imageReviewed, loop, loopReviewed));
        });
        Map<String, Exercise> byId = moves.stream().sorted(Comparator.comparing(Exercise::id))
                .collect(Collectors.toMap(Exercise::id, Function.identity(), (a, b) -> a, java.util.LinkedHashMap::new));
        for (Exercise move : moves) {
            for (String alternative : move.alternatives()) {
                require(byId.containsKey(alternative), move.id() + ": alternative " + alternative + " is not in the catalog");
            }
        }
        return new ExerciseCatalog(byId, Set.copyOf(unoffered), Set.copyOf(noSwap), Set.copyOf(needsNames), Map.copyOf(regions), arms, List.copyOf(swapGroups),
                kits((Map<String, Object>) vocabulary.getOrDefault("program_kits", Map.of()), byId));
    }

    /** Each kit's lists checked against the catalog: a move it has, once, under its main muscle, on equipment the kit can be. */
    @SuppressWarnings("unchecked")
    private static Map<ProgramEquipment, Map<String, List<Exercise>>> kits(Map<String, Object> raw, Map<String, Exercise> byId) {
        Map<ProgramEquipment, Map<String, List<Exercise>>> kits = new java.util.EnumMap<>(ProgramEquipment.class);
        raw.forEach((name, muscles) -> {
            String where = "program-kits.yaml " + name;
            ProgramEquipment kit = value(ProgramEquipment.class, name, where);
            require(kit != ProgramEquipment.FULL_GYM, where + ": a full gym has every move");
            Map<String, List<Exercise>> byMuscle = new java.util.LinkedHashMap<>();
            ((Map<String, List<String>>) muscles).forEach((muscle, ids) -> byMuscle.put(muscle, ids.stream().map(id -> {
                Exercise move = byId.get(id);
                require(move != null, where + ": " + id + " is not in the catalog");
                require(move.muscles().getFirst().equals(muscle), where + ": " + id + " does not train " + muscle + " first");
                require(move.equipment() == Equipment.DUMBBELL || move.equipment() == Equipment.BODYWEIGHT, where + ": " + id + " needs a gym");
                return move;
            }).toList()));
            List<String> listed = byMuscle.values().stream().flatMap(List::stream).map(Exercise::id).toList();
            require(Set.copyOf(listed).size() == listed.size(), where + ": a move is listed once");
            kits.put(kit, byMuscle);
        });
        return kits;
    }

    /** Whether somebody with {@code equipment} can do the move; null (never said) is a full gym, as every program before K-1583. */
    boolean canDo(ProgramEquipment equipment, Exercise move) {
        return equipment == null || equipment == ProgramEquipment.FULL_GYM || kitMoves(equipment, move.muscles().getFirst()).contains(move);
    }

    /** The kit's moves for the muscle, in the order a program takes them; none for a muscle it has nothing for. */
    List<Exercise> kitMoves(ProgramEquipment kit, String muscle) {
        return kits.getOrDefault(kit, Map.of()).getOrDefault(muscle, List.of());
    }

    /** The muscle, then the ones whose moves stand in for its ({@link #standsIn}). */
    List<String> standIns(String muscle) {
        return java.util.stream.Stream.concat(java.util.stream.Stream.of(muscle),
                regions.keySet().stream().filter(other -> !other.equals(muscle) && standsIn(muscle, other)).sorted()).toList();
    }

    /** The muscles with their own weekly minimum, arm_weekly_sets_min (data/muscles.yaml arm_muscles; G1 K-61). */
    public Set<String> armMuscles() {
        return arms;
    }

    /**
     * Whether training {@code other} stands in for training {@code muscle} when a move is taken (data/muscles.yaml
     * swap_groups, G1 K-77): the same muscle, or two muscles of one group — a vertical pull works the lats, a row the upper
     * back and the lats, and a taken lat pulldown is well replaced by a row.
     */
    public boolean standsIn(String muscle, String other) {
        return muscle.equals(other) || swapGroups.stream().anyMatch(group -> group.contains(muscle) && group.contains(other));
    }

    public List<Exercise> all() {
        return List.copyOf(byId.values());
    }

    /** {@link #all()} without the moves an earlier phone has no name for (K-1593). */
    public List<Exercise> everyPhoneKnows() {
        return byId.values().stream().filter(move -> !needsName(move)).toList();
    }

    /** Whether only a phone that says it has the move's name may be given it. */
    boolean needsName(Exercise move) {
        return needsNames.contains(move.id());
    }

    /**
     * The moves the program review tops a program up with (ADR-180 #1): the founding 40 the engine was measured with. A move
     * with {@code offered: false} (the 1.0.2 additions) is in {@link #all()}, found, matched, logged, counted, progressed and,
     * since ADR-180 Ek 1, offered as a swap ({@link #swappable()}); a program is never built or topped up with it.
     */
    public List<Exercise> offered() {
        return byId.values().stream().filter(move -> !unoffered.contains(move.id())).toList();
    }

    /**
     * The moves a swap may offer (ADR-180 Ek 1; the founder's decision of 2 Dec 2026): every move of the catalog, the 1.0.2
     * additions with them, their muscles sourced (free-exercise-db, Unlicense) and checked. Swaps only: the program's own moves
     * and the review's top-up stay {@link #offered()}.
     */
    public List<Exercise> swappable() {
        return byId.values().stream().filter(move -> !noSwap.contains(move.id())).toList();
    }

    /**
     * The moves the program review may top a program up with, the first of a muscle taken: the founding ones by id
     * ({@link #offered()}); for a kit its own, the 1.0.2 additions with them, in the kit's order (ADR-289 #3).
     */
    List<Exercise> topUps(ProgramEquipment equipment) {
        return equipment == null || equipment == ProgramEquipment.FULL_GYM ? offered()
                : kits.getOrDefault(equipment, Map.of()).values().stream().flatMap(List::stream).toList();
    }

    /** Whether the move is one of {@link #offered()}: the founding moves the engine was measured with. */
    public boolean isOffered(Exercise move) {
        return !unoffered.contains(move.id());
    }

    public Optional<Exercise> find(String id) {
        return Optional.ofNullable(id).map(byId::get);
    }

    // The app's asset paths (ADR-017): a move's own folder, one file per clip.
    private static final String FIRST_REP = "clips/%s/first-rep.mp4";
    private static final String LAST_REP = "clips/%s/last-rep.mp4";
    private static final Set<String> REVIEW_FIELDS = Set.of("date", "by", "checklist", "notes");

    @SuppressWarnings("unchecked")
    private static Clips clips(String file, String id, Object raw) {
        require(raw instanceof Map, file + ": clips (first_rep, last_rep) are missing");
        Map<String, Object> clips = (Map<String, Object>) raw;
        require(clips.keySet().equals(Set.of("first_rep", "last_rep")), file + ": clips are first_rep and last_rep");
        require(String.format(FIRST_REP, id).equals(clips.get("first_rep")), file + ": first_rep is " + String.format(FIRST_REP, id));
        require(String.format(LAST_REP, id).equals(clips.get("last_rep")), file + ": last_rep is " + String.format(LAST_REP, id));
        return new Clips((String) clips.get("first_rep"), (String) clips.get("last_rep"));
    }

    /** The drawn form image (ADR-091 #4): optional; its path is the move's own, WebP or PNG, inside the app's assets. */
    private static String image(String file, String id, Object raw) {
        if (raw == null) {
            return null;
        }
        require(("exercises/" + id + "/form.webp").equals(raw) || ("exercises/" + id + "/form.png").equals(raw),
                file + ": image is exercises/" + id + "/form.webp (or .png)");
        return (String) raw;
    }

    private static String loop(String file, String id, Object raw) {
        if (raw == null) {
            return null;
        }
        require(("exercises/" + id + "/loop.mp4").equals(raw), file + ": loop is exercises/" + id + "/loop.mp4");
        return (String) raw;
    }

    /** "pending" until filmed and checked; then the checklist's record, which must say pass. */
    @SuppressWarnings("unchecked")
    private static boolean reviewed(String file, Object raw) {
        if ("pending".equals(raw)) {
            return false;
        }
        require(raw instanceof Map, file + ": review is pending or {date, by, checklist: pass, notes}");
        Map<String, Object> review = (Map<String, Object>) raw;
        require(REVIEW_FIELDS.containsAll(review.keySet()), file + ": review fields are " + REVIEW_FIELDS);
        require("pass".equals(review.get("checklist")), file + ": a review records a passed checklist");
        require(review.get("by") instanceof String by && !by.isBlank(), file + ": a review says who checked");
        // Quoted text, parsed strictly: SnakeYAML reads an unquoted date leniently (2026-02-30 becomes 2 March).
        require(review.get("date") instanceof String text && isDate(text), file + ": a review has its date, quoted (\"YYYY-MM-DD\")");
        return true;
    }

    private static boolean isDate(String text) {
        try {
            java.time.LocalDate.parse(text);
            return true;
        } catch (java.time.format.DateTimeParseException notADate) {
            return false;
        }
    }

    private static <E extends Enum<E>> E value(Class<E> type, Object raw, String file) {
        require(raw instanceof String, file + ": " + type.getSimpleName().toLowerCase(Locale.ROOT) + " is missing");
        try {
            return Enum.valueOf(type, ((String) raw).toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException unknown) {
            throw new IllegalArgumentException(file + ": unknown " + type.getSimpleName().toLowerCase(Locale.ROOT) + " " + raw, unknown);
        }
    }

    private static void require(boolean ok, String problem) {
        if (!ok) {
            throw new IllegalArgumentException("Exercise catalog: " + problem);
        }
    }
}
