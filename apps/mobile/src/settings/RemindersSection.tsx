import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Linking, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { ListGroup, ListRow } from '@/components/ListGroup';
import { ProblemText } from '@/components/ProblemText';
import { t } from '@/copy';
import type { NotificationPermission, ReminderSettings } from '@/notifications/reminders';
import { photoWeeksOf } from '@/photos/window';
import { useAppServices } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { openDetail } from './detail';
import { TrialReminderGroup } from './TrialReminderRow';
import { useAction } from './useAction';

/** The check-in morning alone while the server makes no calls (K-992): nothing rings, so it is never shown as on. */
const waitingForCalls = (settings: ReminderSettings) => settings.enabled && settings.only === 'check_in' && settings.noCalls === true;

/** Whether the reminders ring: turned on, allowed by iOS, and not waiting for calls. Settings' contents say it the same way (K-1257). */
export const remindersOn = (settings: ReminderSettings, permission: NotificationPermission | null): boolean =>
  settings.enabled && permission?.granted === true && !waitingForCalls(settings);

/**
 * The reminders (K-410, ADR-036) as one grouped list, all of them in this one place (K-1062): the switch "Reminders" for the four
 * kinds, "Your routine" (the page with the user's own sentence, RoutineEditor), and the free trial's reminder while there is one
 * (TrialReminderGroup, a group of its own under the switch's line, K-1363). The meal reminder (ADR-090 #2, the fourth kind) has its own switch. The line under the switch names the kinds in one line;
 * the words are on the routine page, in front of the sentence. When iOS has said no for good, or the
 * check-in morning is on alone, that line says so instead, with the step that fixes it. "On" is shown only when iOS allows
 * it too: never a switch that does nothing.
 */
