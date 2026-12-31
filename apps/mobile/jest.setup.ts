// Jest setup (K-1065): the native animation runtime is not there under Jest; src/__tests__/support/reanimatedShim.tsx stands in
// for the app's one door to react-native-reanimated (src/motion/reanimated.ts), and worklets run on the one thread.
jest.mock('@/motion/reanimated', () => require('./src/__tests__/support/reanimatedShim'));
// The bar a number pad carries (InputAccessoryView) is not part of the screen: iOS draws it with the keyboard. Under Jest it is
// left out, so a screen's own "Done" is found by its text; the keyboard's tests turn it on (globalThis.__showKeyboardAccessory).
jest.mock('react-native/Libraries/Components/TextInput/InputAccessoryView', () => ({
  __esModule: true,
  default: ({ children }: { children: unknown }) => ((globalThis as { __showKeyboardAccessory?: boolean }).__showKeyboardAccessory === true ? children : null),
}));
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (run: (...args: unknown[]) => void, ...args: unknown[]) => run(...args),
}));
// The phone's notifications (K-1278): the root layout follows taps on reminders (useOpenOnTap); under Jest no tap exists. The tests of
// the notifications themselves mock the library with what they check (device-notifications.test.ts, meal-reminder-opens.test.ts).
jest.mock('expo-notifications', () => ({
  ...jest.requireActual('expo-notifications'),
  getLastNotificationResponse: () => null,
  clearLastNotificationResponse: () => undefined,
  addNotificationResponseReceivedListener: () => ({ remove: () => undefined }),
}));
// react-native's index gives each name through a getter that requires its file on every read. On the phone that costs nothing; under Jest
// each read resolves the module again, and a page of texts reads thousands. The first answer is kept (K-1591). Nothing is read here, so a
// test's own mock of one of those files is still what its first read finds.
const reactNative = jest.requireActual<object>('react-native');
for (const [name, { get, enumerable }] of Object.entries(Object.getOwnPropertyDescriptors(reactNative))) {
  if (get === undefined) continue;
  Object.defineProperty(reactNative, name, {
    configurable: true,
    enumerable,
    get() {
      const value: unknown = get.call(reactNative);
      Object.defineProperty(reactNative, name, { configurable: true, enumerable, writable: true, value });
      return value;
    },
  });
}
