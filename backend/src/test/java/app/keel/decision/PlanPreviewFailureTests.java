package app.keel.decision;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import app.keel.consent.ConsentGate;
import app.keel.engine.RepositoryParameters;
import app.keel.engine.Sex;
import app.keel.measurement.Measurements;
import app.keel.profile.BodyRules;
import app.keel.shared.ApiException;
import app.keel.shared.ErrorCode;
import app.keel.shared.RateLimitGroup;
import app.keel.shared.RateLimited;
import app.keel.training.ProgramPreviews;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * The preview's own steps without a server (K-1582): the consent comes before anything else is looked at, the numbers are the
 * engine's, and the health answers are in no text made of the request, so an unexpected failure has none to log (what the shared handler
 * logs of one is ErrorAndLogTests').
 */
class PlanPreviewFailureTests {

    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-28T12:00:00Z"), ZoneOffset.UTC);
    private final ProgramPreviews programs = mock(ProgramPreviews.class);
    private final ConsentGate consent = mock(ConsentGate.class);
    private final BodyRules bodies = mock(BodyRules.class);
    private final Measurements measurements = mock(Measurements.class);
    private final PlanPreviewController controller = new PlanPreviewController(programs, consent, bodies, measurements, RepositoryParameters.set(), CLOCK);
    private final PlanPreviewController.Health health = new PlanPreviewController.Health("8", Sex.MALE, 1996, 180, new BigDecimal("80"), null);

    @BeforeEach
    void aPersonWithinTheBounds() {
        when(bodies.accepts(any(), any(), any())).thenReturn(true);
        when(measurements.couldWeigh(any())).thenReturn(true);
    }

    @Test
    void withoutTheConsentNoAnswerIsLookedAt() {
        when(consent.stands(any(), any())).thenReturn(false);

        assertThat(org.assertj.core.api.Assertions.catchThrowableOfType(ApiException.class,
                () -> controller.preview(new PlanPreviewController.PreviewRequest("Mars/Olympus", List.of(DayOfWeek.MONDAY), null, health))).code())
                .isEqualTo(ErrorCode.CONSENT_REQUIRED);
        org.mockito.Mockito.verifyNoInteractions(programs, bodies, measurements);
    }

    @Test
    void theNumbersStartAtTheEnginesMaintenanceNeverUnderTheRestingEnergy() {
        when(consent.stands(any(), any())).thenReturn(true);

        StartingTarget start = controller.preview(new PlanPreviewController.PreviewRequest("UTC", null, null, health)).startingTarget();

        // 80 kg, 180 cm, 30 years: resting 1780 (H6 A1, as DecisionPipelineTests); the start is maintenance, so over it.
        assertThat(start.targetKcal()).isGreaterThan(1780).isBetween(start.maintenanceKcal().low(), start.maintenanceKcal().high());
        assertThat(start).isEqualTo(StartingTarget.ofFirstWeighIn(Sex.MALE, new BigDecimal("80"), new app.keel.engine.Profile(30, 180),
                java.util.Optional.empty(), LocalDate.of(2026, 12, 28), 0, RepositoryParameters.forSex(Sex.MALE)));
    }

    @Test
    void theHealthAnswersAreInNoTextOfTheRequest() {
        assertThat(new PlanPreviewController.PreviewRequest("UTC", null, null, health).toString()).doesNotContain("1996", "180", "80", "MALE");
    }

    /** 23:30 UTC on New Year's Eve: already the new year in Istanbul, still the old one in New York. */
    @Test
    void theDayAndTheAdultCheckAreInThePersonsOwnZone() {
        when(consent.stands(any(), any())).thenReturn(true);
        when(programs.canPlan(any())).thenReturn(true);
        Clock midnight = Clock.fixed(Instant.parse("2026-12-31T23:30:00Z"), ZoneOffset.UTC);
        PlanPreviewController atMidnight = new PlanPreviewController(programs, consent, bodies, measurements, RepositoryParameters.set(), midnight);

        atMidnight.preview(new PlanPreviewController.PreviewRequest("Europe/Istanbul", List.of(DayOfWeek.MONDAY), null, health));
        atMidnight.preview(new PlanPreviewController.PreviewRequest("America/New_York", List.of(DayOfWeek.MONDAY), null, health));

        verify(programs).firstWorkout(Set.of(DayOfWeek.MONDAY), null, Sex.MALE, LocalDate.of(2027, 1, 1));
        verify(programs).firstWorkout(Set.of(DayOfWeek.MONDAY), null, Sex.MALE, LocalDate.of(2026, 12, 31));
        verify(bodies).accepts(180, 1996, ZoneId.of("Europe/Istanbul"));
        verify(bodies).accepts(180, 1996, ZoneId.of("America/New_York"));
    }

    /** Open to anybody, so it is counted with the other route before sign-in (what a count does is RateLimitApiTests'). */
    @Test
    void theOpenRouteIsLimited() throws NoSuchMethodException {
        RateLimited limit = PlanPreviewController.class.getDeclaredMethod("preview", PlanPreviewController.PreviewRequest.class).getAnnotation(RateLimited.class);

        assertThat(limit).isNotNull();
        assertThat(limit.value()).isEqualTo(RateLimitGroup.ANONYMOUS_TELEMETRY);
    }
}
