package app.keel.coach;

import app.keel.shared.AccountId;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import app.keel.shared.RateLimitGroup;
import app.keel.shared.RateLimited;
import app.keel.subscription.Entitlements;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.time.Clock;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/**
 * The coach (K-505, K-504, K-514): a question about a call, explained; a meal in words or in a photo, read into a draft. Without a
 * subscription a question never reaches the model: the rule-based coach answers it (ADR-279), for a phone that shows that answer.
 */
@RestController
class CoachController {

    record Question(String text, UUID decisionId, FreeTopic topic) {
    }

    /** Contract CoachAnswer. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record AnswerView(Explanation.Mode mode, Topic topic, String rule, String reply, String copyKey, Explanation.Call call,
            @JsonInclude(JsonInclude.Include.NON_EMPTY) java.util.List<CoachDraft> drafts, FreeView free) {

        static AnswerView of(Explanation.Answer answer) {
            return new AnswerView(answer.mode(), answer.topic(), answer.rule(), answer.reply(), answer.copyKey(), answer.call(), answer.drafts(), null);
        }

        /** The rule-based coach's answer: the engine's mode, its first line's key for a reader that knows no more (ADR-279 #3). */
        static AnswerView of(FreeAnswer answer) {
            return new AnswerView(Explanation.Mode.DETERMINISTIC, null, null, null, answer.lines().getFirst().key(), answer.call(), java.util.List.of(),
                    new FreeView(answer.topic(), answer.lines(), answer.offer() == null ? null : new OfferView(answer.offer())));
        }
    }

    /** Contract CoachFreeAnswer. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record FreeView(FreeTopic topic, java.util.List<FreeAnswer.Line> lines, OfferView offer) {
    }

    /** Contract CoachOffer. */
    record OfferView(FreeAnswer.Offer reason) {
    }

    record MealWords(String text) {
    }

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private final Explanation explanation;
    private final FreeCoach freeCoach;
    private final FreeCoachPhones phones = FreeCoachPhones.fromClasspath();
    private final Entitlements entitlements;
    private final Clock clock;
    private final MealDraft meals;
    private final CoachProperties properties;
    private final MealProperties mealProperties;
    private final PhotoProperties photoProperties;

    CoachController(Explanation explanation, FreeCoach freeCoach, Entitlements entitlements, Clock clock, MealDraft meals, CoachProperties properties,
            MealProperties mealProperties, PhotoProperties photoProperties) {
        this.explanation = explanation;
        this.freeCoach = freeCoach;
        this.entitlements = entitlements;
        this.clock = clock;
        this.meals = meals;
        this.properties = properties;
        this.mealProperties = mealProperties;
        this.photoProperties = photoProperties;
    }

    /**
     * POST /v1/meals/photo (K-514; contract MealPhoto → MealDraft): a meal photo — a JPEG or a PNG of at most 1024 px a
     * side, in base64 — as a draft of the database's foods with grams by eye. Read up to the longest a photo can be and
     * no further (413), so an endless body is never held; the photo is looked at only with the consents, checked and
     * cleaned before anything is counted or sent (MealDraft.readPhoto), and is kept nowhere.
     */
    @PostMapping(value = "/v1/meals/photo", consumes = MediaType.APPLICATION_JSON_VALUE)
    @RateLimited(RateLimitGroup.MEAL_PHOTO)
    MealDraft.Draft photo(AccountId account, HttpServletRequest request) throws IOException {
        int limit = photoProperties.maxBody();
        if (request.getContentLengthLong() > limit) {
            throw new ApiException(ErrorCode.PAYLOAD_TOO_LARGE);
        }
        byte[] body = request.getInputStream().readNBytes(limit + 1);
        if (body.length > limit) {
            throw new ApiException(ErrorCode.PAYLOAD_TOO_LARGE);
        }
        byte[] image;
        try {
            if (!(JSON.readValue(body, Object.class) instanceof Map<?, ?> sent) || !(sent.get("image") instanceof String base64)) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED);
            }
            image = Base64.getDecoder().decode(base64);
        } catch (JacksonException | IllegalArgumentException notAPhoto) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED);
        }
        return meals.readPhoto(account, image);
    }

    /** POST /v1/meals/parse (K-504; contract MealWords → MealDraft): a meal in words, as a draft of the database's foods. */
    @PostMapping("/v1/meals/parse")
    @RateLimited(RateLimitGroup.COACH)
    MealDraft.Draft parse(AccountId account, @RequestBody MealWords words) {
        if (words == null || words.text() == null || words.text().isBlank() || words.text().length() > mealProperties.maxTextChars()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED);
        }
        return meals.read(account, words.text());
    }

    @PostMapping("/v1/coach/messages")
    @RateLimited(RateLimitGroup.COACH)
    AnswerView ask(AccountId account, @RequestBody Question question) {
        if (question == null || question.text() == null || question.text().isBlank() || question.text().length() > properties.maxQuestionChars()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED);
        }
        // ADR-279 #1, #7: without a subscription, the rule-based coach for a phone that shows it; nothing goes to the model, nothing is kept.
        // A phone that does not is answered as before the rule-based coach (403 past the engine's own words, Explanation).
        if (!entitlements.active(account, clock.instant()) && phones.shows()) {
            return AnswerView.of(freeCoach.answer(account, question.text(), Optional.ofNullable(question.topic()), Optional.ofNullable(question.decisionId())));
        }
        return AnswerView.of(explanation.answer(account, question.text(), Optional.ofNullable(question.decisionId()))
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND)));
    }
}
