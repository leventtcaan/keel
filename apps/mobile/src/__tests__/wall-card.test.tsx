/** The wall under the rest's clock (K-1551, K-1552, ADR-282): the line and a nod; a line for the next person offered after the nod; nobody types. */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { t } from '@/copy';
import { WallRows } from '@/settings/WallRows';
import { ThemeProvider } from '@/theme/theme';
import { setWall } from '@/wall/current';
import { RestLine } from '@/wall/RestLine';
import type { Card, OwnLine, Wall } from '@/wall/wall';

const CHOICES = {
  patterns: [
    { id: 'it_was', text: 'It was {word}.', takesWord: true },
    { id: 'alone', text: "Came alone. Turns out I'm not.", takesWord: false },
  ],
  words: [
    { id: 'monday', text: 'Monday' },
    { id: 'pigeon', text: 'the pigeon' },
  ],
};
const LINE: Card = { kind: 'line', id: 'a', text: 'Same song, third time.', daysAgo: 2, nodded: false };

function wallWith(card: Card | null, own: OwnLine | null = null, up = own !== null) {
  const listeners = new Set<() => void>();
  const state = { card, own, on: true, up };
  const say = () => listeners.forEach((l) => l());
  const wall = {
    current: () => state.card,
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    isOn: () => state.on,
    own: () => state.own,
    lineUp: () => state.up,
    choices: () => CHOICES,
    open: jest.fn(async () => undefined),
    load: jest.fn(async () => true),
    rest: jest.fn(),
    nod: jest.fn(() => {
      if (state.card?.kind === 'line') state.card = { ...state.card, nodded: true };
      say();
    }),
    hidePerson: jest.fn(async (_id: string) => {
      state.card = null;
      say();
      return 'done' as const;
    }),
    leave: jest.fn(async (_pattern: string, _word: string | undefined) => true),
    takeDown: jest.fn(async () => {
      state.own = null;
      state.up = false;
      say();
      return true;
    }),
    set: jest.fn(async (next: boolean) => {
      state.on = next;
      say();
    }),
    forget: jest.fn(async () => undefined),
  };
  setWall(wall as unknown as Wall);
  return wall;
}
afterEach(() => setWall(null));

const show = (node = <RestLine since={1000} />) => render(<ThemeProvider scheme="light">{node}</ThemeProvider>);
const button = (name: string) => screen.getByRole('button', { name });

test('the rest is told to the wall, and its end', async () => {
  const wall = wallWith(null);
  const { unmount } = await show();
  expect(wall.rest).toHaveBeenCalledWith(1000);
  expect(screen.queryByTestId('wall-card')).toBeNull(); // nothing to show: the rest as it was
  await unmount();
  expect(wall.rest).toHaveBeenLastCalledWith(null);
});

test('no wall (a build or a screen without it) shows nothing', async () => {
  await show();
  expect(screen.queryByTestId('wall-card')).toBeNull();
});

test('a line, how long ago, and one tap to nod; only then a line for the next person is offered', async () => {
  const wall = wallWith(LINE);
  await show();
  expect(screen.getByText('Same song, third time.')).toBeTruthy();
  expect(screen.getByText('Someone left this 2 days ago')).toBeTruthy();
  expect(screen.queryByRole('button', { name: t('wall.leaveNext') })).toBeNull();
  await fireEvent.press(button(t('wall.nodLabel')));
  expect(wall.nod).toHaveBeenCalledWith('a');
  expect(button(t('wall.nodded'))).toBeDisabled();
  expect(button(t('wall.leaveNext'))).toBeTruthy();
});

test('someone who has a line is not asked for one', async () => {
  wallWith({ ...LINE, nodded: true }, { id: 'm', text: 'It was Monday.', pattern: 'it_was', word: 'monday', nods: 1, newNods: 0 });
  await show();
  expect(screen.queryByRole('button', { name: t('wall.leaveNext') })).toBeNull();
  expect(button(t('wall.more'))).toBeTruthy(); // hiding stays reachable while the line shows
});

