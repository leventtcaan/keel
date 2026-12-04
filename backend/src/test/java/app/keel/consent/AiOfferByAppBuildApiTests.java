package app.keel.consent;

import static org.assertj.core.api.Assertions.assertThat;

import app.keel.identity.TestSessions;
import app.keel.persistence.PostgresTestConfiguration;
import app.keel.shared.AccountId;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import tools.jackson.databind.json.JsonMapper;

/**
 * The launch's version gate through the server itself (K-1487, ADR-277 Ek 10): with a minimum build set, as production sets it,
 * the AI offer and the AI consent are a new app's only, read from the X-App-Version header of the request; and a consent given on a
 * new app lets no call go from an old one.
 */
@SpringBootTest(properties = "keel.consent.third-party-ai.min-app-build=34")
@AutoConfigureMockMvc
@Import(PostgresTestConfiguration.class)
class AiOfferByAppBuildApiTests {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String HEADER = "X-App-Version";

    @Autowired
    MockMvcTester mvc;

    @Autowired
    ApplicationContext context;

    @Autowired
    ConsentGate gate;

    @AfterEach
    void noRequest() {
        RequestContextHolder.resetRequestAttributes();
    }

    @Test
    void onlyANewAppIsOfferedTheAi() {
        AccountId account = TestSessions.newAccount();

        assertThat(offer(account, "1.0.2 (34)")).hasStatusOk();
        assertThat(offer(account, "1.1.0 (40)")).hasStatusOk();
        assertThat(offer(account, "1.0.2 (33)")).hasStatus(404);
        assertThat(offer(account, "1.0.1 (15)")).hasStatus(404);
        assertThat(offer(account, null)).as("the 1.0.1 sends no header").hasStatus(404);
        assertThat(offer(account, "1.0.2")).as("a header that does not read").hasStatus(404);
    }

    @Test
    @SuppressWarnings("unchecked")
    void anOldAppCannotGiveTheAiConsentAndAConsentGivenOnANewOneSendsNothingFromIt() throws Exception {
        AccountId account = TestSessions.newAccount();
        Map<String, Object> offered = JSON.readValue(offer(account, "1.0.2 (34)").getResponse().getContentAsString(), Map.class);
        Map<String, Object> grant = Map.of("textVersion", ConsentTextVersions.THIRD_PARTY_AI, "provider", offered.get("provider"),
                "dataTypes", (List<String>) offered.get("dataTypes"));

        assertThat(grantAi(account, grant, "1.0.2 (33)")).hasStatus(400);
        assertThat(grantAi(account, grant, null)).hasStatus(400);
        assertThat(grantAi(account, grant, "1.0.2 (34)")).hasStatusOk();

        String provider = (String) offered.get("provider");
        assertThat(grantedAi(account, provider, "1.0.2 (34)")).isTrue();
        assertThat(grantedAi(account, provider, "1.0.2 (33)")).isFalse();
        assertThat(grantedAi(account, provider, null)).isFalse();
        assertThat(gate.granted(account, ConsentKind.THIRD_PARTY_AI)).as("the consent itself stands").isTrue();
    }

    /** What every coach call asks (CoachModel), as the server asks it while answering a request from this app. */
    private boolean grantedAi(AccountId account, String provider, String appVersion) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        if (appVersion != null) {
            request.addHeader(HEADER, appVersion);
        }
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
        try {
            return gate.grantedAi(account, provider, "coach question");
        } finally {
            RequestContextHolder.resetRequestAttributes();
        }
    }

    private MvcTestResult offer(AccountId account, String appVersion) {
        var request = mvc.get().uri("/v1/consents/ai-offer").header("Authorization", TestSessions.bearer(context, account));
        return (appVersion == null ? request : request.header(HEADER, appVersion)).exchange();
    }

    private MvcTestResult grantAi(AccountId account, Map<String, Object> grant, String appVersion) {
        var request = mvc.put().uri("/v1/consents/THIRD_PARTY_AI").header("Authorization", TestSessions.bearer(context, account))
                .contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(grant));
        return (appVersion == null ? request : request.header(HEADER, appVersion)).exchange();
    }
}
