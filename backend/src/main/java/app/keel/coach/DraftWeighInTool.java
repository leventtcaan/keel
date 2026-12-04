package app.keel.coach;

import app.keel.shared.AccountId;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * draft_weighin (ADR-277 #3, #4, #6; K-1481): a weigh-in the person said, as a draft they save with one tap (POST /v1/weigh-ins,
 * MANUAL). The model gives the weight; the server takes it only when the person wrote that number in this turn — and, when they wrote a
 * number with kg or lb, one of those — and the unit only from their own words (DraftWords): none, and the phone reads it in its own units.
 * A weight the store cannot keep (more decimals than it has) is no draft. Nothing is written.
 */
@Component
class DraftWeighInTool implements CoachTool {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String NONE = JSON.writeValueAsString(Map.of("draft", "none"));
    // The store keeps a weigh-in to two decimals (contract NewWeighIn.kg): a finer one is refused there, so it is no draft here.
    private static final int STORED_DECIMALS = 2;

    private final DraftWords words;

    @Autowired
    DraftWeighInTool() {
        this(DraftWords.fromClasspath());
    }

    DraftWeighInTool(DraftWords words) {
        this.words = words;
    }

    @Override
    public String name() {
        return "draft_weighin";
    }

    /** Without the person's words no weight is theirs: no draft. */
    @Override
    public String run(AccountId account, String arguments) {
        return NONE;
    }

    @Override
    public Ran run(AccountId account, String arguments, String said) {
        Optional<BigDecimal> weight = CoachTool.exactly(arguments, Set.of("weight")).map(json -> json.get("weight")).filter(JsonNode::isNumber)
                .map(JsonNode::decimalValue).filter(value -> value.signum() > 0 && value.stripTrailingZeros().scale() <= STORED_DECIMALS)
                .filter(value -> words.isWritten(value, said)).filter(value -> withItsUnit(value, said));
        if (weight.isEmpty()) {
            return new Ran(NONE, Optional.empty());
        }
        Optional<String> unit = words.unit(said);
        CoachDraft.WeighIn draft = new CoachDraft.WeighIn(weight.get(), unit.orElse(null));
        Map<String, Object> told = new LinkedHashMap<>();
        told.put("draft", "ready");
        told.put("weight", weight.get());
        unit.ifPresent(written -> told.put("unit", written));
        return new Ran(JSON.writeValueAsString(told), Optional.of(draft));
    }

    /** When the person wrote numbers with kg or lb, the weight is one of those ("82 kilo, 30 yaşındayım"). */
    private boolean withItsUnit(BigDecimal weight, String said) {
        List<BigDecimal> withUnit = new java.util.ArrayList<>(words.before(said, DraftWords.Kind.KG));
        withUnit.addAll(words.before(said, DraftWords.Kind.LB));
        return withUnit.isEmpty() || withUnit.stream().anyMatch(value -> value.compareTo(weight) == 0);
    }
}
