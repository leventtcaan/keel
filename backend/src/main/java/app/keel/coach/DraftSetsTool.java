package app.keel.coach;

import app.keel.shared.AccountId;
import app.keel.training.ExerciseCatalog;
import app.keel.training.TrainingReads;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.function.Supplier;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * draft_sets (ADR-277 #3, #4, #6; K-1481): sets the person said, as a draft they save with one tap to today's workout (POST
 * /v1/workouts/{id}/sets; the phone opens or continues it). The model gives the move in the person's words, in English, and each line's
 * load, reps and how many sets. The server finds the move in the catalog (MoveNames: today's planned moves first) and takes every number
 * only when the person wrote it in this turn — with its kind's word when they wrote one ("100 kg", "5 tekrar", "3 set") — a load of 0 for
 * a move the body carries without one being written, one set without a count; the unit only from the person's own words. A sure move is
 * the sets draft; words that hold several moves the person picks from (SETS_PICK, the numbers checked all the same); a move done one side
 * at a time is logged per side on the workout screen, so it is no draft. Nothing is written.
 */
@Component
class DraftSetsTool implements CoachTool {

    /** What the catalog says of a move: whether the body carries its load (a load of 0 needs no number) or carries it all, one side at a time. */
    record Move(boolean bodyLoaded, boolean bodyOnly, boolean unilateral) {
    }

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String NONE = JSON.writeValueAsString(Map.of("draft", "none"));
    private static final Set<String> FIELDS = Set.of("exercise", "lines");
    private static final Set<String> LINE = Set.of("load", "reps", "sets");
    private static final String WORKING = "WORKING";
    // What a set may be (contract NewSet: reps 0-100, loadKg 0-1000 with 2 decimals; CoachSetsDraft: 20 sets at most); beyond, no draft.
    private static final int MAX_REPS = 100;
    private static final BigDecimal MAX_LOAD = new BigDecimal("1000");
    private static final int LOAD_DECIMALS = 2;
    private static final int MAX_SETS = 20;

    private final DraftWords words;
    private final Supplier<List<String>> catalog;
    private final Function<String, Optional<Move>> moves;
    private final Function<AccountId, List<String>> today;

    @Autowired
    DraftSetsTool(ExerciseCatalog catalog, TrainingReads training) {
        this(DraftWords.fromClasspath(), () -> catalog.everyPhoneKnows().stream().map(ExerciseCatalog.Exercise::id).toList(),
                id -> catalog.find(id).map(move -> new Move(move.load() != ExerciseCatalog.Load.EXTERNAL, move.load() == ExerciseCatalog.Load.BODYWEIGHT,
                        move.unilateral())),
                account -> training.today(account).map(planned -> planned.stream().map(TrainingReads.PlannedMove::exerciseId).toList()).orElse(List.of()));
    }

    DraftSetsTool(DraftWords words, Supplier<List<String>> catalog, Function<String, Optional<Move>> moves, Function<AccountId, List<String>> today) {
        this.words = words;
        this.catalog = catalog;
        this.moves = moves;
        this.today = today;
    }

    @Override
    public String name() {
        return "draft_sets";
    }

    /** Without the person's words no number is theirs: no draft. */
    @Override
    public String run(AccountId account, String arguments) {
        return NONE;
    }

    /** A line as the model gave it. */
    private record Line(BigDecimal load, int reps, int sets) {
    }

    @Override
    public Ran run(AccountId account, String arguments, String said) {
        Optional<JsonNode> read = CoachTool.exactly(arguments, FIELDS).filter(json -> json.get("exercise").isString() && json.get("lines").isArray()
                && !json.get("lines").isEmpty());
        // A count of 0 is no count (K-1481 live: "squat 100 kg 5 tekrar" came with sets 0): one set, as one unwritten is — never when the
        // person wrote a count with a sets word.
        boolean noCountWritten = words.before(said, DraftWords.Kind.SETS).isEmpty();
        Optional<List<Line>> lines = read.flatMap(json -> lines(json.get("lines"))).map(given -> given.stream()
                .map(line -> line.sets() == 0 && noCountWritten ? new Line(line.load(), line.reps(), 1) : line).toList())
                .filter(given -> given.stream().allMatch(line -> line.sets() >= 1));
        // Each line's count is checked already (1 to MAX_SETS, at most MAX_SETS lines): the sum cannot pass a long, and is checked before any set is made.
        if (lines.isEmpty() || lines.get().stream().mapToLong(Line::sets).sum() > MAX_SETS) {
            return new Ran(NONE, Optional.empty());
        }
        MoveNames.Found found = MoveNames.find(read.get().get("exercise").asString(), catalog.get(), today.apply(account));
        List<Move> named = (found.sure().isPresent() ? List.of(found.sure().get()) : found.candidates()).stream().flatMap(id -> moves.apply(id).stream()).toList();
        if (named.isEmpty() || !lines.get().stream().allMatch(line -> written(line, said, named))) {
            return new Ran(NONE, Optional.empty());
        }
        Optional<String> unit = words.unit(said);
        List<CoachDraft.SetLine> sets = new ArrayList<>();
        lines.get().forEach(line -> {
            for (int set = 0; set < line.sets(); set++) {
                sets.add(new CoachDraft.SetLine(line.load(), line.load().signum() == 0 ? null : unit.orElse(null), line.reps()));
            }
        });
        Map<String, Object> told = new LinkedHashMap<>();
        if (found.sure().isPresent()) {
            if (named.getFirst().unilateral()) {
                return new Ran(NONE, Optional.empty());
            }
            told.put("draft", "ready");
            told.put("exercise", found.sure().get());
            told.put("sets", sets.size());
            return new Ran(JSON.writeValueAsString(told), Optional.of(new CoachDraft.Sets(found.sure().get(), WORKING, sets)));
        }
        List<String> choices = found.candidates().stream().limit(words.moveChoices()).toList();
        told.put("draft", "choose");
        told.put("moves", choices);
        return new Ran(JSON.writeValueAsString(told), Optional.of(new CoachDraft.SetsPick(read.get().get("exercise").asString().strip(), choices, WORKING, sets)));
    }

    /**
     * The lines when there are at most as many as sets allowed and each is exactly a load (0 to the most a set may carry, its decimals), reps
     * (1 to the most) and sets (0, no count, to the most); none otherwise.
     */
    private static Optional<List<Line>> lines(JsonNode lines) {
        if (lines.size() > MAX_SETS) {
            return Optional.empty();
        }
        List<Line> read = new ArrayList<>();
        for (JsonNode line : lines) {
            if (!line.isObject() || !Set.copyOf(line.propertyNames()).equals(LINE)) {
                return Optional.empty();
            }
            Optional<BigDecimal> load = CoachTool.decimal(line.get("load"))
                    .filter(value -> value.signum() >= 0 && value.compareTo(MAX_LOAD) <= 0 && value.stripTrailingZeros().scale() <= LOAD_DECIMALS);
            Optional<Integer> reps = CoachTool.whole(line.get("reps"), 1, MAX_REPS);
            Optional<Integer> sets = CoachTool.whole(line.get("sets"), 0, MAX_SETS);
            if (load.isEmpty() || reps.isEmpty() || sets.isEmpty()) {
                return Optional.empty();
            }
            read.add(new Line(load.get(), reps.get(), sets.get()));
        }
        return Optional.of(read);
    }

    /**
     * Whether every number of the line is the person's: the reps written (one of those before a reps word, when they wrote any), the sets
     * one or written (one of those before a sets word, when they wrote any), the load written (one of those before kg or lb, when they wrote
     * any) — or 0 for moves the body carries; a move the body carries alone has no other load.
     */
    private boolean written(Line line, String said, List<Move> named) {
        boolean reps = words.isWritten(BigDecimal.valueOf(line.reps()), said) && within(BigDecimal.valueOf(line.reps()), words.before(said, DraftWords.Kind.REPS));
        List<BigDecimal> setCounts = words.before(said, DraftWords.Kind.SETS);
        boolean sets = setCounts.isEmpty() ? line.sets() == 1 || words.isWritten(BigDecimal.valueOf(line.sets()), said)
                : within(BigDecimal.valueOf(line.sets()), setCounts);
        List<BigDecimal> withUnit = new ArrayList<>(words.before(said, DraftWords.Kind.KG));
        withUnit.addAll(words.before(said, DraftWords.Kind.LB));
        boolean load = line.load().signum() == 0 ? named.stream().allMatch(Move::bodyLoaded) || words.isWritten(BigDecimal.ZERO, said)
                : named.stream().noneMatch(Move::bodyOnly) && words.isWritten(line.load(), said) && within(line.load(), withUnit);
        return reps && sets && load;
    }

    /** Within the numbers the person wrote with a kind's word, or any when they wrote none. */
    private static boolean within(BigDecimal number, List<BigDecimal> written) {
        return written.isEmpty() || written.stream().anyMatch(value -> value.compareTo(number) == 0);
    }
}
