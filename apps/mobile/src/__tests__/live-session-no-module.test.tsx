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

const now = (phase: SessionNow['phase']): SessionNow => ({ phase, move: 'Bench press', detail: 'Set 1 of 3', count: '1/3', then: '', since: 0, endsAt: 0, canDone: true, canRest: false, doneKey: 'k' });

beforeEach(() => mockLoaded.mockClear());

test('a binary without the native half: a session goes by on the screen and neither package is ever loaded', async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { SessionLive } = require('@/train/SessionLive') as typeof import('@/train/SessionLive');
  expect(mockLoaded).not.toHaveBeenCalled(); // loading the file did not touch them
  // The real question to the binary: the test environment has no ExpoWidgets.
  const view = await render(<SessionLive now={now('set')} />);
  await view.rerender(<SessionLive now={{ ...now('rest'), since: 1000, endsAt: 121_000 }} />);
  await view.rerender(<SessionLive now={null} />);
  await view.unmount();
  expect(mockLoaded).not.toHaveBeenCalled();
});

test('a binary that says it has it but whose packages fail to load: they are asked for once shown, and the failure is swallowed', () => {
  jest.doMock('@/widgets/nativeWidgets', () => ({ hasNativeWidgets: () => true }));
  let port!: typeof import('@/train/liveSession').liveSession;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    port = (require('@/train/liveSession') as typeof import('@/train/liveSession')).liveSession;
  });
  const colors = { ground: '#000000', ink: '#000000', muted: '#000000', action: '#000000', progress: '#000000' };
  const props = { ...now('rest'), since: 1000, endsAt: 121_000, restWord: 'Rest', stale: 'Open', interactive: true, doneWord: 'Done', skipWord: 'Skip', moreWord: '+15', logWord: 'Log', light: colors, dark: colors };
  expect(() => port.show(props)).not.toThrow();
  expect(() => port.show({ ...props, endsAt: 136_000 })).not.toThrow();
  expect(() => port.stop()).not.toThrow();
  expect(mockLoaded).toHaveBeenCalled();
});
