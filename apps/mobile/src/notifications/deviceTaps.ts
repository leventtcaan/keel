/**
 * The phone's taps on notifications, from expo-notifications (57.x types: getLastNotificationResponse and
 * clearLastNotificationResponse are the synchronous ones; the Async pair is deprecated). Only the default tap, the notification
 * itself, counts; no action buttons exist.
 */
import * as Notifications from 'expo-notifications';

import type { TapSource } from './openOnTap';

const dataOf = (response: Notifications.NotificationResponse | null | undefined): unknown =>
  response != null && response.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER ? response.notification?.request?.content?.data ?? null : null;

export function deviceTaps(): TapSource {
  return {
    last: () => dataOf(Notifications.getLastNotificationResponse()),
    onTap: (listener) => {
      const subscription = Notifications.addNotificationResponseReceivedListener((response) => listener(dataOf(response)));
      return () => subscription.remove();
    },
    clear: () => Notifications.clearLastNotificationResponse(),
  };
}
