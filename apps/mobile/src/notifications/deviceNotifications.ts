/**
 * The phone's notifications (K-410, ADR-036): expo-notifications behind NotificationAccess. Local notifications only —
 * no push token is asked for, nothing reaches a server — so they work in Expo Go on iOS as in a device build
 * (docs.expo.dev v57: only remote push is missing from Expo Go, and that on Android).
 */
import * as Notifications from 'expo-notifications';

import type { Reminder } from './plan';
import { CARDIO_ID } from '@/train/cardioClock';
import { type AlertAccess, REST_ID, REST_SOON_ID } from '@/train/restAlert';

import type { NotificationAccess, NotificationPermission } from './reminders';

/** The reminders' own identifiers: clearing them leaves every other notification (the rest timer's, K-411) alone. */
const PREFIX = 'reminder:';

async function clearReminders(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const { identifier } of scheduled) {
    if (identifier.startsWith(PREFIX)) await Notifications.cancelScheduledNotificationAsync(identifier);
  }
}

// Provisional (ADR-120 #7) is not `granted` in expo's answer (the 57.x docs check `ios.status === PROVISIONAL` beside it), but the
// reminders do arrive, quietly: allowed, and said to be quiet.
const answer = ({ granted, canAskAgain, ios }: Notifications.NotificationPermissionsStatus): NotificationPermission => {
  const provisional = ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
  // Sounds turned off for the app in iOS Settings (K-1371): the rest's tones cannot play, whatever else is allowed.
  const silent = ios?.allowsSound === false;
  return { granted: granted || provisional, canAskAgain, ...(provisional ? { provisional: true } : {}), ...(silent ? { sound: false } : {}) };
};

// The installed 57.x types (Notifications.types.d.ts): WEEKLY counts weekday 1 = Sunday, as the plan does; DATE fires once.
function triggerOf(when: Reminder['when']): Notifications.NotificationTriggerInput {
  return 'at' in when
    ? { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when.at }
    : { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: when.weekday, hour: when.hour, minute: when.minute };
}

export function deviceNotifications(): NotificationAccess {
  return {
    permission: async () => answer(await Notifications.getPermissionsAsync()),
    // Alerts and sound; no badge — a red count on the icon is a nagging number (U7).
    request: async (options) =>
      answer(await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false, ...(options?.provisional === true ? { allowProvisional: true } : {}) } })),
    replace: async (reminders) => {
      // The reminders first, then the plan: a slot that left it (a training day dropped) leaves the phone too.
      await clearReminders();
      for (const reminder of reminders) {
        await Notifications.scheduleNotificationAsync({
          identifier: `${PREFIX}${reminder.id}`,
          // `opens` rides as the notification's data: a tap reads it (openOnTap.ts).
          content: { title: reminder.title, body: reminder.body, ...(reminder.opens === undefined ? {} : { data: { opens: reminder.opens } }) },
          trigger: triggerOf(reminder.when),
        });
      }
    },
    clear: clearReminders,
  };
}

/** One notification at a moment under the caller's id — the rest timer's (K-411); not a reminder, so never cleared with them. */
export function deviceAlerts(): AlertAccess {
  return {
    permission: async () => answer(await Notifications.getPermissionsAsync()),
    alertAt: async (id, at, title, body, sound) => {
      await Notifications.scheduleNotificationAsync({ identifier: id, content: { title, body, ...(sound === undefined ? {} : { sound }) }, trigger: triggerOf({ at }) });
    },
    cancel: async (id) => {
      await Notifications.cancelScheduledNotificationAsync(id);
      // A rest's notification already shown leaves the list with its rest (K-1371); any other one shown stays where iOS put it.
      if (REST_IDS.includes(id) || id === CARDIO_ID) await Notifications.dismissNotificationAsync(id);
    },
  };
}

const REST_IDS = [REST_ID, REST_SOON_ID];

/**
 * What a notification does while the app is in front (K-1371, ADR-170 #2): the rest's two, with the rest's sound on, play their tone
 * and show nothing (the screen's timer is there); every other notification, and the rest's with the sound off, is not shown in front,
 * as with no handler at all. The answer is iOS's UNNotificationPresentationOptions (expo-notifications 57.x types).
 */
export function presentInFront(id: string, soundOn: boolean): Notifications.NotificationBehavior {
  // The cardio's goal (K-1442): the screen may be open on the bike, its clock counting; the goal is said there too, with a sound.
  if (id === CARDIO_ID) return { shouldPlaySound: true, shouldShowBanner: true, shouldShowList: true, shouldSetBadge: false };
  return { shouldPlaySound: soundOn && REST_IDS.includes(id), shouldShowBanner: false, shouldShowList: false, shouldSetBadge: false };
}

/** Installs the handler once the services are there; `soundOn` is read when each notification comes, so a change in Settings counts at once. */
export function handleInFront(soundOn: () => boolean): void {
  Notifications.setNotificationHandler({ handleNotification: async (notification) => presentInFront(notification.request.identifier, soundOn()) });
}
