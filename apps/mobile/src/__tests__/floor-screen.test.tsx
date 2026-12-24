/**
 * The floor's screen, its card on Train and the finish note after a workout (K-1563, ADR-284): the week's three with their nods, no
 * count anywhere else, a plain end; empty, only one's own, loading, offline, off; hiding a person said before and after; a note shared
 * only by the tap on Share.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import FloorScreen from '@/app/floor';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { setActiveLocale } from '@/copy/locales';
import { ThemeProvider } from '@/theme/theme';
import { setFloor, setWall } from '@/wall/current';
import { FinishNote } from '@/wall/FinishNote';
import type { Floor } from '@/wall/floor';
import { FloorCard } from '@/wall/FloorCard';
import type { Hidden, OwnLine, Wall } from '@/wall/wall';

type View = components['schemas']['Floor'];
type Item = components['schemas']['FloorItem'];

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a) },
  useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]),
}));
const mockTrack = jest.fn();
jest.mock('@/telemetry/track', () => ({ track: (name: string) => mockTrack(name) }));

const NOTES = [
  { id: 'bar_stays', text: 'Done for today. The bar stays.' },
  { id: 'door', text: 'Pushed the door. It said pull.' },
];
const item = (id: string, more: Partial<Item> = {}): Item => ({ id, text: `Line ${id}.`, daysAgo: 1, nodded: false, ...more });
const floorOf = (more: Partial<View> = {}): View => ({ week: [], items: [], whole: true, own: [], notes: NOTES, ...more });

function world({ view, failed = false, on = true, own = null }: { view: View | null; failed?: boolean; on?: boolean; own?: OwnLine | null }) {
  const listeners = new Set<() => void>();
  const state = { view, failed };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };
  const floor = {
    subscribe,
    current: () => state.view,
    failed: () => state.failed,
    read: jest.fn(async () => !state.failed),
    freshen: jest.fn(async () => undefined),
    nod: jest.fn(),
    share: jest.fn(async (note: string): Promise<string | null> => note),
    takeDown: jest.fn(async (_item: Item) => true),
    forget: jest.fn(),
  };
  const choices = { patterns: [{ id: 'alone', text: "Came alone. Turns out I'm not.", takesWord: false }], words: [] };
  const wall = { subscribe, isOn: () => on, own: () => own, choices: () => choices, load: jest.fn(async () => true), hidePerson: jest.fn(async (_id: string): Promise<Hidden> => 'done'), leave: jest.fn(async () => true) };
  setFloor(floor as unknown as Floor);
  setWall(wall as unknown as Wall);
  return {
    floor, wall,
    set: (next: Partial<typeof state>) =>
      act(async () => {
        Object.assign(state, next);
        listeners.forEach((l) => l());
      }),
  };
}
let said: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
});
afterEach(() => {
  setFloor(null);
  setWall(null);
  setActiveLocale('en');
});

const show = (node = <FloorScreen />) => render(<ThemeProvider scheme="light">{node}</ThemeProvider>);
const button = (name: string) => screen.getByRole('button', { name });
const TOP = [item('w1', { nods: 4 }), item('w2', { nods: 3, mine: 'LINE' }), item('w3', { nods: 2, nodded: true })];

describe('the floor', () => {
  test("the week's three say how many nodded; nothing under them does", async () => {
    world({ view: floorOf({ week: TOP, items: [item('a', { daysAgo: 0 }), item('b', { mine: 'NOTE', nods: 7, daysAgo: 3 })] }) });
    await show();
    const week = within(screen.getByTestId('floor-week'));
    expect(week.getByText(t('floor.week'))).toBeTruthy();
    expect(week.getByText('4 nods · Yesterday')).toBeTruthy();
    expect(week.getByText('Yours · 3 nods · Yesterday')).toBeTruthy();
    const below = screen.getAllByTestId('floor-note');
    expect(below).toHaveLength(2);
    expect(within(below[0]!).getByText('Today')).toBeTruthy();
    expect(within(below[1]!).getByText('Yours · 3 days ago')).toBeTruthy(); // its nods are in its own sheet, for its owner
    expect(screen.getByText("That's everyone.")).toBeTruthy();
    expect(mockTrack).toHaveBeenCalledWith('FLOOR_VIEWED');
    expect(mockTrack).toHaveBeenCalledTimes(1);
  });

  test("nobody is told a place: no number stands beside a line but the three's nods and the days", async () => {
    world({ view: floorOf({ week: TOP, items: [item('a')] }) });
    await show();
    const withNumbers = screen.getAllByText(/\d/).map((node) => String(node.props.children)).filter((words) => !words.startsWith('Line '));
    expect(withNumbers).toEqual(['4 nods · Yesterday', 'Yours · 3 nods · Yesterday', '2 nods · Yesterday']);
  });

  test('with no week yet there is no heading for one, and none over the list', async () => {
    world({ view: floorOf({ items: [item('a')] }) });
    await show();
    expect(screen.queryByText(t('floor.week'))).toBeNull();
    expect(screen.queryByText(t('floor.rest'))).toBeNull();
  });

  test('"everyone" is said only when it is', async () => {
    world({ view: floorOf({ items: [item('a')], whole: false }) });
    await show();
    expect(screen.queryByText(t('floor.end'))).toBeNull();
    expect(screen.getByText(t('floor.endMore'))).toBeTruthy();
  });

  test('a nod names its line to VoiceOver; there is none at one\'s own', async () => {
    const { floor } = world({ view: floorOf({ items: [item('a'), item('m', { mine: 'NOTE', nods: 0 })] }) });
    await show();
    await fireEvent.press(button('Nod at: Line a.'));
    expect(floor.nod).toHaveBeenCalledWith('a');
    expect(screen.queryByRole('button', { name: 'Nod at: Line m.' })).toBeNull();
  });

  test('the way to leave a line is above the lines, not under fifty of them', async () => {
    world({ view: floorOf({ week: TOP.filter((i) => i.mine === undefined), items: [item('a')] }) });
    await show();
    const order = [t('floor.intro'), t('wall.leave'), t('floor.week')];
    expect(screen.getAllByText(/./).map((node) => String(node.props.children)).filter((words) => order.includes(words))).toEqual(order);
    expect(screen.getAllByRole('button', { name: t('wall.leave') })).toHaveLength(1);
  });

  test("the dots are about that person only: the screen has its own way to leave a line", async () => {
    world({ view: floorOf({ items: [item('a')] }) });
    await show();
    await fireEvent.press(button('More about: Line a.'));
    expect(within(screen.getByTestId('wall-sheet')).queryByRole('button', { name: t('wall.leave') })).toBeNull();
  });

  test('a new line on top turns none of the notes under it', async () => {
    const turn = (index: number) => StyleSheet.flatten(screen.getAllByTestId('floor-note')[index]!.props.style).transform;
    const { set } = world({ view: floorOf({ items: [item('a'), item('b')] }) });
    await show();
    const [a, b] = [turn(0), turn(1)];
    expect(a).not.toEqual(b);
    await set({ view: floorOf({ items: [item('new', { daysAgo: 0 }), item('a'), item('b')] }) });
    expect([turn(1), turn(2)]).toEqual([a, b]);
  });

  test('empty, it says so and offers a line', async () => {
    world({ view: floorOf() });
    await show();
    expect(screen.getByText(t('floor.empty'))).toBeTruthy();
    expect(screen.queryByText(t('floor.end'))).toBeNull();
    await fireEvent.press(button(t('wall.leave')));
    expect(screen.getByTestId('wall-preview')).toBeTruthy();
  });

  test("with only one's own it does not say everyone, and asks for no second line", async () => {
    world({ view: floorOf({ items: [item('m', { mine: 'LINE', nods: 0 })] }) });
    await show();
    expect(screen.getByText(t('floor.onlyMine'))).toBeTruthy();
    expect(screen.queryByText(t('floor.end'))).toBeNull();
    expect(screen.queryByRole('button', { name: t('wall.leave') })).toBeNull();
  });

  test('loading, then offline with a way to try again', async () => {
    const { floor, set } = world({ view: null });
    await show();
    expect(screen.getByLabelText(t('floor.loading'))).toBeTruthy();
    await set({ failed: true });
    expect(screen.getByText(t('floor.failed'))).toBeTruthy();
    expect(said).toHaveBeenCalledWith(t('floor.failed'));
    floor.read.mockClear();
    await fireEvent.press(button(t('floor.retry')));
    expect(floor.read).toHaveBeenCalledTimes(1);
  });

  test('what was read before stays when a refresh fails, and says it may be old', async () => {
    world({ view: floorOf({ items: [item('a')] }), failed: true });
    await show();
    expect(screen.getByText('Line a.')).toBeTruthy();
    expect(screen.getByText(t('floor.stale'))).toBeTruthy();
  });

  test('turned off, nothing is read and where the switch is is said', async () => {
    const { floor, wall } = world({ view: floorOf({ items: [item('a')] }), on: false });
    await show();
    expect(screen.getByText(t('floor.off'))).toBeTruthy();
    await fireEvent.press(button(t('floor.toSettings')));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings-detail', params: { part: 'rest' } });
    expect(screen.queryByText('Line a.')).toBeNull();
    expect(floor.read).not.toHaveBeenCalled();
    expect(wall.load).not.toHaveBeenCalled();
    expect(mockTrack).not.toHaveBeenCalled();
  });

  test('hiding a person says what it does first, and that it is done after', async () => {
    const { wall } = world({ view: floorOf({ items: [item('a')] }) });
    await show();
    await fireEvent.press(button('More about: Line a.'));
    expect(screen.getByText(t('wall.sheet.hideBody'))).toBeTruthy();
    expect(wall.hidePerson).not.toHaveBeenCalled();
    await fireEvent.press(button("Don't show me this person"));
    expect(wall.hidePerson).toHaveBeenCalledWith('a');
    await waitFor(() => expect(screen.queryByTestId('wall-sheet')).toBeNull());
    expect(said).toHaveBeenCalledWith(t('wall.sheet.hidden'));
  });

  test.each([
    ['gone', 'wall.sheet.gone'],
    ['failed', 'wall.sheet.failed'],
  ] as const)('a hiding that was %s is not said as done', async (answer, key) => {
    const { wall } = world({ view: floorOf({ items: [item('a')] }) });
    wall.hidePerson.mockResolvedValue(answer);
    await show();
    await fireEvent.press(button('More about: Line a.'));
    await fireEvent.press(button(t('wall.sheet.hide')));
    expect(await screen.findByText(t(key))).toBeTruthy();
    expect(said).not.toHaveBeenCalledWith(t('wall.sheet.hidden'));
  });

  test("one's own note tells its owner its nods and is taken down from its dots", async () => {
    const note = item('m', { mine: 'NOTE', nods: 7 });
    const { floor } = world({ view: floorOf({ items: [note] }) });
    await show();
    await fireEvent.press(button('More about: Line m.'));
    const sheet = within(screen.getByTestId('floor-own-sheet'));
    expect(sheet.getByText('7 nods')).toBeTruthy();
    expect(sheet.getByText(t('floor.own.week'))).toBeTruthy();
    expect(sheet.queryByRole('button', { name: t('wall.sheet.hide') })).toBeNull();
    floor.takeDown.mockResolvedValueOnce(false);
    await fireEvent.press(button(t('floor.own.takeDown')));
    expect(await screen.findByText(t('wall.sheet.failed'))).toBeTruthy();
    await fireEvent.press(button(t('floor.own.takeDown')));
    expect(floor.takeDown).toHaveBeenLastCalledWith(note);
    await waitFor(() => expect(screen.queryByTestId('floor-own-sheet')).toBeNull());
  });

  test("with no nod yet, one's own says nothing of it: a zero reads as a score", async () => {
    world({ view: floorOf({ items: [item('m', { mine: 'NOTE', nods: 0 })] }) });
    await show();
    await fireEvent.press(button('More about: Line m.'));
    expect(within(screen.getByTestId('floor-own-sheet')).queryByText('0 nods')).toBeNull();
  });

  test("one's own line is changed in the same sheet, and the floor read again after it", async () => {
    const { floor, wall } = world({ view: floorOf({ items: [item('m', { mine: 'LINE', nods: 1 })] }), own: { id: 'm', text: 'Line m.', pattern: 'it_was', word: 'monday', nods: 1, newNods: 0 } });
    await show();
    await fireEvent.press(button('More about: Line m.'));
    expect(screen.queryByText(t('floor.own.week'))).toBeNull(); // a line stays until it is changed
    await fireEvent.press(button(t('floor.own.change')));
    expect(within(screen.getByTestId('floor-own-sheet')).getByTestId('wall-preview')).toBeTruthy();
    floor.read.mockClear();
    await fireEvent.press(button(t('wall.sheet.leave')));
    expect(wall.leave).toHaveBeenCalledWith('alone', undefined);
    await waitFor(() => expect(screen.queryByTestId('floor-own-sheet')).toBeNull());
    expect(floor.read).toHaveBeenCalled();
  });

  test('in Turkish', async () => {
    setActiveLocale('tr');
    world({ view: floorOf({ week: [item('w', { nods: 4 })], items: [item('a', { daysAgo: 2 })] }) });
    await show();
    for (const words of ['Salon', 'Haftanın satırları', 'Geri kalanımız', '4 selam · Dün', '2 gün önce', 'Hepimiz bu kadarız.']) expect(screen.getByText(words)).toBeTruthy();
  });
});

describe('the card on Train', () => {
  test("shows a line somebody else left, never one's own, and opens the floor", async () => {
    const { floor } = world({ view: floorOf({ items: [item('m', { mine: 'NOTE', nods: 0 }), item('a')] }) });
    await show(<FloorCard />);
    expect(floor.freshen).toHaveBeenCalled();
    await fireEvent.press(button('The floor. Line a.'));
    expect(mockPush).toHaveBeenCalledWith('/floor');
  });

  test.each([
    ['before it was read', null, 'floor.card.waiting'],
    ['empty', floorOf(), 'floor.card.empty'],
    ["with only one's own", floorOf({ items: [item('m', { mine: 'LINE', nods: 0 })] }), 'floor.card.onlyMine'],
  ] as const)('%s it is there and calm', async (_, view, key) => {
    world({ view });
    await show(<FloorCard />);
    expect(screen.getByText(t(key))).toBeTruthy();
  });

  test('turned off, it is not there and asks for nothing', async () => {
    const { floor } = world({ view: floorOf({ items: [item('a')] }), on: false });
    await show(<FloorCard />);
    expect(screen.queryByTestId('floor-card')).toBeNull();
    expect(floor.freshen).not.toHaveBeenCalled();
  });
});

describe('the finish note', () => {
  test('is dealt whole, says what others will see, and is up only by the tap on Share', async () => {
    const { floor } = world({ view: floorOf() });
    await show(<FinishNote />);
    expect(screen.getByText(t('floor.finish.note'))).toBeTruthy();
    const before = String(screen.getByTestId('finish-note-words').props.children);
    await fireEvent.press(button(t('wall.sheet.another')));
    const after = String(screen.getByTestId('finish-note-words').props.children);
    expect(after).not.toBe(before);
    expect(said).toHaveBeenCalledWith(after);
    expect(floor.share).not.toHaveBeenCalled();
    await fireEvent.press(button(t('floor.finish.share')));
    expect(floor.share).toHaveBeenCalledWith(NOTES.find((note) => note.text === after)?.id);
    expect(await screen.findByText(t('floor.finish.up'))).toBeTruthy();
    expect(said).toHaveBeenCalledWith(t('floor.finish.up'));
    expect(screen.queryByText(t('floor.finish.title'))).toBeNull(); // answered, it is no question any more
    expect(screen.getByText(t('floor.finish.titleUp'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: t('floor.finish.share') })).toBeNull();
    await fireEvent.press(button(t('floor.finish.open')));
    expect(mockPush).toHaveBeenCalledWith('/floor');
  });

  test('a sentence somebody already has up is not dealt while another is free', async () => {
    world({ view: floorOf({ items: [item('a', { text: NOTES[0]!.text })] }) });
    await show(<FinishNote />);
    expect(screen.getByTestId('finish-note-words').props.children).toBe(NOTES[1]!.text);
  });

  test('a share that failed says so and can be tried again with the same sentence', async () => {
    const { floor } = world({ view: floorOf() });
    floor.share.mockResolvedValueOnce(null);
    await show(<FinishNote />);
    const words = screen.getByTestId('finish-note-words').props.children;
    await fireEvent.press(button(t('floor.finish.share')));
    expect(await screen.findByText(t('floor.finish.failed'))).toBeTruthy();
    expect(screen.getByTestId('finish-note-words').props.children).toBe(words);
    expect(button(t('floor.finish.share'))).toBeEnabled();
  });

  test('when another phone\'s note is the one that stands, that one is shown as up', async () => {
    const { floor } = world({ view: floorOf() });
    await show(<FinishNote />);
    const dealt = String(screen.getByTestId('finish-note-words').props.children);
    const other = NOTES.find((note) => note.text !== dealt)!;
    floor.share.mockResolvedValueOnce(other.id);
    await fireEvent.press(button(t('floor.finish.share')));
    expect(await screen.findByText(t('floor.finish.up'))).toBeTruthy();
    expect(screen.getByTestId('finish-note-words')).toHaveTextContent(other.text);
    expect(said).toHaveBeenCalledWith(other.text);
  });

  test('without the sentences, or turned off, it is not there', async () => {
    const { unmount } = await (async () => {
      world({ view: null });
      return show(<FinishNote />);
    })();
    expect(screen.queryByTestId('finish-note')).toBeNull();
    await unmount();
    const { floor } = world({ view: floorOf(), on: false });
    await show(<FinishNote />);
    expect(screen.queryByTestId('finish-note')).toBeNull();
    expect(floor.read).not.toHaveBeenCalled();
  });
});
