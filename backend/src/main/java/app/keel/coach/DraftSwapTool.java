package app.keel.coach;

import app.keel.shared.AccountId;
import app.keel.training.TrainingReads;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * draft_swap (ADR-277 #3, #4, #8; K-1481): another move in place of one planned today, as a draft the person saves with one tap (POST
 * /v1/program/swap, scope TODAY only: the program itself never changes from here — FROM_NOW_ON is tier 2). The model gives both moves in the
 * person's words, in English; the server takes the planned one only when it is sure among today's own planned moves (MoveNames), and the
 * other only when it is sure among that move's swap options today (training's own list, as GET /v1/program shows it). Otherwise no draft,
 * and the model is told today's options for that move, when the planned one was found. Nothing is written.
 */
@Component
class DraftSwapTool implements CoachTool {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String NONE = JSON.writeValueAsString(Map.of("draft", "none"));
    private static final Set<String> FIELDS = Set.of("from", "to");

    private final Function<AccountId, List<TrainingReads.Swappable>> today;

    @Autowired
    DraftSwapTool(TrainingReads training) {
        this(training::swappable);
    }

    DraftSwapTool(Function<AccountId, List<TrainingReads.Swappable>> today) {
        this.today = today;
    }

    @Override
    public String name() {
        return "draft_swap";
    }

    /** Without the person's words no swap is theirs: no draft. */
    @Override
    public String run(AccountId account, String arguments) {
        return NONE;
    }

    @Override
    public Ran run(AccountId account, String arguments, String said) {
        Optional<JsonNode> read = CoachTool.exactly(arguments, FIELDS).filter(json -> json.get("from").isString() && json.get("to").isString());
        if (read.isEmpty()) {
            return new Ran(NONE, Optional.empty());
        }
        List<TrainingReads.Swappable> planned = today.apply(account);
        List<String> ids = planned.stream().map(TrainingReads.Swappable::exerciseId).toList();
        Optional<TrainingReads.Swappable> from = MoveNames.find(read.get().get("from").asString(), ids, ids).sure()
                .flatMap(id -> planned.stream().filter(move -> move.exerciseId().equals(id)).findFirst());
        if (from.isEmpty()) {
            return new Ran(NONE, Optional.empty());
        }
        // The same words for both are no other move, whatever option holds them (K-1481 live: "bench 80x8 3 set" as a swap of bench to bench).
        boolean other = !MoveNames.alike(read.get().get("from").asString(), read.get().get("to").asString());
        // K-1482 live: the move swapped to is one the person named in this turn, as a draft's numbers are theirs (ADR-277 #6), never the model's pick.
        Optional<String> to = MoveNames.find(read.get().get("to").asString(), from.get().swapOptions(), List.of()).sure().filter(found -> other)
                .filter(found -> MoveNames.namedIn(found, said));
        Map<String, Object> told = new LinkedHashMap<>();
        if (to.isEmpty()) {
            told.put("draft", "none");
            told.put("options", from.get().swapOptions());
            return new Ran(JSON.writeValueAsString(told), Optional.empty());
        }
        told.put("draft", "ready");
        told.put("from", from.get().exerciseId());
        told.put("to", to.get());
        return new Ran(JSON.writeValueAsString(told), Optional.of(new CoachDraft.Swap(from.get().programDayId(), from.get().exerciseId(), to.get())));
    }
}
