/**
 * The app starts, and a session goes by, in a build without `expo-widgets` (an older development build, K-1026's lesson: a native
 * module that threw when loaded crashed the app at launch). Here both packages are ones whose loading throws, as the native module does
 * when it is missing; the session's own code (`SessionLive` and the port) is loaded and used. If anything loads either at the top of a
 * file, in whatever import form, the import fails; if a call is not guarded, it throws. `virtual` so the guard holds wherever the
 * packages are installed.
 */
import { render } from '@testing-library/react-native';

import type { SessionNow } from '@/train/SessionLive';

const mockLoaded = jest.fn();
jest.mock(
  'expo-widgets',
  () => {
    mockLoaded('expo-widgets');
    throw new Error("Cannot find native module 'ExpoWidgets'");
  },
  { virtual: true },
);
jest.mock(
  '@expo/ui/swift-ui',
  () => {
    mockLoaded('@expo/ui/swift-ui');
    throw new Error("Cannot find native view 'ExpoUI'");
  },
  { virtual: true },
);

test('a session is shown, moved and ended, and the screen part of it renders, with neither package loadable', async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { SessionLive } = require('@/train/SessionLive') as typeof import('@/train/SessionLive');
  const now = (phase: SessionNow['phase']): SessionNow => ({ phase, move: 'Bench press', detail: 'Set 1 of 3', count: '1/3', then: '', since: 0, endsAt: 0 });
  expect(mockLoaded).not.toHaveBeenCalled(); // loading the file did not touch them
  const view = await render(<SessionLive now={now('set')} />);
  await view.rerender(<SessionLive now={{ ...now('rest'), since: 1000, endsAt: 121_000 }} />);
  await view.rerender(<SessionLive now={null} />);
  await view.unmount();
  expect(mockLoaded).toHaveBeenCalled(); // they were asked for, once the session was shown, and the failure was swallowed
});
