/**
 * The app's services on the phone (K-305): built once for the life of the process — the network listener must not be
 * stopped and started with screens — and handed to screens through context. Until the database and the keychain are
 * read, nothing renders; the root layout keeps the splash up until its children mount.
 */
import * as AppleAuthentication from 'expo-apple-authentication';
import * as SecureStore from 'expo-secure-store';
import { File, Paths } from 'expo-file-system';
import { openDatabaseAsync } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
import { type ReactNode, createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, Share } from 'react-native';

import { apiBaseUrl } from '@/api/config';
import type { HealthAccess } from '@/health/health';
import { healthKitAccess, healthKitWrite } from '@/health/healthKit';
import { syncActivityDays } from '@/health/activitySync';
import { type MotionAccess, motionAccess, phoneStepDays, stepsOfToday, syncPhoneStepDays } from '@/health/phoneSteps';
import { localDay } from '@/today/today';
import { restTone } from '@/train/restTone';
import { bothHealthConsents } from '@/health/consent';
import { importHealthWeights, syncHealthWeights } from '@/health/weightSync';
import { deviceAlerts, deviceNotifications, handleInFront } from '@/notifications/deviceNotifications';
import { trackOpens } from '@/notifications/reminders';
import type { OnboardingState } from '@/onboarding/profileStatus';
import { devicePhotoCache } from '@/food/photoTools';
import { devicePhotoFiles } from '@/photos/photoFiles';
import type { RestChoice } from '@/train/restBand';
import { type SignInResult, appleReauthorization, deviceNonce, signInWithApple } from '@/session/appleSignIn';
import type { GateState } from '@/subscription/gate';
import { useGateState } from '@/subscription/useGate';
import { configuredLegalLinks } from '@/subscription/links';
import { purchasesFor } from '@/subscription/preview';
import { appStorePage, deviceStoreReview } from '@/review/deviceStoreReview';
import { revenueCatStore } from '@/subscription/revenueCat';
import { keychainStorage } from '@/session/keychain';
import { type DocumentSource, type PickedDocument, pickDocument } from '@/import/documentFile';
import { exportAccount } from '@/settings/exportData';
import { deviceShareImage } from '@/share/deviceShare';
import { shareMessage } from '@/share/shareMessage';
import { deviceShareStory } from '@/share/deviceStory';
import { facebookAppId } from '@/share/storyConfig';
import type { StoryInput, StoryResult } from '@/share/story';
import { deviceTriggers, startAutoSync } from '@/sync/autoSync';
import { deviceBuild } from '@/telemetry/deviceBuild';
import { deviceFatalFile } from '@/telemetry/deviceFatalFile';
import { type ErrorUtilsLike, type RejectionTrackerHost, installGlobalErrorHandler, installRejectionTracker } from '@/telemetry/errorHandler';
import { metricDiagnostics } from '../../modules/metric-diagnostics';
import { openScreen, setTelemetry, track } from '@/telemetry/track';
import { setFloor, setWall } from '@/wall/current';
import type { Language } from '@/copy/locales';
import type { Appearance } from '@/theme/appearance';
import type { UnitSystem } from '@/units/units';

import { type AppServices, createAppServices } from './appServices';

export type PhoneServices = AppServices & {
  signInWithApple(): Promise<SignInResult>;
  appleAvailable(): Promise<boolean>;
  health: HealthAccess;
  /** The iPhone's own step counter's permission (Motion & Fitness), read and asked by the steps call (ADR-271). */
  motion: MotionAccess;
  /**
   * Reads Apple Health with both consents: new scale weigh-ins into the queue (K-402), steps to the server (K-404; sleep and
   * active energy are not read, K-1271). How many weigh-ins were new, and today's steps as Health counts them.
   */
  syncHealth(): Promise<{ weighIns: number; stepsToday: number | null }>;
  /**
   * Apple Health's older weigh-ins, once, when the user asks in Settings (K-616): how many were new, or 'consent' when
   * the two consents are not both given (nothing is read then).
   */
  importHealthWeights(): Promise<number | 'consent'>;
  /** The share card made on this phone (K-612), as a PNG in base64, handed to the share sheet; the app sends it nowhere. */
  shareImage(base64: string): Promise<void>;
  /**
   * The sticker handed to Instagram Stories over the user's photo or video (K-976): 'unavailable' without the Facebook App
   * ID or Instagram on the phone (the screen then opens the share sheet), 'cancelled' when left unfinished.
   */
  shareStory(input: StoryInput): Promise<StoryResult>;
  /**
   * The system's file picker for another app's export (K-609): the chosen file's text, read on the phone; null when none
   * was chosen. The file goes nowhere from here (import/formats.ts reads it).
   */
  importFile: { pick(): Promise<string | null> };
  /**
   * A program document picked and read on this phone (K-1283, ADR-099): from Files (a PDF or an image) or the photo library (a
   * screenshot or a photo), its words with their boxes; null when none was chosen; 'unavailable' on a build without the reader,
   * 'unreadable' for a file it cannot open. The file goes nowhere (import/documentFile.ts).
   */
  readDocument: { pick(from: DocumentSource): Promise<PickedDocument> };
  /** The account's data as a JSON file, handed to the share sheet (K-309). */
  exportData(): Promise<void>;
};

