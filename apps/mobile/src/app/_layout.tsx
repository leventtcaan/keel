import { useFonts } from 'expo-font';
import { ErrorBoundary as RouterErrorBoundary, type ErrorBoundaryProps } from 'expo-router';
import { Stack } from 'expo-router/stack';
import * as SplashScreen from 'expo-splash-screen';
import { type ComponentProps, Fragment, type ReactNode, useEffect, useSyncExternalStore } from 'react';
import { Appearance, StyleSheet, View } from 'react-native';

import { activeLocale, subscribeLocale } from '@/copy/locales';
import { GuideProvider } from '@/guide/GuideProvider';
import { useOpenOnTap } from '@/notifications/useOpenOnTap';
import { overSheetHeader } from '@/navigation/overSheet';
import { previousScreenName, pushedScreen } from '@/navigation/pushed';
import { SavedBanner, SavedProvider } from '@/saved/saved';
import { ProgramChangesListener } from '@/train/ProgramChangesListener';
import { reportCaught } from '@/telemetry/track';
import { useScreenTemplate } from '@/telemetry/useScreenTemplate';
import { ServicesProvider, useAppServices, useAppearance, useOnboarding, useSignedIn } from '@/services/ServicesProvider';
import { fontAssets } from '@/theme/fonts';
import { ThemeProvider, useTheme } from '@/theme/theme';

// Keep the splash up until the heading font is ready and the services have opened (database, keychain), so titles
// never flash in the fallback face and no blank screen shows while the session is read.
void SplashScreen.preventAutoHideAsync();

// A failure while starting (no database, no server address) is shown with a way to try again, not a crash.
// The router's own error screen, with one more thing: the error that brought it up is reported, fatal (ADR-230 #4).
export function ErrorBoundary(props: ErrorBoundaryProps) {
  useEffect(() => reportCaught(props.error), [props.error]);
  return <RouterErrorBoundary {...props} />;
}

// The tabs always sit under a screen a link opens straight (keel://settings); without an anchor it would be the only
// screen, with no tab bar and nothing to go back to.
export const unstable_settings = { anchor: '(tabs)' };

// Root stack: the tabs, and the "+" sheet over whichever tab opened it (K-953). The tabs themselves are in
// (tabs)/_layout.tsx; the app opens on the first one, This week. Signed out, it opens on welcome (K-1588): when the
// session ends (sign-out, a refused refresh) the guarded screens leave the history and welcome takes their place.
// Signed in without a profile, the only screens are onboarding's (K-306); not known yet, the one that asks the server.
// Onboarded, the tabs: the paywall is a screen like any other, opened by a tap and closed again, never by itself (ADR-091 #1 and
// Ek 7 #1, K-1202, K-1255; it was the only screen of an account that never subscribed, K-706, ADR-058 › 107).
type ScreenOptions = ComponentProps<typeof Stack.Screen>['options'];
type PushedOptions = Extract<ScreenOptions, (...args: never[]) => unknown>;

