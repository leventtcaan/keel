package app.keel.consent;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import app.keel.shared.AccountId;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * The AI is offered only to a new enough app (K-1487, ADR-277 Ek 10): the coach is on for the build App Review sees, while the
 * builds before it (1.0.1 in the store, 1.0.2 up to build 33 in TestFlight) see the server as if it had no AI provider. The
 * phone says its build in a header; below the minimum, without the header or with one that does not read, the offer is 404,
 * the AI consent cannot be given and no call goes. Without a minimum there is no gate (development, the tests). No database.
 */
class AppBuildTests {

    private static final String HEADER = "X-App-Version";
    private static final AppBuild APP = new AppBuild(HEADER);
    private static final List<String> DATA = List.of("coach question", "meal note");

    @AfterEach
    void noRequest() {
        RequestContextHolder.resetRequestAttributes();
    }

    private static ConsentProperties properties(Integer minAppBuild) {
        return new ConsentProperties(Map.of(ConsentKind.THIRD_PARTY_AI, "3"), null, new ConsentProperties.ThirdPartyAi("OpenAI", DATA, minAppBuild));
    }

    /** A request from a phone that says this (null: says nothing), as the server is in while it answers it. */
    private static void request(String appVersion) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        if (appVersion != null) {
            request.addHeader(HEADER, appVersion);
        }
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
    }

    @Test
    void theHeaderNameIsTheParameterFilesOne() {
        // K2: the phone reads the same from data/parameters/subscription.json (api-client.test.ts holds the two equal).
        assertThat(AppBuild.fromClasspath().header()).isEqualTo(HEADER);
    }

    @Test
    void theBuildIsReadFromVersionAndBuildAsThePhoneWritesThem() {
        assertThat(AppBuild.parse("1.0.2 (34)")).hasValue(34);
        assertThat(AppBuild.parse(" 1.0.2 (34) ")).hasValue(34);
        assertThat(AppBuild.parse("1.1 (120)")).hasValue(120);
        assertThat(AppBuild.parse("1.0.1 (15)")).hasValue(15);
    }

    @Test
    void aValueThatDoesNotReadHasNoBuild() {
        for (String garbled : new String[] {null, "", " ", "1.0.2", "(34)", "34", "1.0.2 (abc)", "1.0.2 (34", "1.0.2 34", "1.0.2 (-1)", "1.0.2 (3.4)",
                "x (34)", "1.0.2 (34) extra", "1.0.2 (1234567890)", "1 (34)", "1.0.2.3 (34)"}) {
            assertThat(AppBuild.parse(garbled)).as(String.valueOf(garbled)).isEmpty();
        }
    }

    @Test
    void outsideARequestThereIsNoBuild() {
        assertThat(APP.current()).isEmpty();
        request("1.0.2 (34)");
        assertThat(APP.current()).hasValue(34);
        request(null);
        assertThat(APP.current()).isEmpty();
    }

    @Test
    void withAMinimumOnlyABuildAtOrAboveItIsOfferedTheAi() {
        ConsentProperties properties = properties(34);
        assertThat(properties.offered(OptionalInt.of(34))).isPresent();
        assertThat(properties.offered(OptionalInt.of(35))).isPresent();
        assertThat(properties.offered(OptionalInt.of(33))).isEmpty();
        assertThat(properties.offered(OptionalInt.of(15))).isEmpty();
        assertThat(properties.offered(OptionalInt.empty())).as("no header, or one that does not read: an old app").isEmpty();
    }

    @Test
    void withoutAMinimumEveryRequestIsOfferedWhatTheServerHas() {
        ConsentProperties properties = properties(null);
        assertThat(properties.offered(OptionalInt.empty())).isPresent();
        assertThat(properties.offered(OptionalInt.of(1))).isPresent();
    }

    @Test
    void withoutAProviderNoBuildIsOfferedTheAi() {
        ConsentProperties none = new ConsentProperties(Map.of(ConsentKind.THIRD_PARTY_AI, "3"), null, new ConsentProperties.ThirdPartyAi(null, DATA, 34));
        assertThat(none.offered(OptionalInt.of(99))).isEmpty();
    }

    @Test
    void theOfferIsTheServersForANewAppAndNotFoundForAnOldOne() {
        ConsentController controller = new ConsentController(mock(ConsentEvents.class), properties(34), mock(ApplicationEventPublisher.class), APP);

        request("1.0.2 (34)");
        assertThat(controller.aiOffer()).isEqualTo(new ConsentController.AiOffer("OpenAI", DATA));
        for (String old : new String[] {"1.0.2 (33)", "1.0.1 (15)", null, "1.0.2"}) {
            request(old);
            assertThatThrownBy(controller::aiOffer).as(String.valueOf(old)).isInstanceOfSatisfying(ApiException.class,
                    refused -> assertThat(refused.code()).isEqualTo(ErrorCode.NOT_FOUND));
        }
    }

    @Test
    void anOldAppCannotGiveTheAiConsentEvenToTheCurrentText() {
        ConsentEvents events = mock(ConsentEvents.class);
        ConsentController controller = new ConsentController(events, properties(34), mock(ApplicationEventPublisher.class), APP);
        AccountId account = new AccountId(UUID.randomUUID());
        ConsentController.Grant grant = new ConsentController.Grant("3", "OpenAI", DATA);

        request("1.0.2 (33)");
        assertThatThrownBy(() -> controller.grant(account, "THIRD_PARTY_AI", grant)).isInstanceOfSatisfying(ApiException.class,
                refused -> assertThat(refused.code()).isEqualTo(ErrorCode.VALIDATION_FAILED));
        verify(events, never()).append(any(), any(), any(), any(), any(), any());

        when(events.append(account, ConsentKind.THIRD_PARTY_AI, ConsentEvents.Action.GRANTED, "3", "OpenAI", DATA))
                .thenReturn(new ConsentEvents.Event(ConsentKind.THIRD_PARTY_AI, ConsentEvents.Action.GRANTED, "3", "OpenAI", DATA, Instant.EPOCH));
        request("1.0.2 (34)");
        assertThat(controller.grant(account, "THIRD_PARTY_AI", grant).status()).isEqualTo("GRANTED");
    }

    @Test
    void theOtherConsentsDoNotDependOnTheBuild() {
        ConsentEvents events = mock(ConsentEvents.class);
        ConsentProperties properties = new ConsentProperties(Map.of(ConsentKind.HEALTH_DATA, "8", ConsentKind.THIRD_PARTY_AI, "3"), null,
                new ConsentProperties.ThirdPartyAi("OpenAI", DATA, 34));
        ConsentController controller = new ConsentController(events, properties, mock(ApplicationEventPublisher.class), APP);
        AccountId account = new AccountId(UUID.randomUUID());
        when(events.append(account, ConsentKind.HEALTH_DATA, ConsentEvents.Action.GRANTED, "8", null, null))
                .thenReturn(new ConsentEvents.Event(ConsentKind.HEALTH_DATA, ConsentEvents.Action.GRANTED, "8", null, null, Instant.EPOCH));

        request(null);
        assertThat(controller.grant(account, "HEALTH_DATA", new ConsentController.Grant("8", null, null)).status()).isEqualTo("GRANTED");
    }

    @Test
    void aGivenAiConsentLetsNoCallGoFromAnOldAppAndTheConsentItselfStands() {
        // Every coach call asks grantedAi (CoachModel.mayAsk, mayCarry, ask; the meal in words and photo): from an old app it is a
        // no, as on a server without a provider. The consent as such is untouched: granted() is what the withdrawal sweep asks,
        // outside any request, before it deletes the conversation (ConsentWithdrawalSweep).
        ConsentEvents events = mock(ConsentEvents.class);
        AccountId account = new AccountId(UUID.randomUUID());
        when(events.latest(account, ConsentKind.THIRD_PARTY_AI)).thenReturn(Optional.of(
                new ConsentEvents.Event(ConsentKind.THIRD_PARTY_AI, ConsentEvents.Action.GRANTED, "3", "OpenAI", DATA, Instant.EPOCH)));
        ConsentGate gate = new ConsentGate(events, properties(34), APP);

        request("1.0.2 (34)");
        assertThat(gate.grantedAi(account, "OpenAI", "coach question")).isTrue();
        gate.requireAi(account, "OpenAI", "coach question");

        for (String old : new String[] {"1.0.2 (33)", null, "garbled"}) {
            request(old);
            assertThat(gate.grantedAi(account, "OpenAI", "coach question")).as(String.valueOf(old)).isFalse();
            assertThatThrownBy(() -> gate.requireAi(account, "OpenAI", "coach question")).isInstanceOfSatisfying(ApiException.class,
                    refused -> assertThat(refused.code()).isEqualTo(ErrorCode.CONSENT_REQUIRED));
            assertThat(gate.granted(account, ConsentKind.THIRD_PARTY_AI)).isTrue();
        }

        RequestContextHolder.resetRequestAttributes();
        assertThat(gate.grantedAi(account, "OpenAI", "coach question")).as("no request: no build").isFalse();
        assertThat(gate.granted(account, ConsentKind.THIRD_PARTY_AI)).as("the sweep's question, outside a request").isTrue();
    }
}