const DATABASE = 'keel.db';

/** By name only (V3): a message can quote a record, and records carry health data. */
const reportProblem = (problem: { name: string }) => console.warn('sync problem:', problem.name);

async function build(): Promise<PhoneServices> {
  const db = await openDatabaseAsync(DATABASE);
  // Write-ahead log: reads do not wait for the queue's writes (the setting expo-sqlite's guide recommends).
  await db.execAsync('PRAGMA journal_mode = WAL;');
  const services = await createAppServices({
    baseUrl: apiBaseUrl(),
    storage: keychainStorage(SecureStore),
    db,
    report: reportProblem,
    kv: Storage,
    locale: Intl.DateTimeFormat().resolvedOptions().locale,
    notifications: deviceNotifications(), // local only: no push token, nothing to a server (K-410)
    alerts: deviceAlerts(), // the rest timer's (K-411)
    healthWrite: healthKitWrite(), // not available in Expo Go (no native module)
    photoFiles: devicePhotoFiles({ report: reportProblem }), // progress photos: a folder on this phone, never uploaded, left out of backups (K-614, K-618, V1)
    photoCache: devicePhotoCache, // a meal photo's leftovers, cleared when the session ends (K-811, V1)
    appleReauth: appleReauthorization(AppleAuthentication, deviceNonce), // Sign in with Apple ended at deletion (K-812)
    build: deviceBuild, // which app on which iOS goes with the counts and error reports (ADR-230)
    fatalFile: deviceFatalFile(), // a fatal error is written here before the app dies (ADR-230 #4)
    screen: openScreen,
    links: configuredLegalLinks(), // without both, nothing is sold and the gate stays open (ADR-057 D3, K-706)
    // Not available in Expo Go or without the SDK key; set up only when first needed (ADR-057 D1). A development build with
    // EXPO_PUBLIC_PAYWALL_PREVIEW=1 shows sample plans instead (preview.ts); a release build never does.
    storeReview: deviceStoreReview, // Apple's rating prompt, after a finish with a new best (K-1254, ADR-095)
    purchases: purchasesFor({ dev: __DEV__, flag: process.env.EXPO_PUBLIC_PAYWALL_PREVIEW, real: () => revenueCatStore({ report: reportProblem }) }),
  });
  // Offline: the kept answers (units, onboarding done) stay; an unknown onboarding state offers to try again.
  if (await services.session.isSignedIn()) services.profile.refresh().catch(() => undefined);
  startAutoSync(services.queue.drainInBackground, deviceTriggers);
  // In front, the rest's two notifications play their tone when the rest's sound is on; nothing else is shown in front (K-1371).
  // Where this build plays the tones itself (K-1449, expo-audio: in silent mode too, over the music), the notification stays quiet
  // in front, so a tone is never heard twice.
  handleInFront(() => services.restSound.current() && !restTone.inApp());
  // The quiet spell starts again from each open, and iOS's answer is read afresh (K-410); for the app's life.
  trackOpens(services.reminders.opened, services.session.isSignedIn, (listener) => {
    const subscription = AppState.addEventListener('change', (state) => state === 'active' && listener());
    return () => subscription.remove();
  });
  // Counting for our own server (ADR-230): the app opened now, and every time it comes to the front, which also sends what waits.
  setTelemetry(services.telemetry);
  setWall(services.wall);
  setFloor(services.floor);
  const opened = () => {
    track('APP_OPENED');
    void services.telemetry.flush();
  };
  opened();
  AppState.addEventListener('change', (state) => state === 'active' && opened());
  // An error nobody caught is reported before React Native's own handler ends the app or shows its red box (ADR-230 #4).
  installGlobalErrorHandler((globalThis as { ErrorUtils?: ErrorUtilsLike }).ErrorUtils, (error, fatal) => services.telemetry.reportError(error, { fatal }));
  // And a promise nobody caught: reported, not fatal (release builds; development keeps React Native's own warning).
  installRejectionTracker((globalThis as { HermesInternal?: RejectionTrackerHost }).HermesInternal, __DEV__, (error) =>
    services.telemetry.reportError(error, { fatal: false }),
  );
  // iOS's own crash and hang reports from earlier runs (MetricKit, K-1434): taken now and on every return to the front.
  const native = () => {
    try {
      services.telemetry.reportNative(metricDiagnostics()?.takePending() ?? []);
    } catch (problem) {
      reportProblem({ name: problem instanceof Error ? problem.name : 'Unknown' });
    }
  };
  native();
  AppState.addEventListener('change', (state) => state === 'active' && native());
  const health = healthKitAccess(); // not available in Expo Go (no native module)
  return {
    ...services,
    signInWithApple: () =>
      signInWithApple({ apple: AppleAuthentication, nonce: deviceNonce, api: services.api, session: services.session, claimPhotos: services.claimPhotos }),
    appleAvailable: () => AppleAuthentication.isAvailableAsync(),
    health,
    motion: motionAccess,
    syncHealth: async () => {
      // Both consents, asked once for the two reads (K-402, K-404).
      const both = await bothHealthConsents(services.consents);
      const consented = async () => both;
      const now = new Date();
      const weighIns = await syncHealthWeights({ health, queue: services.queue, consented, now });
      const healthDays = new Set<string>();
      const fromHealth = await syncActivityDays({ health, api: services.api, kv: Storage, consented, now, daysRead: healthDays });
      // One source per day (K-1275): Apple Health's count, else the phone's own counter; never both. The phone's days reach the
      // engine like Health's, with the health data consent alone (steps are health data under it; Apple Health's is not asked).
      const phoneDays = await phoneStepDays(now);
      if (phoneDays !== null) {
        await syncPhoneStepDays({ api: services.api, kv: Storage, consented: () => services.consents.granted('HEALTH_DATA'), days: phoneDays, skip: healthDays });
      }
      return { weighIns, stepsToday: await stepsOfToday(fromHealth.stepsToday, async () => phoneDays?.[localDay(now)] ?? null, now) };
    },
    importHealthWeights: () =>
      importHealthWeights({
        health,
        queue: services.queue,
        consented: () => bothHealthConsents(services.consents),
        now: new Date(),
      }),
    shareImage: deviceShareImage(services.report, () => shareMessage(appStorePage())),
    shareStory: deviceShareStory(services.report, facebookAppId()),
    importFile: {
      pick: async () => {
        const picked = await File.pickFileAsync();
        return picked.canceled ? null : picked.result.text();
      },
    },
    readDocument: { pick: (from) => pickDocument(from) },
    exportData: () =>
      exportAccount({
        api: services.api,
        saveFile: (name, content) => {
          const file = new File(Paths.cache, name);
          file.write(content);
          return { uri: file.uri, remove: () => file.delete() };
        },
        share: async (uri) => void (await Share.share({ url: uri })),
        now: new Date(),
        report: services.report,
      }),
  };
}

