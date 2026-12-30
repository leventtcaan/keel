/**
 * The app's services, put together once (K-305): the session (keychain), the API client that signs and refreshes
 * through it (K-311), the record store and the queue that sends with that client (K-304). Everything the device gives —
 * database, keychain, fetch — is passed in, so this runs in tests on node:sqlite and a fake server.
 */
import { type PaidAccess, readPaidAccess } from '@/subscription/access';
import { type ApiClient, createApiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { type ConsentState, createConsentState } from '@/consent/consentState';
import { withdrawConsent } from '@/consent/consents';
import { isWhole } from '@/profile/anyProfile';
import { forgetSentActivityDays } from '@/health/activitySync';
import { type LegalNotice, createLegalNotice } from '@/legal/notice';
import { type HealthWriteAccess, healthWriteUnavailable } from '@/health/health';
import { type HealthAsk, createHealthAsk } from '@/health/justInTime';
import { type HealthWriting, createHealthWriting } from '@/health/healthWrite';
import { notificationsUnavailable } from '@/notifications/notificationAccess';
import { type NotificationAccess, type Reminders, createReminders } from '@/notifications/reminders';
import { type KeptAnswers, createKeptAnswers } from '@/onboarding/keptAnswers';
import { type ProfileStatus, createProfileStatus } from '@/onboarding/profileStatus';
import { type ProjectionSwitch, createProjectionSwitch } from '@/projection/projection';
import { type ProjectionAccess, createProjectionAccess } from '@/projection/scoff';
import { type SessionManager, type SessionStorage, createSessionManager, refreshWithServer } from '@/session/session';
import { type StateService, createStateService } from '@/state/stateService';
import { type SubscriptionGate, createSubscriptionGate } from '@/subscription/gate';
import type { LegalLink } from '@/subscription/links';
import { type PlanPreviews, createPlanPreviews } from '@/subscription/planPreview';
import { type ReviewPrompt, createReviewPrompt, noStoreReview } from '@/review/reviewPrompt';
import { type BuildInfo, type FatalFile, type Telemetry, createTelemetry } from '@/telemetry/telemetry';
import { type TrialReminder, createTrialReminder } from '@/subscription/trialReminder';
import { type SubscriptionStore, storeUnavailable } from '@/subscription/store';
import { localDay } from '@/today/today';
import { type Opens, createOpens } from '@/today/opens';
import { type CardioClock, createCardioClock } from '@/train/cardioClock';
import { type SessionPause, createSessionPause } from '@/train/pause';
import { createAdopt } from '@/train/openSession';
import { type SetEdits, createSetEdits } from '@/train/setEdits';
import { type SessionSkips, createSessionSkips } from '@/train/skips';
import { type SessionExtrasStore, createSessionExtras } from '@/train/sessionExtras';
import { type SessionSwaps, createSessionSwaps } from '@/train/sessionSwaps';
import { liveSession } from '@/train/liveSession';
import { homeWidgets } from '@/widgets/homeWidgets';
import { type AlertAccess, type RestAlert, alertsUnavailable, createRestAlert } from '@/train/restAlert';
import { type RestSound, createRestSound } from '@/train/restSound';
import type { Figure } from '@/train/demo';
import { type TrainingCache, createTrainingCache } from '@/train/trainData';
import { programFollower } from '@/api/programFollower';
import { type MealStart, readMealStart, readRecentFoods } from '@/food/mealStart';
import { noPhotoCache, type PhotoCache } from '@/food/photo';
import type { AppleReauth } from '@/session/appleSignIn';
import { type PhotoFiles, type PhotoLibrary, createPhotoLibrary, noPhotoFiles } from '@/photos/library';
import { HEALTH_KINDS, type SyncProblem, type SyncQueue, createSyncQueue } from '@/sync/queue';
import { newClientId, sendWithApi } from '@/sync/send';
import { type TakeBack, createTakeBack } from '@/sync/takeBack';
import { type LocalRecord, type SqlDatabase, openRecordStore } from '@/sync/store';
import { type LanguagePreference, createLanguage } from '@/copy/language';
import { type AppearancePreference, createAppearance } from '@/theme/appearance';
import { type Left, createLeft } from '@/settings/left';
import { type RestPreference, createRestPreference } from '@/train/restBand';
import { type KeyValue, type UnitsPreference, createUnitsPreference } from '@/units/preference';
import { type Walks, createWalks } from '@/walks/store';

/** What features that are gone kept on the phone (K-1591): an earlier version may have left it, so each start takes it away. The guide's mark, the recap card set aside. */
const GONE = ['guide.seen', 'return.recap.dismissed', 'telemetry.askedCalls', 'wall.shown'] as const;
// The cardio done with a workout (K-973) is read with it: the session finds it again, and does not offer the step twice.
const WORKOUT_KINDS = ['workout', 'set', 'finish', 'cardio'];
/** The profile's sex, kept for the muscle map's figure (ADR-037 › 49): it belongs to the account. */
const FIGURE = 'profile.figure';
/** The own moves made before 1.0.2 already asked where they are felt (K-1384): asked once, answered or not. */
const MUSCLES_ASKED = 'ownMove.musclesAsked';

type Deps = {
  baseUrl: string;
  storage: SessionStorage;
  db: SqlDatabase;
  fetch?: (request: Request) => Promise<Response>;
  report: (problem: SyncProblem) => void;
  /** Small settings kept on the phone (expo-sqlite/kv-store). */
  kv: KeyValue;
  /** The device locale (BCP 47), for defaults before the user chooses. */
  locale: string;
  /** The phone's notifications (K-410); none where there are none (tests). */
  notifications?: NotificationAccess;
  /** One alert at a moment (the rest timer's, K-411); none where there are none (tests). */
  alerts?: AlertAccess;
  /** Writing to Apple Health (K-412); none where there is none (Expo Go, tests). */
  healthWrite?: HealthWriteAccess;
  /** The progress photos' folder on the phone (K-614, photoFiles.ts); none where there is none (tests). */
  photoFiles?: PhotoFiles;
  /** A fresh Sign in with Apple code, for ending it at deletion (K-812); none where there is no Apple (tests): nothing is waited for. */
  appleReauth?: AppleReauth;
  /** The meal photos' cache folders (K-811, photoTools.ts); none where there are none (tests). */
  photoCache?: PhotoCache;
  /** The App Store through RevenueCat (K-702, revenueCat.ts); none where there is none (Expo Go, tests). */
  purchases?: SubscriptionStore;
  /** Apple's rating prompt (expo-store-review on the phone, K-1254); none where there is no prompt (tests): it throws, and nothing is counted as asked. */
  storeReview?: () => Promise<void>;
  /** The Terms of Use and Privacy Policy set in the build (links.ts): without both nothing is sold, and the gate stays open. */
  links?: LegalLink[];
  /** The app and iOS version the first-party counts and error reports go with (ADR-230); none where it cannot be told (tests): nothing is sent. */
  build?: BuildInfo;
  /** Where a fatal error is written before the app dies (ADR-230 #4); none where there is no file (tests). */
  fatalFile?: FatalFile;
  /** The open screen's route template, for an error report (ADR-230 #4). */
  screen?: () => string | null;
  now?: () => Date;
};

/** Whose the progress photos on this phone are: the SHA-256 of the account's Apple user id (ADR-055 › 101). */
const PHOTO_OWNER = 'photos.owner';


/** Where the walk map kept the user's places (K-1227); removed, never read (ADR-254 Ek 1). */
const PLACES_GONE = 'places.items';
export type AppServices = {
  session: SessionManager;
  api: ApiClient;
  queue: SyncQueue;
  units: UnitsPreference;
  /** Light, Dark or System (ADR-070 #3). */
  appearance: AppearancePreference;
  /** System, English or Türkçe (K-1211): the copy and the number and date formats follow it. */
  language: LanguagePreference;
  /** The rest the timer aims for: recommended, or the user's own (K-1214). */
  restPreference: RestPreference;
  /** The rest's sound (K-1371): off until turned on in Settings › Training › Rest; on the phone only. */
  restSound: RestSound;
  /**
   * The SCOFF gate's result for the shape projection (K-607, ADR-050), on this phone only. At sign-out "unavailable" stays
   * (signing out must not re-open the gate) and "clear" goes (the next person is asked).
   */
  projection: ProjectionAccess;
  /** The shape projection's switch and what it last showed (K-606): off unless turned on; forgotten at sign-out. */
  projectionSwitch: ProjectionSwitch;
  /** Whether this account has finished onboarding (K-306). */
  profile: ProfileStatus;
  /** The onboarding's answers waiting for an account (K-1588): gone once the account has a profile, and at a sign-out. */
  keptAnswers: KeptAnswers;
  /** Records the server does not have yet; a sign-out drops them, so the screen warns first (K-309). */
  pendingCount(): Promise<number>;
  signOut(): Promise<void>;
  /**
   * After a sign-in (ADR-055 › 101): `owner` is the account's Apple user id as its SHA-256. The progress photos on this
   * phone belong to the owner kept; another account signing in has them deleted first. None kept (photos from before
   * K-617, or none at all): this account becomes the owner. Rejects when another account's photos cannot be deleted —
   * the owner kept stays, and the sign-in keeps no session (appleSignIn.ts: fail closed).
   */
  claimPhotos(owner: string): Promise<void>;
  deleteAccount(): Promise<void>;
  /**
   * Withdraws the health data consent, confirming that the server deletes what it covered (K-231), then forgets the
   * health entries on the phone too (ADR-030 #25). Throws by name when the server did not withdraw it; then nothing goes.
   */
  withdrawHealthData(): Promise<void>;
  /** Whether a consent is given, as the phone knows it — kept for offline health entries (K-402, ADR-030 #25). */
  consents: ConsentState;
  /** The program and the catalog, kept on the phone for offline training (K-405). */
  training: TrainingCache;
  /** The phone's workouts, their sets and their finishes, sent or not (K-405): the session is built from them. */
  workoutRecords(): Promise<LocalRecord[]>;
  /**
   * A record taken back, on the phone and on the server (a weigh-in, a cardio session; K-980, ADR-074 Ek 2): the queue held
   * meanwhile, a copy still waiting dropped with the delete.
   */
  takeBack: TakeBack;
  /** Whether Apple Health was asked about already (K-980, ADR-018 Ek 1): once, at the first weigh-in or workout. */
  healthAsk: HealthAsk;
  /** A set of the session corrected or deleted, on the phone and on the server, never two versions of it (K-972). */
  workoutEdits: SetEdits;
  /** The server's open workout, with its sets, kept as the phone's own (K-999): its sets are never sent again. */
  adoptWorkout(workout: components['schemas']['Workout']): Promise<void>;
  /** The phone's meals, sent or not (K-407): today's list shows a meal saved offline at once. */
  mealRecords(): Promise<LocalRecord[]>;
  /** What the meal screen can log in one tap: yesterday's meals for the open slots (K-980); `day` is today (YYYY-MM-DD). */
  mealStart(day: string): Promise<MealStart>;
  /** The foods eaten lately for the slot being logged, the slot's own first (K-1025); none when they could not be read. */
  recentFoods(slot: components['schemas']['MealSlot']): Promise<components['schemas']['Suggestion'][]>;
  /** Forgets the phone's copy of a record the server no longer has (a meal corrected or deleted, K-407). */
  forgetRecord(clientId: string): Promise<void>;
  /** A problem, by name only (V3): the same reporter the queue uses. */
  report(problem: SyncProblem): void;
  /** The muscle map's figure: the profile's sex as last read (ADR-037 › 49); not known, the one drawn until now. */
  bodyFigure(): Promise<Figure>;
  /** The own moves without muscles already asked "Where do you feel it?" once (K-1384): not asked again. */
  musclesAsked: { read(): Promise<string[]>; mark(exerciseId: string): Promise<void> };
  /** The three reminder slots, scheduled on the phone (K-410). */
  reminders: Reminders;
  /** The rest timer's voice in the background (K-411). */
  restAlert: RestAlert;
  /** The open session's pause, kept with its workout (K-972). */
  sessionPause: SessionPause;
  /** The cardio's clock after the weights, kept with its day, and its "done" at the target (K-1442). */
  cardioClock: CardioClock;
  /** The open session's skipped sets and moves, kept with its workout (K-972). */
  sessionSkips: SessionSkips;
  /** The open session's swapped moves, kept with its workout (K-972). */
  sessionSwaps: SessionSwaps;
  /** The moves added and the supersets linked in the open session, kept from before its first set (K-1591). */
  sessionExtras: SessionExtrasStore;
  /** Which gap's recap card was set aside on This week, on this phone (K-1502, ADR-278 #1). */
  /** The two switches that write to Apple Health: finished sessions, weigh-ins typed in (K-412). */
  healthWriting: HealthWriting;
  /** What the user declared (K-518): kept on the phone for the reminders. */
  state: StateService;
  /** The days the app was opened, on the phone only (K-521, ADR-041 #66). */
  opens: Opens;
  /** Progress photos, on this phone only (K-614, V1). */
  photos: PhotoLibrary;
  /**
   * Whether the paid parts are open (ADR-096 #2), for a screen that must not hold the API client (the comparison, V1): asks the
   * server about the subscription and takes nothing, so nothing of the photos can go with it.
   */
  paidAccess: () => Promise<Exclude<PaidAccess, 'checking'>>;
  /** The App Store's side of the subscription (K-702); whether it is on is the server's answer (GET /v1/subscription). */
  purchases: SubscriptionStore;
  /** After onboarding, an account that never subscribed meets the paywall first (K-706, ADR-058 › 107). */
  gate: SubscriptionGate;
  /** The trial reminder the user asked for (K-707): a billing notice under its own id, on this phone only. */
  trialReminder: TrialReminder;
  /** When to ask for an App Store rating (K-1254, ADR-095): after a finish with a new best, once the app has been used. */
  reviewPrompt: ReviewPrompt;
  /** What the app counts and the errors it catches, sent to our own server only (ADR-230): queued here, switched in Settings. */
  telemetry: Telemetry;
  /** Whether Today still has to say that the Terms or the Privacy Policy changed (K-1591): once a version, on this phone. */
  legalNotice: LegalNotice;
  /** The plan just shown at the end of onboarding, for the paywall after it (K-967): in memory only. */
  planPreviews: PlanPreviews;
  /** The user's named walks, one-way distances typed by them, on this phone only (K-1216). */
  walks: Walks;
  /** What the person left for other members in an earlier version, to take it down (K-1591). */
  left: Left;
};

export async function createAppServices({
  baseUrl,
  storage,
  db,
  fetch,
  report,
  kv,
  locale,
  notifications = notificationsUnavailable,
  alerts = alertsUnavailable,
  healthWrite = healthWriteUnavailable,
  photoFiles = noPhotoFiles,
  photoCache = noPhotoCache,
  appleReauth,
  purchases = storeUnavailable,
  storeReview = noStoreReview,
  links = [],
  build,
  fatalFile,
  screen,
  now = () => new Date(),
}: Deps): Promise<AppServices> {
  const session = createSessionManager({ storage, refresh: refreshWithServer({ baseUrl, fetch }) });
  const api = createApiClient({ baseUrl, accessToken: session.accessToken, refresh: session.refresh, fetch });
  const store = await openRecordStore(db);
  const telemetry = await createTelemetry({ db, kv, api, signedIn: () => session.isSignedIn(), build, fatalFile, screen, report, now });
  void telemetry.recoverFatal(); // a fatal error the last run left in its file goes into the queue (ADR-230 #4)
  const queue = createSyncQueue({ store, send: sendWithApi(api), report });
  const units = await createUnitsPreference({ kv, api, locale });
  const appearance = await createAppearance({ kv });
  const language = await createLanguage({ kv, deviceLocale: locale });
  const restPreference = await createRestPreference({ kv });
  const restSound = await createRestSound({ kv, permission: () => notifications.permission(), ask: () => notifications.request() });
  const projection = await createProjectionAccess({ kv, locale });
  const projectionSwitch = await createProjectionSwitch({ kv, access: projection });
  const reportName = (error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' });
  // A state the user declared quiets the reminders while it is in force (K-518, ADR-036 #7); each change plans again.
  const state = createStateService({ api, kv, now, onChange: () => void reminders.refresh() });
  const opens = createOpens({ kv, today: () => localDay(now()) });
  const reminders = await createReminders({ kv, access: notifications, now, report, muted: () => state.inForce(),
    mutedUntil: () => state.until() });
  const restAlert = createRestAlert({ access: alerts, report, sound: () => restSound.current() });
  const sessionPause = createSessionPause(kv);
  const cardioClock = createCardioClock({ kv, access: alerts, report });
  const sessionSkips = createSessionSkips(kv);
  // Nothing waits on it: one that could not be taken away is tried again at the next start.
  await Promise.all(GONE.map((key) => kv.removeItemAsync(key).catch(() => undefined)));
  const sessionSwaps = createSessionSwaps(kv);
  const sessionExtras = createSessionExtras(kv);
  const legalNotice = await createLegalNotice({ kv });
  const healthWriting = await createHealthWriting({ kv, access: healthWrite, report });
  const healthAsk = createHealthAsk({ kv });
  const keptAnswers = await createKeptAnswers({ kv, report });
  const profile = await createProfileStatus({
    kv,
    api,
    units,
    onProfile: async (read) => {
      // The account has a profile, its own from before or the one these answers made: nothing here is written over it.
      await keptAnswers.forget();
      // Without the health data consent the sex is not known, or no longer (withdrawn, maybe on another phone): the default figure.
      await (isWhole(read) ? kv.setItemAsync(FIGURE, read.sex === 'FEMALE' ? 'female' : 'male') : kv.removeItemAsync(FIGURE)).catch(reportName);
      await reminders.keepSchedule(read.schedule);
    },
  });
  const consents = createConsentState({ api, kv });
  // The program's week off reaches the reminders whenever the program is read (ADR-037 › 51b); they report their own failures.
  // Whatever the program says reaches the reminders: its week off, and its training days (ADR-090 Ek 1: the program is where the
  // days are made, so the reminders never go by an older list). None (404) leaves the profile's days.
  const training = createTrainingCache(kv, (program) => {
    void reminders.keepRestUntil(program?.restUntil ?? null);
    void reminders.keepProgramDays(program === null ? [] : program.days.flatMap((day) => (day.weekday === undefined ? [] : [day.weekday])));
  });
  // Every program the server answers, from any screen or path, is followed: kept for offline, handed to the reminders, announced.
  api.use(programFollower((program, changed, era) => training.follow(program, changed, era), training.era));
  const photos = createPhotoLibrary(photoFiles);
  // iOS is asked only on the user's tap ("Remind me before it ends"), through the reminders' own access.
  const trialReminder = createTrialReminder({ kv, alerts, ask: () => notifications.request(), now });
  const reviewPrompt = await createReviewPrompt({ kv, now, ask: storeReview });
  const planPreviews = createPlanPreviews();
  const left = createLeft({ api, kv });
  const walks = await createWalks({ kv });
  // The walk map left the app (ADR-254 Ek 1): the places it kept go from the phone at the first start without it.
  await kv.removeItemAsync(PLACES_GONE).catch(reportName);
  // Each answer the gate reads (every start, every sign-in) lets the trial reminder follow it: a trial cancelled anywhere —
  // in Apple's sheet, in iOS Settings — loses its reminder at the next start (K-707 review).
  const gate = await createSubscriptionGate({ kv, api, purchases, links, report, onRead: (read) => void trialReminder.keep(read).catch(reportName) });
  // Signed in already at the app's start: the kept answer routes at once, this one corrects it — and with nothing kept and no
  // answer (offline), the cold start opens the gate rather than lock the app with nothing to lift it (K-706).
  if (await session.isSignedIn()) void gate.refresh({ openWithoutAnswer: true });
  // No session, nothing to know: a "done" kept here belongs to no one (a backup restored onto a new phone).
  if (!(await session.isSignedIn())) {
    await profile.forget();
    await reminders.forget(); // and reminders turned on, with someone's own sentence (K-410)
    await kv.removeItemAsync(FIGURE); // and the profile's sex (ADR-037 › 49)
    await kv.removeItemAsync(MUSCLES_ASKED); // and the own moves asked where they are felt (K-1384)
    await walks.forget(); // and the walks (K-1216)
    await left.forget(); // and whether they turned other members' lines off (K-1551)
    await projectionSwitch.forget(); // and the projection's switch and what it showed (K-606)
    // Not the progress photos (ADR-055 › 101): the only copy, and the person may be the same one coming back; whose they
    // are is settled at the next sign-in (claimPhotos).
  }

  // Whatever ends the session — sign-out, or the server refusing the refresh token (expired, reused, the account
  // deleted: the phone cannot tell which) — the records go with it: they belong to the account that made them, and
  // the next person to sign in on this phone must not inherit them (contract: DELETE /v1/account).
  const reportError = (error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' });
  // The user's sign-out and the account's deletion: the photos and whose they were. A folder that cannot be deleted is
  // reported by name; the sign-out is still done.
  // Sign in with Apple ended at deletion (K-812, ADR-062): a fresh code from Apple to our server, which revokes. Never in the
  // way of the deletion (V6): the sheet closed, Apple or the server failing — told by name (never the code), and on.
  const endAppleSignIn = async (apple: AppleReauth) => {
    let code: string | null;
    try {
      code = await apple.code();
    } catch {
      report({ name: 'AppleReauthFailed' }); // expo's errors carry no name of their own; their message is Apple's, not ours to keep
      return;
    }
    if (code === null) return;
    let status: number;
    try {
      status = (await api.POST('/v1/account/apple-revocation', { body: { authorizationCode: code } })).response.status;
    } catch {
      report({ name: 'AppleRevocationNoAnswer' });
      return;
    }
    if (status !== 204) report({ name: 'AppleRevocationRefused' });
  };
  const forgetPhotos = async () => {
    await photos.forget().catch(reportError);
    await kv.removeItemAsync(PHOTO_OWNER).catch(reportError);
  };
  session.subscribe((signedIn) => {
    if (signedIn) {
      // One read of the profile answers both: has this account finished onboarding (K-306), and its own unit choice
      // in place of the phone's guess (K-310). Offline, the kept answers stay and the screen offers to try again.
      profile.refresh().catch(() => undefined);
      void gate.refresh(); // and whether this account meets the paywall first (K-706); it reports its own failures
      void telemetry.flush(); // what waited for a sign-in goes now (ADR-230 #10); it reports its own failures
      return;
    }
    store.clear().catch(reportError);
    units.forget().catch(reportError); // the preference belongs to the account too
    appearance.forget().catch(reportError); // and the appearance chosen: the next person starts on System
    language.forget().catch(reportError); // and the language chosen: the next person starts on System
    restPreference.forget().catch(reportError); // and their own rest: the next person starts on the recommended band (K-1214)
    restSound.forget().catch(reportError); // and the rest's sound: off for the next person (K-1371)
    profile.forget().catch(reportError); // and so does "onboarding done"
    void keptAnswers.forget(); // and answers still waiting for an account (it reports its own failure)
    consents.forget().catch(reportError); // and what the phone knew of its consents
    forgetSentActivityDays(kv).catch(reportError); // and which Health days it sent (K-404)
    training.forget().catch(reportError); // and the program kept for offline training (K-405)
    reminders.forget().catch(reportError); // and the reminders: nothing scheduled for an account that left (K-410)
    state.forget().catch(reportError); // and a state declared: sickness and pain are health data (K-518)
    opens.forget().catch(reportError); // and the days the app was opened (K-521)
    projection.signedOut().catch(reportError); // and a SCOFF "clear" — never an "unavailable" (K-607, ADR-050)
    projectionSwitch.forget().catch(reportError); // and the projection's switch and what it showed (K-606)
    kv.removeItemAsync(FIGURE).catch(reportError); // and the profile's sex (ADR-037 › 49)
    kv.removeItemAsync(MUSCLES_ASKED).catch(reportError); // and the own moves asked where they are felt (K-1384)
    void cardioClock.forget(); // and a cardio's clock and its "done" (K-1442), and whether Health's workouts were offered (K-1443)
    void restAlert.stop(); // and a rest's alert (K-411; it reports its own failure)
    liveSession.stop(); // and the session on the lock screen (K-1390; it swallows its own failure)
    homeWidgets.clear(); // and the week on the widgets (K-1391): they say where to start, nothing of this account's
    sessionPause.forget().catch(reportError); // and the open session's pause (K-972)
    sessionSkips.forget().catch(reportError); // and what was skipped in it
    sessionSwaps.forget().catch(reportError); // and what was swapped in it
    sessionExtras.forget().catch(reportError); // and what was added to it (K-1591)
    legalNotice.forget().catch(reportError); // and which version of the legal texts was seen: the next person is told (K-1591)
    healthAsk.forget().catch(reportError); // and whether Apple Health was asked about: the next person is asked afresh (K-980)
    reviewPrompt.forget().catch(reportError); // and the rating prompt's counts and days (K-1254)
    telemetry.forget().catch(reportError); // and what waited to be counted: the account's, not the next person's (ADR-230 #10)
    healthWriting.forget().catch(reportError); // and the Apple Health switches (K-412); what was written stays the user's
    trialReminder.forget().catch(reportError); // and the trial reminder: the account's, not the next person's (K-707)
    planPreviews.forget(); // and the plan just shown, kept in memory for the paywall (K-967)
    left.forget().catch(reportError); // and whether they turned other members' lines off (K-1551)
    walks.forget().catch(reportError); // and the user's walks: personal, the next person starts with none (K-1216)
    gate.forget().catch(reportError); // and whether this account met the paywall: the next one is asked afresh (K-706)
    photoCache.clear().catch(reportError); // and a meal photo's files a read cut short left in the cache (K-811, V1)
    purchases.forget().catch(reportError); // and the App Store's account: the next person's purchases are not this account's (K-702)
    // Not the progress photos (ADR-055 › 101): a refused refresh token (60 days away) would take the only copy, Day 1 too.
    // The user's sign-out and the account's deletion delete them (below); another account signing in does (claimPhotos).
  });

  return {
    session,
    api,
    queue,
    units,
    appearance,
    language,
    restPreference,
    restSound,
    projection,
    projectionSwitch,
    profile,
    keptAnswers,
    consents,
    training,
    report,
    reminders,
    state,
    opens,
    photos,
    paidAccess: () => readPaidAccess(api),
    purchases,
    gate,
    trialReminder,
    reviewPrompt,
    telemetry,
    legalNotice,
    planPreviews,
    walks,
    left,
    bodyFigure: async () => ((await kv.getItemAsync(FIGURE)) === 'female' ? 'female' : 'male'),
    musclesAsked: {
      read: async () => {
        try {
          const kept: unknown = JSON.parse((await kv.getItemAsync(MUSCLES_ASKED)) ?? '[]');
          return Array.isArray(kept) ? kept.filter((id): id is string => typeof id === 'string') : [];
        } catch {
          return [];
        }
      },
      mark: async (exerciseId: string) => {
        const before = (await kv.getItemAsync(MUSCLES_ASKED).catch(() => null)) ?? '[]';
        let ids: string[] = [];
        try {
          const kept: unknown = JSON.parse(before);
          ids = Array.isArray(kept) ? kept.filter((id): id is string => typeof id === 'string') : [];
        } catch {
          ids = [];
        }
        if (!ids.includes(exerciseId)) await kv.setItemAsync(MUSCLES_ASKED, JSON.stringify([...ids, exerciseId]));
      },
    },
    restAlert,
    sessionPause,
    cardioClock,
    sessionSkips,
    sessionSwaps,
    sessionExtras,
    healthWriting,
    healthAsk,
    takeBack: createTakeBack({ store, queue }),
    /**
     * Deletes the account on the server (202: every module removes its own data, AccountDeletionRequested). From that
     * answer on its tokens are refused, so the phone only forgets: the session, and with it the records and settings
     * (the listener above). A refusal keeps everything and throws by name.
     */
    deleteAccount: async () => {
      // First: once the account is deleted, its session is refused. Without Apple there is nothing to wait for, so nothing
      // is waited for. While Apple's sheet is up the queue may still send an entry: it is deleted with the account (and
      // by the second pass, DeletionSweep).
      if (appleReauth !== undefined) await endAppleSignIn(appleReauth);
      let status: number;
      try {
        status = (await api.DELETE('/v1/account')).response.status;
      } catch {
        throw Object.assign(new Error('account deletion: no answer'), { name: 'NoConnection' });
      }
      if (status !== 202) throw Object.assign(new Error(`account deletion failed with HTTP ${status}`), { name: 'DeletionFailed' });
      // The account is gone. A local step that fails now (a locked keychain) is not a failed deletion: it is reported, and
      // the phone forgets what it can — a token left in the keychain is refused at the next start, which clears it.
      await session.signOut().catch(reportError);
      await store.clear().catch(reportError);
      await forgetPhotos(); // the account is gone: its photos too (K-614)
    },
    withdrawHealthData: async () => {
      await withdrawConsent(api, 'HEALTH_DATA', true);
      await consents.remember('HEALTH_DATA', 'WITHDRAWN').catch(reportError);
      await forgetSentActivityDays(kv).catch(reportError); // the server deleted them: sent again once allowed again
      await kv.removeItemAsync(FIGURE).catch(reportError); // and the sex, deleted there with the height, the birth year and the activity (K-1591)
      // Sick and in pain went with them on the server (ADR-038, K-1021); a trip, a busy week or a new gym stays there. The phone
      // forgets its copy either way, and the next read of the server brings back the one that stays: the reminders plan again.
      await state.forget().then(() => reminders.refresh()).catch(reportError);
      // Withdrawn and deleted on the server. A local delete that fails is reported, not a failed withdrawal: while the
      // consent stays withdrawn, whatever stays here is refused by the server (CONSENT_REQUIRED); it goes at sign-out.
      await store.forget(HEALTH_KINDS).catch(reportError);
    },
    pendingCount: store.pendingCount,
    workoutRecords: async () => (await store.all()).filter((record) => WORKOUT_KINDS.includes(record.kind)),
    adoptWorkout: createAdopt({ store, queue }),
    workoutEdits: createSetEdits({
      store,
      queue,
      newClientId,
      deleteOnServer: async (id, setId) => {
        const { response } = await api.DELETE('/v1/workouts/{id}/sets/{setId}', { params: { path: { id, setId } } });
        // Gone already is gone.
        if (!response.ok && response.status !== 404) throw Object.assign(new Error(`HTTP_${response.status}`), { name: 'DeleteRefused' });
      },
      deleteWorkoutOnServer: async (id) => {
        const { response } = await api.DELETE('/v1/workouts/{id}', { params: { path: { id } } });
        // Gone already (a repeat, K-998) is gone.
        if (!response.ok && response.status !== 404) throw Object.assign(new Error(`HTTP_${response.status}`), { name: 'DiscardRefused' });
      },
    }),
    mealRecords: async () => (await store.all()).filter((record) => record.kind === 'meal'),
    mealStart: (day: string) => readMealStart({ api, mealRecords: async () => (await store.all()).filter((record) => record.kind === 'meal') }, day),
    recentFoods: (slot: components['schemas']['MealSlot']) => readRecentFoods({ api }, slot),
    forgetRecord: store.forgetClient,
    claimPhotos: async (owner: string) => {
      const kept = await kv.getItemAsync(PHOTO_OWNER);
      if (kept !== null && kept !== owner) await photos.forget();
      await kv.setItemAsync(PHOTO_OWNER, owner);
    },
    signOut: async () => {
      const refreshToken = await session.refreshToken();
      // The phone forgets first, so the user is signed out at once even on a slow network. The records are cleared
      // even if the keychain fails to (the error still surfaces).
      try {
        await session.signOut();
      } finally {
        try {
          await store.clear();
        } finally {
          // The user signed out: their progress photos go with them (K-614; Settings says so first), and so does the
          // owner — even if the records could not be cleared.
          await forgetPhotos();
        }
      }
      if (refreshToken === null) return;
      try {
        await api.POST('/v1/auth/sign-out', { body: { refreshToken } });
      } catch {
        // Offline: the phone no longer holds the token, so it cannot be used from here; it expires on the server
        // (60 days, ADR-025). Nothing else to do.
      }
    },
  };
}
