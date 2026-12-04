package app.keel.coach;

import app.keel.shared.AccountId;
import app.keel.training.TrainingReads;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * draft_cardio (ADR-277 #3, #4, #6; K-1481): a cardio session the person said, as a draft they save with one tap (POST
 * /v1/cardio-sessions, MANUAL, no energy). The model gives the minutes and what it was (one of the app's kinds, or none — sorting free
 * words into a closed list is the model's work, U1); the server takes the minutes only when the person wrote them with a minutes word, or
 * an hour's with an hours word in its minutes (DraftWords: "30 dk", "yarım saat"), and the day is today on their calendar. Nothing is written.
 */
@Component
class DraftCardioTool implements CoachTool {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String NONE = JSON.writeValueAsString(Map.of("draft", "none"));
    // The kinds of contract CardioKind, and the model's word for none of them.
    private static final Set<String> KINDS = Set.of("BIKE", "WALK", "WALK_OUTSIDE", "ROWER", "STAIRS", "CROSS_TRAINER", "OTHER");
    private static final String NO_KIND = "NONE";
    // What a session may last (contract NewCardioSession.minutes): longer is refused there, so it is no draft here.
    private static final int MAX_MINUTES = 600;

    private final DraftWords words;
    private final Function<AccountId, LocalDate> today;

    @Autowired
    DraftCardioTool(TrainingReads training) {
        this(DraftWords.fromClasspath(), training::day);
    }

    DraftCardioTool(DraftWords words, Function<AccountId, LocalDate> today) {
        this.words = words;
        this.today = today;
    }

    @Override
    public String name() {
        return "draft_cardio";
    }

    /** Without the person's words no minutes are theirs: no draft. */
    @Override
    public String run(AccountId account, String arguments) {
        return NONE;
    }

    @Override
    public Ran run(AccountId account, String arguments, String said) {
        Optional<JsonNode> read = CoachTool.exactly(arguments, Set.of("minutes", "cardioKind"))
                .filter(json -> json.get("minutes").isIntegralNumber() && json.get("cardioKind").isString())
                .filter(json -> KINDS.contains(json.get("cardioKind").asString()) || NO_KIND.equals(json.get("cardioKind").asString()));
        Optional<Integer> minutes = read.map(json -> json.get("minutes").asInt()).filter(value -> value >= 1 && value <= MAX_MINUTES)
                .filter(value -> words.minutes(said).stream().anyMatch(written -> written.compareTo(BigDecimal.valueOf(value)) == 0));
        if (minutes.isEmpty()) {
            return new Ran(NONE, Optional.empty());
        }
        String kind = read.get().get("cardioKind").asString();
        CoachDraft.Cardio draft = new CoachDraft.Cardio(today.apply(account), minutes.get(), KINDS.contains(kind) ? kind : null);
        Map<String, Object> told = new LinkedHashMap<>();
        told.put("draft", "ready");
        told.put("minutes", minutes.get());
        return new Ran(JSON.writeValueAsString(told), Optional.of(draft));
    }
}