test('the nods a line got are said with the line', async () => {
  wallWith({ kind: 'nods', count: 3, text: 'It was Monday.' });
  await show();
  expect(screen.getByText('3 people nodded at your line')).toBeTruthy();
  expect(screen.getByText('It was Monday.')).toBeTruthy();
});

test('a line just left is said to be up, in its own words', async () => {
  wallWith({ kind: 'left', text: 'It was the pigeon.' });
  await show();
  expect(screen.getByText('It was the pigeon.')).toBeTruthy();
  expect(screen.getByText(t('wall.left'))).toBeTruthy();
});

// K1 (ADR-284 #6): hiding was of the one line; it is of whoever left it, and the sheet closes once the server did it.
test('whoever left a line can be hidden for good', async () => {
  const wall = wallWith(LINE);
  await show();
  await fireEvent.press(button(t('wall.more')));
  // K-1556: the sheet is about that line, in its words; one's own is not on it.
  expect(within(screen.getByTestId('wall-sheet')).getByText('Same song, third time.')).toBeTruthy();
  expect(screen.queryByTestId('wall-preview')).toBeNull();
  await fireEvent.press(button(t('wall.sheet.hide')));
  expect(wall.hidePerson).toHaveBeenCalledWith('a');
  await waitFor(() => expect(screen.queryByTestId('wall-sheet')).toBeNull());
  expect(screen.queryByTestId('wall-card')).toBeNull();
});

// K-1556: the three dots are about someone else's line; one's own is a quiet second way, and its chooser hides nothing.
test("from someone else's line there is a way to one's own, whose chooser has nothing to hide", async () => {
  wallWith(LINE);
  await show();
  await fireEvent.press(button(t('wall.more')));
  await fireEvent.press(button(t('wall.leave')));
  expect(screen.getByTestId('wall-preview')).toBeTruthy();
  expect(screen.queryByRole('button', { name: t('wall.sheet.hide') })).toBeNull();
});

test('after a nod the offer opens the chooser alone, and the line can still be hidden from its dots', async () => {
  wallWith({ ...LINE, nodded: true });
  await show();
  expect(button(t('wall.more'))).toBeTruthy(); // ADR-282 #6: on every line, for as long as it shows
  await fireEvent.press(button(t('wall.leaveNext')));
  expect(screen.getByTestId('wall-preview')).toBeTruthy();
  expect(screen.queryByRole('button', { name: t('wall.sheet.hide') })).toBeNull();
});

test('while the words are chosen the preview and the actions stay: only the choices scroll, sentences first', async () => {
  wallWith({ kind: 'first' }, { id: 'm', text: 'It was Monday.', pattern: 'it_was', word: 'monday', nods: 0, newNods: 0 });
  await show();
  await fireEvent.press(button(t('wall.leave')));
  expect(screen.queryByTestId('wall-choices')).toBeNull();
  await fireEvent.press(button(t('wall.sheet.choose')));
  const choices = within(screen.getByTestId('wall-choices'));
  expect(choices.queryByTestId('wall-preview')).toBeNull();
  expect(choices.queryByRole('button', { name: t('wall.sheet.another') })).toBeNull();
  expect(choices.queryByRole('button', { name: t('wall.sheet.leave') })).toBeNull();
  const names = choices.getAllByRole('button').map((b) => String(b.props.accessibilityLabel));
  expect(names).toEqual(['It was …', "Came alone. Turns out I'm not.", 'Monday', 'the pigeon', t('wall.sheet.takeDown')]);
});

