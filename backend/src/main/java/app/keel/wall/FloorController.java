package app.keel.wall;

import app.keel.shared.AccountId;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import app.keel.shared.RateLimitGroup;
import app.keel.shared.RateLimited;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * The contract's /v1/wall/floor, finish notes and hiding a person (K-1562, ADR-284). An answer never says whose anything is, nor
 * that two things are one person's: what goes out is {@link FloorItem}, and nothing of the account is in it.
 */
@RestController
class FloorController {

    /** Contract Floor. */
    record Floor(List<FloorItem> week, List<FloorItem> items, boolean whole, List<FloorItem> own, List<FinishNoteChoice> notes) {
    }

    /** Contract FloorOwn. */
    enum FloorOwn {
        LINE, NOTE
    }

    /** Contract FloorItem: {@code mine} on the reader's own only, {@code nods} there and in the week's. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record FloorItem(UUID id, String text, long daysAgo, boolean nodded, FloorOwn mine, Integer nods) {
    }

    /** Contract FinishNoteChoice. */
    record FinishNoteChoice(String id, String text) {
    }

    /** Contract NewFinishNote. */
    record NewFinishNote(UUID id, String note) {
    }

    private final WallStore store;
    private final WallWords words;
    private final WallProperties properties;
    private final Clock clock;

    FloorController(WallStore store, WallWords words, WallProperties properties, Clock clock) {
        this.store = store;
        this.words = words;
        this.properties = properties;
        this.clock = clock;
    }

    @GetMapping("/v1/wall/floor")
    @Transactional(readOnly = true)
    Floor floor(AccountId account, HttpServletRequest request) {
        Locale language = WallWords.language(request);
        Instant now = clock.instant();
        Instant notesFrom = now.minus(properties.noteKeep());
        // A ranking among a few would tell who nodded at whom (ADR-081's small group rule): under it there is none.
        List<WallStore.Item> week = store.peopleOnTheFloor(account, properties.hiddenAt(), notesFrom) < properties.minPeople() ? List.of()
                : store.week(account, properties.hiddenAt(), notesFrom, weekStart(now), properties.weekMinNods(), properties.weekLines());
        Set<UUID> above = week.stream().map(WallStore.Item::id).collect(Collectors.toSet());
        // One more than fits, and the week's three wherever they fall: enough to know whether anything is left out.
        List<WallStore.Item> below = store.newest(account, properties.hiddenAt(), notesFrom, properties.floorItems() + above.size() + 1).stream()
                .filter(item -> !above.contains(item.id())).toList();
        return new Floor(week.stream().flatMap(item -> written(item, true, language, now)).toList(),
                below.stream().limit(properties.floorItems()).flatMap(item -> written(item, item.own(), language, now)).toList(),
                below.size() <= properties.floorItems(),
                store.owned(account, notesFrom).stream().flatMap(item -> written(item, true, language, now)).toList(),
                words.notes().stream().map(entry -> new FinishNoteChoice(entry.id(), entry.in(language))).toList());
    }

    @PostMapping("/v1/wall/note")
    @RateLimited(RateLimitGroup.WALL)
    @Transactional
    FloorItem share(AccountId account, @RequestBody NewFinishNote note, HttpServletRequest request) {
        if (note.id() == null || note.note() == null || !words.allowsNote(note.note())) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED);
        }
        Instant now = clock.instant();
        List<WallStore.Owner> owners = store.claim(note.id());
        if (owners.stream().anyMatch(owner -> !owner.note() || !owner.account().equals(account.value()))) {
            throw new ApiException(ErrorCode.CONFLICT);
        }
        // Another note of theirs came at the same moment and stands: this one was not shared, and is not answered as if it were.
        if (owners.isEmpty() && !store.share(account, note.id(), note.note(), now)) {
            throw new ApiException(ErrorCode.CONFLICT);
        }
        return store.owned(account, Instant.EPOCH).stream().filter(item -> item.id().equals(note.id()))
                .flatMap(item -> written(item, true, WallWords.language(request), now)).findFirst().orElseThrow(() -> new ApiException(ErrorCode.INTERNAL));
    }

    @DeleteMapping("/v1/wall/notes/{noteId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void takeDown(AccountId account, @PathVariable UUID noteId) {
        store.takeNoteDown(account, noteId);
    }

    @PostMapping("/v1/wall/lines/{lineId}/hide-person")
    @RateLimited(RateLimitGroup.WALL)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void hidePerson(AccountId account, @PathVariable UUID lineId) {
        // Gone, nobody can be hidden by it, and that is said: a block that did not happen is never answered as done.
        Set<UUID> people = store.ownersOf(lineId).stream().map(WallStore.Owner::account).filter(owner -> !owner.equals(account.value()))
                .collect(Collectors.toSet());
        if (people.isEmpty()) {
            throw new ApiException(ErrorCode.NOT_FOUND);
        }
        Instant now = clock.instant();
        people.forEach(person -> store.hidePerson(account, person, now));
        store.hide(account, lineId, now);
    }

    private Stream<FloorItem> written(WallStore.Item item, boolean withNods, Locale language, Instant now) {
        FloorOwn mine = !item.own() ? null : item.note() ? FloorOwn.NOTE : FloorOwn.LINE;
        return words.write(item, language)
                .map(text -> new FloorItem(item.id(), text, WallController.daysAgo(item, now), item.nodded(), mine, withNods ? item.nods() : null)).stream();
    }

    /** Monday 00:00 UTC of this week (ADR-284 #2). */
    static Instant weekStart(Instant now) {
        return now.atOffset(ZoneOffset.UTC).truncatedTo(ChronoUnit.DAYS).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).toInstant();
    }
}
