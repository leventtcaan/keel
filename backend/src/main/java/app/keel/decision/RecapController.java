package app.keel.decision;

import app.keel.shared.AccountId;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * The recap after unlogged days (K-1501, ADR-278): /v1/return/recap — the blocks of the return question's gap and what to ask of
 * them; the answer, once per gap. It makes no log and moves no target (U1); it never moves a call toward a change (U2).
 */
@RestController
class RecapController {

    /** Contract RecapAnswer. */
    record Answer(List<GapRecap.BlockAnswer> blocks) {
    }

    private final RecapService recaps;

    RecapController(RecapService recaps) {
        this.recaps = recaps;
    }

    @GetMapping("/v1/return/recap")
    RecapService.View plan(AccountId account) {
        return recaps.plan(account);
    }

    @PostMapping("/v1/return/recap")
    RecapService.View answer(AccountId account, @RequestBody Answer answer) {
        if (answer.blocks() == null || answer.blocks().stream().anyMatch(block -> block == null || block.kind() == null || block.from() == null)) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED);
        }
        return recaps.answer(account, answer.blocks());
    }
}
