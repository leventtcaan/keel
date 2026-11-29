package app.keel.decision;

import app.keel.shared.AccountId;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

@RestController
class OwnTargetsController {

    private final OwnTargetService targets;

    OwnTargetsController(OwnTargetService targets) {
        this.targets = targets;
    }

    @GetMapping("/v1/targets/daily")
    OwnTargetService.DailyTargets daily(AccountId account) {
        return targets.daily(account);
    }

    @PutMapping("/v1/targets")
    OwnTargetService.DailyTargets edit(AccountId account, @RequestBody(required = false) JsonNode body) {
        return targets.edit(account, body);
    }

    @DeleteMapping("/v1/targets/own/{field}")
    OwnTargetService.DailyTargets reset(AccountId account, @PathVariable OwnTargets.Field field) {
        return targets.reset(account, field);
    }
}
