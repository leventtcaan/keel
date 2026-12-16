/**
 * The way a screen counts something: `track('WALK_MAP_OPENED')`. The phone's service is set once, when the app's services are
 * built; before that, and in tests, a count goes nowhere. Fields are the contract's own (telemetry.ts › EventFields): no text.
 */
import type { EventFields, EventName, StepName, StepOutcome, Telemetry } from './telemetry';

/** The steps before sign-in and the source question are optional: a stand-in (a test's) may leave them out. */
type Service = Pick<Telemetry, 'track' | 'reportError' | 'callQuestion' | 'sharing'> & Partial<Pick<Telemetry, 'step' | 'source'>>;

let current: Service | null = null;
let screen: string | null = null;

/** Called once with the phone's telemetry (ServicesProvider); null takes it away. */
export const setTelemetry = (service: Service | null) => {
  current = service;
};

export const track = (name: EventName, fields?: EventFields): void => current?.track(name, fields);

/** A step before sign-in, counted with no account (ADR-280 #3); nowhere before the services, and in tests. */
export const countStep = (name: StepName, outcome?: StepOutcome): void => current?.step?.(name, outcome);

/** "How did you hear about Next Call?" (telemetry.source); none where nothing is counted. */
export const sourceQuestion = (): Telemetry['source'] | null => current?.source ?? null;

/** The weekly call's one question (telemetry.callQuestion); none where nothing is counted (tests, before the services). */
export const callQuestion = (): Telemetry['callQuestion'] | null => current?.callQuestion ?? null;

const ON_WITHOUT_SERVICE: Telemetry['sharing'] = { current: () => true, subscribe: () => () => undefined, set: async () => undefined };

/** Settings' switch for what is counted; where there is no service (tests) it reads as on and changes nothing. */
export const sharingSwitch = (): Telemetry['sharing'] => current?.sharing ?? ON_WITHOUT_SERVICE;

/** An error the router's error screen caught: fatal, for the app could not go on. Returns nothing, so an effect can call it. */
export const reportCaught = (error: unknown): void => {
  current?.reportError(error, { fatal: true });
};

/** The open screen's route template, kept by the root layout (useScreenTemplate) for an error report. */
export const setOpenScreen = (template: string | null) => {
  screen = template;
};
export const openScreen = (): string | null => screen;