let once: Promise<PhoneServices> | null = null;

type State = { services: PhoneServices; signedIn: boolean };
const Context = createContext<State | null>(null);

export function ServicesProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let unsubscribe = () => {};
    once ??= build();
    once
      .then(async (services) => {
        unsubscribe = services.session.subscribe((signedIn) => setState({ services, signedIn }));
        setState({ services, signedIn: await services.session.isSignedIn() });
      })
      .catch((e: unknown) => {
        once = null; // the error screen's "try again" remounts this provider and builds afresh
        setError(e instanceof Error ? e : new Error(String(e)));
      });
    return () => unsubscribe();
  }, []);

  // Thrown during render so the root layout's ErrorBoundary shows it: without a database or a server address the app
  // cannot work, and a blank screen would hide why.
  if (error !== null) throw error;
  if (state === null) return null;
  return <Context.Provider value={state}>{children}</Context.Provider>;
}

export function useAppServices(): PhoneServices {
  const state = useContext(Context);
  if (state === null) throw new Error('useAppServices outside ServicesProvider');
  return state.services;
}

/** The user's unit system; the screen re-renders when it changes (K-310). */
export function useUnits(): UnitSystem {
  const { units } = useAppServices();
  return useSyncExternalStore(units.subscribe, units.current);
}

/** Whether the rest's sound is on (K-1371); the screen re-renders when it changes. */
export function useRestSound(): boolean {
  const { restSound } = useAppServices();
  return useSyncExternalStore(restSound.subscribe, restSound.current);
}

/** Whether the first rest offers the rest's sound (K-1444): never touched, and not answered yet. */
export function useRestSoundOffer(): boolean {
  const { restSound } = useAppServices();
  return useSyncExternalStore(restSound.subscribe, restSound.offer);
}

/** The rest the timer aims for: recommended, or the user's own value per kind of move (K-1214). */
export function useRestChoice(): RestChoice {
  const { restPreference } = useAppServices();
  return useSyncExternalStore(restPreference.subscribe, restPreference.current);
}

/** Light, Dark or System as chosen in Settings (ADR-070 #3); the root layout themes the app with it. */
export function useAppearance(): Appearance {
  const { appearance } = useAppServices();
  return useSyncExternalStore(appearance.subscribe, appearance.current);
}

/** System, English or Türkçe as chosen in Settings (K-1211). */
export function useLanguage(): Language {
  const { language } = useAppServices();
  return useSyncExternalStore(language.subscribe, language.current);
}

/** Whether the signed-in account has finished onboarding (K-306); the root layout routes on it. */
export function useOnboarding(): OnboardingState {
  const { profile } = useAppServices();
  return useSyncExternalStore(profile.subscribe, profile.current);
}

/** Whether the account meets the paywall before the tabs (K-706); the root layout routes on it. */
export function useSubscriptionGate(): GateState {
  return useGateState(useAppServices().gate);
}

export function useSignedIn(): boolean {
  const state = useContext(Context);
  if (state === null) throw new Error('useSignedIn outside ServicesProvider');
  return state.signedIn;
}
