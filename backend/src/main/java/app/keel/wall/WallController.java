package app.keel.wall;

import app.keel.shared.AccountId;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import app.keel.shared.RateLimitGroup;
import app.keel.shared.RateLimited;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** The contract's /v1/wall (K-1550, ADR-282). */
@RestController
@EnableConfigurationProperties(WallProperties.class)
class WallController {

    /** Contract Wall. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Wall(List<WallLine> lines, List<WallPattern> patterns, List<WallWord> words, OwnWallLine own, Integer people) {
    }

    /** Contract WallLine: a sentence and its age, never whose. */
    record WallLine(UUID id, String text, long daysAgo, boolean nodded) {
    }

    /** Contract WallPattern. */
    record WallPattern(String id, String text, boolean takesWord) {
    }

    /** Contract WallWord. */
    record WallWord(String id, String text) {
    }

    /** Contract OwnWallLine. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record OwnWallLine(UUID id, String text, String pattern, String word, int nods, int newNods) {
    }

    /** Contract NewWallLine. */
    record NewWallLine(UUID id, String pattern, String word) {
    }

    private final WallStore store;
    private final WallWords words;
    private final WallProperties properties;
    private final Clock clock;

    WallController(WallStore store, WallWords words, WallProperties properties, Clock clock) {
        this.store = store;
        this.words = words;
        this.properties = properties;
        this.clock = clock;
    }

    @GetMapping("/v1/wall")
    @Transactional(readOnly = true)
    Wall wall(AccountId account, HttpServletRequest request) {
        Locale language = WallWords.language(request);
        Instant now = clock.instant();
        List<WallLine> lines = store.lines(account, properties.hiddenAt(), now.minus(properties.noteKeep()), properties.linesPerRead()).stream()
                .flatMap(line -> words.write(line, language).map(text -> new WallLine(line.id(), text, daysAgo(line, now), line.nodded())).stream())
                .toList();
        int people = store.people();
        return new Wall(lines, words.patterns().stream().map(entry -> new WallPattern(entry.id(), entry.in(language), entry.takesWord())).toList(),
                words.words().stream().map(entry -> new WallWord(entry.id(), entry.in(language))).toList(), own(account, language).orElse(null),
                people >= properties.minPeople() ? people : null);
    }

    @PostMapping("/v1/wall/line")
    @RateLimited(RateLimitGroup.WALL)
    @Transactional
    OwnWallLine leave(AccountId account, @RequestBody NewWallLine line, HttpServletRequest request) {
        if (line.id() == null || line.pattern() == null || !words.allows(line.pattern(), line.word())) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED);
        }
        List<WallStore.Owner> owners = store.claim(line.id());
        if (owners.stream().anyMatch(owner -> owner.note() || !owner.account().equals(account.value()))) {
            throw new ApiException(ErrorCode.CONFLICT);
        }
        if (owners.isEmpty()) {
            store.leave(account, line.id(), line.pattern(), line.word(), clock.instant());
        }
        return own(account, WallWords.language(request)).orElseThrow(() -> new ApiException(ErrorCode.INTERNAL));
    }

    @DeleteMapping("/v1/wall/line")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void takeDown(AccountId account) {
        store.takeDown(account);
    }

    @DeleteMapping("/v1/wall/lines/{lineId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void takeThatDown(AccountId account, @PathVariable UUID lineId) {
        store.takeDown(account, lineId);
    }

    @PostMapping("/v1/wall/line/nods-seen")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void nodsSeen(AccountId account) {
        store.nodsSeen(account, clock.instant());
    }

    @PostMapping("/v1/wall/lines/{lineId}/nod")
    @RateLimited(RateLimitGroup.WALL)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void nod(AccountId account, @PathVariable UUID lineId) {
        store.nod(account, lineId, clock.instant());
    }

    @PostMapping("/v1/wall/lines/{lineId}/hide")
    @RateLimited(RateLimitGroup.WALL)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void hide(AccountId account, @PathVariable UUID lineId) {
        store.hide(account, lineId, clock.instant());
    }

    private Optional<OwnWallLine> own(AccountId account, Locale language) {
        return store.own(account).flatMap(line -> words.write(line.pattern(), line.word(), language)
                .map(text -> new OwnWallLine(line.id(), text, line.pattern(), line.word(), line.nods(), line.newNods())));
    }

    static long daysAgo(WallStore.Item item, Instant now) {
        return Math.max(0, Duration.between(item.leftAt(), now).toDays());
    }
}