function AppStack() {
  const { color } = useTheme();
  const signedIn = useSignedIn();
  const onboarding = useOnboarding();
  // A pushed screen has the system header with its back button, named for the screen before it (ADR-070 Ek 2 #4).
  // Over a sheet (the call and the ledger from the coach) iOS shows it as a sheet with no back button: it has Close (K-1557).
  const pushed: PushedOptions = ({ route, navigation }) => {
    const state = navigation.getState();
    return { ...pushedScreen(color, previousScreenName(state, route.key)), ...overSheetHeader(state, route.key) };
  };
  // A tap on a reminder opens what it is about (K-1278): the meal reminder, meal logging on its slot; only once the tabs are there.
  useOpenOnTap(signedIn && onboarding === 'done');
  // The open route's template, for an error report (ADR-230 #4): never its parameters.
  useScreenTemplate();
  // Mounted only once the services are ready (ServicesProvider renders nothing before).
  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.background } }}>
      <Stack.Protected guard={signedIn && onboarding === 'done'}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="today-change" options={{ presentation: 'formSheet', sheetAllowedDetents: 'fitToContents', sheetGrabberVisible: true }} />
        <Stack.Screen name="add-day" options={{ presentation: 'formSheet', sheetAllowedDetents: 'fitToContents', sheetGrabberVisible: true }} />
        <Stack.Screen name="check-in-day" options={{ presentation: 'formSheet', sheetAllowedDetents: 'fitToContents', sheetGrabberVisible: true }} />
        <Stack.Screen name="cardio-log" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.9], sheetGrabberVisible: true }} />
        <Stack.Screen name="swap" options={{ presentation: 'modal' }} />
        <Stack.Screen name="edit-program" options={pushed} />
        <Stack.Screen name="program-document" options={pushed} />
        <Stack.Screen name="program-import" options={pushed} />
        <Stack.Screen name="weigh-ins" options={pushed} />
        <Stack.Screen name="build-program" options={pushed} />
        <Stack.Screen name="settings" options={pushed} />
        <Stack.Screen name="settings-detail" options={pushed} />
        <Stack.Screen name="settings-section" options={pushed} />
        <Stack.Screen name="feedback" options={pushed} />
        <Stack.Screen name="walk" options={pushed} />
        <Stack.Screen name="weigh-in" options={{ presentation: 'modal' }} />
        <Stack.Screen name="waist" options={pushed} />
        <Stack.Screen name="meal" options={{ presentation: 'modal' }} />
        <Stack.Screen name="workout" />
        <Stack.Screen name="workout-end" />
        <Stack.Screen name="exercise-history" options={pushed} />
        <Stack.Screen name="exercise" options={pushed} />
        <Stack.Screen name="workout-edit" options={pushed} />
        <Stack.Screen name="session-summary" options={pushed} />
        <Stack.Screen name="weekly-update" options={pushed} />
        <Stack.Screen name="strength" options={pushed} />
        <Stack.Screen name="check-in" options={pushed} />
        <Stack.Screen name="call" options={pushed} />
        <Stack.Screen name="ledger" options={pushed} />
        {/* Everyone's lines (ADR-284): only past onboarding, as the rest of the app. */}
        <Stack.Screen name="floor" options={pushed} />
        <Stack.Screen name="state" options={pushed} />
        {/* Coming back after a gap (K-981): over the tabs, answered rather than swiped away. */}
        <Stack.Screen name="return" options={{ gestureEnabled: false }} />
        {/* The recap from This week's short-gap card (K-1502, ADR-278 #1): a swipe leaves it, as "Start from today" does. */}
        <Stack.Screen name="recap" />
        {/* Full screen (K-1055): the camera and its controls are the whole screen; Close is a button, not a swipe down. */}
        <Stack.Screen name="photo-capture" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
        <Stack.Screen name="compare" />
        <Stack.Screen name="share" options={pushed} />
        <Stack.Screen name="import" options={pushed} />
        <Stack.Screen name="paywall" options={{ presentation: 'modal' }} />
        {/* The conversational coach (ADR-092): opened from a call's starter questions. */}
        <Stack.Screen name="coach" options={{ presentation: 'modal' }} />
      </Stack.Protected>
      {/* Signed out (K-1588): welcome is the first, then the questions (they come before the account) or the sign-in alone. */}
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="welcome" />
        <Stack.Screen name="account" />
      </Stack.Protected>
      {/* Not finished, or finished up to the plan before the app was closed (K-967: resumed on the plan). */}
      <Stack.Protected guard={!signedIn || onboarding === 'needed' || onboarding === 'resume'}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && onboarding === 'unknown'}>
        <Stack.Screen name="checking" />
      </Stack.Protected>
      {/* The welcome before K-1588 and its example calls: nothing opens them, a link neither, until K-1591 deletes them. */}
      <Stack.Protected guard={false}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="demo-call" options={{ presentation: 'modal' }} />
      </Stack.Protected>
    </Stack>
  );
}

/**
 * The person's appearance choice, once the services can read it (ADR-070 #3). iOS is told the same, so its own parts
 * (status bar, tab bar, sheets, keyboard) match the page; 'unspecified' lets it follow the phone again.
 */
function ChosenTheme({ children }: { children: ReactNode }) {
  const appearance = useAppearance();
  useEffect(() => {
    Appearance.setColorScheme(appearance === 'system' ? 'unspecified' : appearance);
  }, [appearance]);
  // A new language draws every screen again: the stack under Settings holds text already drawn in the old one (K-1211).
  const locale = useSyncExternalStore(subscribeLocale, activeLocale);
  return (
    <ThemeProvider appearance={appearance}>
      <Fragment key={locale}>{children}</Fragment>
    </ThemeProvider>
  );
}

/** The first-use guide (K-1065) is held above the stack, so Settings can ask for it and This week, under it, draws it. */
function GuideHost({ children }: { children: ReactNode }) {
  const { guide } = useAppServices();
  return <GuideProvider mark={guide}>{children}</GuideProvider>;
}

export default function RootLayout() {
  const [loaded, error] = useFonts(fontAssets);
  const ready = loaded || error !== null;

  if (error !== null) {
    // Not fatal: text falls back to the system face. Surfaced in development so a broken asset is noticed.
    console.warn('Heading font failed to load; using the system font.', error.message);
  }
  if (!ready) return null;

  // The outer theme (the phone's own, the default) serves what shows before the services open: the start-up error screen.
  return (
    <ThemeProvider>
      <ServicesProvider>
        <ChosenTheme>
          {/* The one confirmation of a save (weigh-in, cardio, meal) lives over the whole app, so it is on any tab. */}
          <SavedProvider>
            <GuideHost>
              <View style={styles.root}>
                <AppStack />
                <ProgramChangesListener />
                <SavedBanner />
              </View>
            </GuideHost>
          </SavedProvider>
        </ChosenTheme>
      </ServicesProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
