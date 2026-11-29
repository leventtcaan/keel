package app.keel.decision;

import app.keel.profile.Goal;
import app.keel.shared.AccountId;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import java.util.Map;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * The goal changed after onboarding turns the plan (K-1340, ADR-140; contract /v1/plan/direction, /preview): what it would change,
 * then the change, confirmed. Settings › About you › Goal is the only caller.
 */
@RestController
class DirectionController {

    /** Contract DirectionChoice. */
    record Choice(Goal goal) {
    }

    private final DecisionService decisions;

    DirectionController(DecisionService decisions) {
        this.decisions = decisions;
    }

    @PostMapping("/v1/plan/direction/preview")
    Map<String, Object> preview(AccountId account, @RequestBody Choice choice) {
        return decisions.direction(account, goal(choice)).json();
    }

    @PutMapping("/v1/plan/direction")
    Map<String, Object> change(AccountId account, @RequestBody Choice choice) {
        return decisions.changeDirection(account, goal(choice)).json();
    }

    private static Goal goal(Choice choice) {
        if (choice.goal() == null) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED);
        }
        return choice.goal();
    }
}