test("one's line is chosen by tapping: no keyboard, and the preview is the sentence itself", async () => {
  const wall = wallWith({ kind: 'first' });
  await show();
  await fireEvent.press(button(t('wall.leave')));
  expect(screen.queryByRole('search')).toBeNull();
  expect(JSON.stringify(screen.toJSON())).not.toContain('TextInput');
  expect(screen.queryByRole('button', { name: 'the pigeon' })).toBeNull(); // one look, one tap: the words wait behind Choose
  await fireEvent.press(button(t('wall.sheet.choose')));
  await fireEvent.press(button('It was …'));
  await fireEvent.press(button('the pigeon'));
  expect(screen.getByTestId('wall-preview')).toHaveTextContent('It was the pigeon.');
  await fireEvent.press(button(t('wall.sheet.leave')));
  await waitFor(() => expect(wall.leave).toHaveBeenCalledWith('it_was', 'pigeon'));
  await waitFor(() => expect(screen.queryByTestId('wall-sheet')).toBeNull());
});

test('Another deals a different sentence, whole', async () => {
  wallWith({ kind: 'first' });
  await show();
  await fireEvent.press(button(t('wall.leave')));
  const before = screen.getByTestId('wall-preview').props.children as string;
  await fireEvent.press(button(t('wall.sheet.another')));
  const after = screen.getByTestId('wall-preview').props.children as string;
  expect(after).not.toBe(before);
  expect(after).not.toContain('…');
});

test('when the wall cannot be reached the sheet stays and says so', async () => {
  const wall = wallWith({ kind: 'first' });
  wall.leave.mockResolvedValueOnce(false);
  await show();
  await fireEvent.press(button(t('wall.leave')));
  await fireEvent.press(button(t('wall.sheet.leave')));
  expect(await screen.findByText(t('wall.sheet.failed'))).toBeTruthy();
});

describe('Settings', () => {
  test('the switch turns it off, and the own line row goes with it', async () => {
    const wall = wallWith(null, null, true); // K-1556: this phone knows a line is up
    await show(<WallRows />);
    expect(await screen.findByRole('button', { name: t('wall.leave') })).toBeTruthy();
    await fireEvent(screen.getByRole('switch', { name: t('wall.settings.label') }), 'valueChange', false);
    expect(wall.set).toHaveBeenCalledWith(false);
    expect(screen.queryByRole('button', { name: t('wall.leave') })).toBeNull();
    // Off, a line left before can still be taken down.
    await fireEvent.press(button(t('wall.sheet.takeDown')));
    expect(wall.takeDown).toHaveBeenCalled();
    expect(await screen.findByText(t('wall.settings.takenDown'))).toBeTruthy();
  });

  test('off, with no line this phone knows of, there is nothing to take down', async () => {
    wallWith(null);
    await show(<WallRows />);
    await fireEvent(screen.getByRole('switch', { name: t('wall.settings.label') }), 'valueChange', false);
    expect(screen.queryByRole('button', { name: t('wall.sheet.takeDown') })).toBeNull();
  });

  test("one's line with no nod yet shows no zero", async () => {
    wallWith(null, { id: 'm', text: 'It was Monday.', pattern: 'it_was', word: 'monday', nods: 0, newNods: 0 });
    await show(<WallRows />);
    expect(await screen.findByRole('button', { name: `${t('wall.sheet.titleOwn')}, It was Monday.` })).toBeTruthy();
    expect(screen.queryByText('0 nods')).toBeNull();
  });

  test("one's line shows with its nods and can be taken down", async () => {
    const wall = wallWith(null, { id: 'm', text: 'It was Monday.', pattern: 'it_was', word: 'monday', nods: 4, newNods: 0 });
    await show(<WallRows />);
    const row = await screen.findByRole('button', { name: `${t('wall.sheet.titleOwn')}, It was Monday., 4 nods` });
    expect(within(row).getByText(t('wall.sheet.titleOwn'))).toBeTruthy(); // the row says whose line it is (K-1556)
    expect(within(row).getByText('It was Monday.')).toBeTruthy();
    await waitFor(() => expect(row).toBeEnabled());
    await fireEvent.press(row);
    await fireEvent.press(button(t('wall.sheet.takeDown')));
    await waitFor(() => expect(wall.takeDown).toHaveBeenCalled());
  });
});
