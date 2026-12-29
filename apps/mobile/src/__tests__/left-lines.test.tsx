/**
 * What a person left for other members (ADR-282, ADR-284) still stands for those on an earlier version, though this one shows nobody's
 * (K-1591, ADR-286 #4). So it can be taken down at any time, as the privacy policy says (#data-wall); who left nothing sees nothing of it.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import type { ApiClient } from '@/api/client';
import { t } from '@/copy';
import { LeftLines } from '@/settings/LeftLines';
import { createLeft } from '@/settings/left';
import { ThemeProvider } from '@/theme/theme';

const LINE = { id: 'l1', text: 'It was Monday.', daysAgo: 3, nodded: false, mine: 'LINE' };
const NOTE = { id: 'n1', text: 'Pushed the door. It said pull.', daysAgo: 1, nodded: false, mine: 'NOTE' };

let own: unknown[] | 'offline' = [];
let down: number | 'offline' = 204;
const GET = jest.fn(async (_path: string) => {
  if (own === 'offline') throw new TypeError('Network request failed');
  return { data: { week: [], items: [], whole: true, notes: [], own }, response: new Response(null, { status: 200 }) };
});
const DELETE = jest.fn(async (_path: string, _init?: unknown) => {
  if (down === 'offline') throw new TypeError('Network request failed');
  return { response: new Response(null, { status: down }) };
});
const kept = new Map<string, string>();
const kv = {
  getItemAsync: async (key: string) => kept.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void kept.set(key, value),
  removeItemAsync: async (key: string) => void kept.delete(key),
};
const left = createLeft({ api: { GET, DELETE } as unknown as ApiClient, kv });
const mockServices = { left };
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));
const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});

beforeEach(() => {
  jest.clearAllMocks();
  own = [LINE, NOTE];
  down = 204;
  kept.clear();
});
async function show() {
  await render(
    <ThemeProvider scheme="light">
      <LeftLines />
    </ThemeProvider>,
  );
  await act(async () => {});
}
const named = (text: string) => `${t('settings.left.takeDown')}, ${text}`;
const row = (text: string) => screen.queryByRole('button', { name: named(text) });
const take = async (text: string) => {
  await fireEvent.press(screen.getByRole('button', { name: named(text) }));
  await act(async () => {});
};

test('who left nothing sees nothing', async () => {
  own = [];
  await show();
  expect(GET).toHaveBeenCalledTimes(1);
  expect(screen.toJSON()).toBeNull();
});

test('what one left is there in its own words, and each is taken down by its own id', async () => {
  await show();
  expect(row(LINE.text)).toBeOnTheScreen();
  expect(row(NOTE.text)).toBeOnTheScreen();
  expect(screen.getByText(t('settings.left.note'))).toBeOnTheScreen();
  await take(LINE.text);
  expect(DELETE.mock.calls).toEqual([['/v1/wall/lines/{lineId}', { params: { path: { lineId: 'l1' } } }]]);
  expect(row(LINE.text)).toBeNull();
  expect(row(NOTE.text)).toBeOnTheScreen();
  await take(NOTE.text);
  expect(DELETE).toHaveBeenLastCalledWith('/v1/wall/notes/{noteId}', { params: { path: { noteId: 'n1' } } });
  expect(screen.queryAllByRole('button')).toEqual([]);
});

test('taken down is said, on the screen and aloud', async () => {
  own = [LINE];
  await show();
  await take(LINE.text);
  expect(screen.getByText(t('settings.left.takenDown'))).toBeOnTheScreen();
  expect(said).toHaveBeenCalledWith(t('settings.left.takenDown'));
});

test.each(['offline', 500] as const)('the server not told (%s): it is not said to be down, and can be tried again', async (answer) => {
  down = answer;
  await show();
  await take(LINE.text);
  expect(screen.queryByText(t('settings.left.takenDown'))).toBeNull();
  expect(screen.getByText(t('settings.left.failed'))).toBeOnTheScreen();
  down = 204;
  await take(LINE.text);
  expect(screen.queryByText(t('settings.left.failed'))).toBeNull();
  expect(row(LINE.text)).toBeNull();
});

test('two taps at once take it down once', async () => {
  await show();
  const button = screen.getByRole('button', { name: named(LINE.text) });
  const overlapNote = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    await act(async () => {
      void fireEvent.press(button);
      void fireEvent.press(button);
    });
  } finally {
    overlapNote.mockRestore();
  }
  expect(DELETE).toHaveBeenCalledTimes(1);
});

test('no connection: nothing is claimed either way', async () => {
  own = 'offline';
  await show();
  expect(screen.toJSON()).toBeNull();
});

describe('turned off in an earlier version: the server is still asked for nothing (the privacy policy)', () => {
  test('a line this phone knows of can be taken down all the same', async () => {
    kept.set('wall.on', 'off').set('wall.own', 'up');
    await show();
    expect(GET).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: t('settings.left.takeDown') }));
    await act(async () => {});
    expect(DELETE.mock.calls).toEqual([['/v1/wall/line']]);
    expect(screen.getByText(t('settings.left.takenDown'))).toBeOnTheScreen();
    expect(kept.has('wall.own')).toBe(false);
  });

  test('with none it knows of, there is nothing to take down', async () => {
    kept.set('wall.on', 'off');
    await show();
    expect(GET).not.toHaveBeenCalled();
    expect(screen.toJSON()).toBeNull();
  });
});

test("sign-out: the next person's phone knows nothing of it", async () => {
  kept.set('wall.on', 'off').set('wall.own', 'up');
  await left.forget();
  expect([...kept.keys()]).toEqual([]);
});