export function RemindersSection() {
  const { reminders, walks } = useAppServices();
  const settings = useSyncExternalStore(reminders.subscribe, reminders.current);
  const kept = useSyncExternalStore(walks.subscribe, walks.current).length;
  const { color } = useTheme();
  const { busy, problem, run } = useAction();
  const [permission, setPermission] = useState<NotificationPermission | null>(null);

  // iOS's answer, read on arrival and each time the app comes back to the front — the way back from iOS Settings. An
  // older, slower read never overwrites a newer one; a read that fails leaves what is shown.
  const reads = useRef(0);
  useEffect(() => {
    const read = () => {
      const mine = ++reads.current;
      reminders.permission().then(
        (answer) => mine === reads.current && setPermission(answer),
        () => undefined,
      );
    };
    read();
    const subscription = AppState.addEventListener('change', (state) => state === 'active' && read());
    return () => {
      reads.current += 1; // a read still on its way lands on nothing
      subscription.remove();
    };
  }, [reminders]);

  const turnOn = () =>
    void run(
      async () => {
        const answer = await reminders.turnOn();
        reads.current += 1; // the sheet's answer is the newest
        setPermission(answer);
      },
      {},
      'settings.reminders.failed',
    );
  const turnOff = () => void run(() => reminders.turnOff(), {}, 'settings.reminders.failed');
  const showOnLockScreen = () =>
    void run(
      async () => {
        const answer = await reminders.showOnLockScreen();
        reads.current += 1; // the sheet's answer is the newest
        setPermission(answer);
      },
      {},
      'settings.reminders.failed',
    );

  const waiting = waitingForCalls(settings);
  const on = remindersOn(settings, permission);
  const blocked = permission !== null && !permission.granted && !permission.canAskAgain;

  // What the line under the switch says, and the one step that goes with it. The switch cannot do these two things.
  let footer = t('settings.reminders.kinds');
  let step: { label: string; does: 'turnOn' | 'openSettings' | 'lockScreen' } | null = null;
  if (waiting && permission?.granted === true) {
    footer = t('settings.reminders.noCalls');
    step = { label: t('settings.reminders.turnOnAll'), does: 'turnOn' };
  } else if (blocked) {
    footer = t('settings.reminders.blocked');
    step = { label: t('settings.reminders.openSettings'), does: 'openSettings' };
  } else if (on && settings.only !== undefined) {
    // Turned on from the plan for the check-in morning alone (K-967): said, and the other two a tap away.
    footer = t('settings.reminders.onlyCheckIn');
    step = { label: t('settings.reminders.turnOnAll'), does: 'turnOn' };
  } else if (on && permission?.provisional === true) {
    // Delivered quietly (ADR-120 #7, asked at onboarding's end): said, and the lock screen a tap away (iOS's sheet).
    footer = t('settings.reminders.quiet');
    step = { label: t('settings.reminders.showOnLockScreen'), does: 'lockScreen' };
  }

  // Off (once iOS has answered) with nothing to fix: the two switches that ride on it are not drawn, and one line says what turning it on brings (ADR-094 Ek 9).
  if (permission !== null && !on && step === null) footer = t('settings.reminders.offLine');

  // Built before the JSX: a literal inside a JSX child is read as text by the copy guard (copy-literals.test.ts).
  const stepButton =
    step === null ? null : (
      <Button
        label={step.label}
        variant="text"
        size="sm"
        disabled={busy}
        onPress={step.does === 'openSettings' ? () => void Linking.openSettings() : step.does === 'lockScreen' ? showOnLockScreen : turnOn}
      />
    );
  // The meal reminder (ADR-090 #2, the fourth kind): on with the rest, and off on its own. The evening walk nudge (K-1216, the
  // fifth kind): its own switch, off until the user turns it on. Neither is there while reminders are off (ADR-094 Ek 9).
  const mealRow = on ? (
    <ListRow
      icon="fork.knife"
      label={t('settings.reminders.meals')}
      switch={{ value: settings.mealsOff !== true, onValueChange: (next) => void run(() => reminders.setMeals(next), {}, 'settings.reminders.failed') }}
      disabled={busy}
    />
  ) : null;
  const walkRow = on ? (
    <ListRow
      icon="figure.walk"
      label={t('settings.reminders.walk')}
      switch={{ value: settings.walkOn === true, onValueChange: (next) => void run(() => reminders.setWalk(next), {}, 'settings.reminders.failed') }}
      disabled={busy}
    />
  ) : null;
  // My walks (K-1216), the walks the evening idea can name: with the idea on, or while some are kept, so a person can always see and
  // remove what they typed. The walk page was its only way in, until it left (ADR-286 #4, K-1591).
  const walksRow = kept > 0 || (on && settings.walkOn === true) ? (
    <ListRow
      icon="map"
      label={t('settings.walks.title')}
      value={kept === 0 ? t('settings.walks.none') : t('settings.walks.count', { count: kept })}
      navigates
      onPress={() => openDetail('walks')}
    />
  ) : null;
  // The photo morning (ADR-220 #3): on with the rest, off on its own, like the meal reminder. Not while the check-in morning is on
  // alone: it would not ring, and "Turn on all of them" is the step shown then.
  const photoRow = on && settings.only === undefined ? (
    <ListRow
      icon="camera"
      label={t('settings.reminders.photos')}
      switch={{ value: settings.photosOff !== true, onValueChange: (next) => void run(() => reminders.setPhotos(next), {}, 'settings.reminders.failed') }}
      disabled={busy}
    />
  ) : null;
  return (
    <View style={styles.stack}>
      <ListGroup footer={footer} testID="group-reminders">
        <ListRow
          icon="bell"
          label={t('settings.reminders.title')}
          switch={{ value: on, onValueChange: (next) => (next ? turnOn() : turnOff()) }}
          disabled={busy}
        />
        <ListRow icon="clock" label={t('settings.reminders.routine')} value={settings.cue} navigates onPress={() => openDetail('routine')} />
        {mealRow}
        {photoRow}
        {walkRow}
        {walksRow}
        {/* The gap between progress photos (ADR-220 #2): a photo setting the reminder follows, there whether reminders are on or not. */}
        <ListRow
          icon="photo.on.rectangle"
          label={t('settings.photos.title')}
          value={t('photos.every', { weeks: photoWeeksOf(settings.photoWeeks) })}
          navigates
          onPress={() => openDetail('photos')}
        />
      </ListGroup>
      {stepButton}
      {problem !== null && <ProblemText style={[styles.note, { color: color.text }]}>{problem}</ProblemText>}
      {/* The trial's reminder is a group of its own: the line above is the switch's (K-1363). */}
      <TrialReminderGroup />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: tokens.space.sm },
  note: { fontSize: tokens.type.bodySmall },
});
