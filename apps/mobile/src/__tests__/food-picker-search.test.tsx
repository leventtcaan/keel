/**
 * Finding a food as the user types (K-1038, ADR-085): a short wait after the last key, then the search; the old list goes
 * the moment the words change and "searching" shows; a late answer to older words never replaces a newer one; no
 * connection and a server error are told apart; each row says the portion the food opens on, that portion's calories as one number and its
 * macros as three marks (ADR-090 #5, Evre 7 A). The keyboard's Search key searches at once, and there is no separate Search button —
 * the barcode is an icon in the box.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { components } from '@/api/schema';
import { t } from '@/copy';
import { FoodPicker } from '@/food/FoodPicker';
import { foodParams } from '@/food/params';
import { ThemeProvider } from '@/theme/theme';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown, status = 200): Answer => ({ data, response: new Response(null, { status }) });
const refused = (status: number): Answer => ({ error: { code: 'INTERNAL', message: 'x' }, response: new Response(null, { status }) });
const R = (low: number, high: number) => ({ low, high });
const food = (id: string, name: string, kcal = R(130, 160)): Schemas['Food'] => ({
  id,
  name,
  per100g: { kcal, proteinG: R(10, 13), carbsG: R(0, 1), fatG: R(9, 11) },
});
const EGG = food('fdc-1', 'Egg, whole, raw');
const LARGE_EGG: Schemas['Food'] = {
  ...food('fdc-3', 'Egg, whole'),
  portions: [
    { unit: '1 large', label: '1 large', kind: 'PIECE', grams: 50, kcal: 72, proteinG: 6.3, carbsG: 0.4, fatG: 4.8 },
    { unit: 'g', label: 'g', kind: 'WEIGHT', grams: 1, kcal: 1.43, proteinG: 0.126, carbsG: 0.01, fatG: 0.095 },
  ],
  defaultAmount: { quantity: 1, unit: '1 large' },
};
const EGGNOG = food('fdc-2', 'Eggnog', R(80, 100));

let mockSearch: (q: string) => Promise<Answer> = async () => ok([EGG]);
const mockPOST = jest.fn(async (path: string, init: { body: { q: string } }) => {
  if (path === '/v1/foods/search') return mockSearch(init.body.q);
  return refused(404);
});
jest.mock('expo-camera', () => ({ CameraView: () => null, useCameraPermissions: () => [{ granted: true }, jest.fn()] }));
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => ({ api: { POST: mockPOST } }) }));

const onFood = jest.fn();
const DELAY = foodParams.searchDelayMs;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockPOST.mockImplementation(async (path, init) => (path === '/v1/foods/search' ? mockSearch(init.body.q) : refused(404)));
  mockSearch = async () => ok([EGG]);
});
afterEach(() => jest.useRealTimers());

/** A promise and the hand that settles it, for answers that arrive in an order the test chooses. */
function held<T>() {
  let release: (value: T) => void = () => {};
  const promise = new Promise<T>((resolve) => (release = resolve));
  return { promise, release };
}

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <FoodPicker full={false} onFood={onFood} />
    </ThemeProvider>,
  );
}
const field = () => screen.getByLabelText(t('meal.search.label'));
const type = async (text: string) => {
  await act(async () => fireEvent.changeText(field(), text));
};
const wait = async (ms: number) => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
};
const searches = () => mockPOST.mock.calls.filter(([path]) => path === '/v1/foods/search');
const row = (f: Schemas['Food']) => screen.queryByRole('button', { name: t('meal.search.add', { name: f.name }) });

describe('searching as the user types', () => {
  test('words of enough letters are searched after the wait, with nothing pressed', async () => {
    await show();
    await type('egg');
    expect(searches()).toHaveLength(0);
    await wait(DELAY - 1);
    expect(searches()).toHaveLength(0);
    await wait(1);
    expect(searches()).toEqual([['/v1/foods/search', { body: { q: 'egg', limit: foodParams.searchResults } }]]);
    expect(row(EGG)).toBeOnTheScreen();
  });

  test('keys typed inside the wait make one search, for the last words', async () => {
    await show();
    await type('eg');
    await wait(DELAY - 10);
    await type('egg');
    await wait(DELAY - 10);
    expect(searches()).toHaveLength(0);
    await wait(10);
    expect(searches().map(([, init]) => init.body.q)).toEqual(['egg']);
  });

  test('typing again keeps the old list, dimmed, and shows that it is searching (K-1208: no flicker per key)', async () => {
    await show();
    await type('egg');
    await wait(DELAY);
    expect(row(EGG)).toBeOnTheScreen();
    expect(StyleSheet.flatten(screen.getByTestId('results').props.style)?.opacity ?? 1).toBe(1);
    await type('eggs');
    expect(row(EGG)).toBeOnTheScreen();
    expect(StyleSheet.flatten(screen.getByTestId('results').props.style)?.opacity).toBe(foodParams.searchStaleOpacity);
    expect(screen.getByText(t('meal.search.searching'))).toBeOnTheScreen();
    await type('eggsa');
    expect(row(EGG)).toBeOnTheScreen();
    await wait(DELAY);
    expect(screen.queryByText(t('meal.search.searching'))).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId('results').props.style)?.opacity ?? 1).toBe(1);
  });

  test('the old list goes when the box is emptied or too short, and the new answer replaces it', async () => {
    mockSearch = async (q) => ok(q === 'eggn' ? [EGGNOG] : [EGG]);
    await show();
    await type('egg');
    await wait(DELAY);
    await type('eggn');
    expect(row(EGG)).toBeOnTheScreen();
    await wait(DELAY);
    expect(row(EGG)).toBeNull();
    expect(row(EGGNOG)).toBeOnTheScreen();
    await type('e');
    expect(row(EGGNOG)).toBeNull();
  });

  test('a late answer to older words never replaces the newer list', async () => {
    const first = held<Answer>();
    mockSearch = (q) => (q === 'egg' ? first.promise : Promise.resolve(ok([EGGNOG])));
    await show();
    await type('egg');
    await wait(DELAY);
    await type('eggn');
    await wait(DELAY);
    expect(row(EGGNOG)).toBeOnTheScreen();
    await act(async () => first.release(ok([EGG])));
    expect(row(EGG)).toBeNull();
    expect(row(EGGNOG)).toBeOnTheScreen();
  });

  test('an answer that comes after the words changed again is dropped too', async () => {
    const first = held<Answer>();
    mockSearch = () => first.promise;
    await show();
    await type('egg');
    await wait(DELAY);
    await type('e');
    await act(async () => first.release(ok([EGG])));
    expect(row(EGG)).toBeNull();
    expect(screen.getByText(t('meal.search.tooShort', { min: foodParams.searchMinChars }))).toBeOnTheScreen();
  });

  test("the keyboard's Search key searches at once, not after the wait", async () => {
    await show();
    await type(' egg ');
    await act(async () => fireEvent(field(), 'submitEditing'));
    expect(searches()).toEqual([['/v1/foods/search', { body: { q: 'egg', limit: foodParams.searchResults } }]]);
    expect(row(EGG)).toBeOnTheScreen();
    // The wait that was running is over: no second search for the same words.
    await wait(DELAY * 2);
    expect(searches()).toHaveLength(1);
  });

  test('fewer letters than the server takes: nothing is sent, and the hint says how many', async () => {
    await show();
    await type('e');
    await wait(DELAY * 3);
    expect(searches()).toHaveLength(0);
    expect(screen.getByText(t('meal.search.tooShort', { min: foodParams.searchMinChars }))).toBeOnTheScreen();
    await act(async () => fireEvent(field(), 'submitEditing'));
    expect(searches()).toHaveLength(0);
  });

  // K1 (Evre 7 A): the "Try rice." hint line under the box is the box's own placeholder ("Search foods"); nothing else is said while it is empty.
  test('an empty box says what to do in its placeholder, and that is all it says', async () => {
    await show();
    expect(field().props.placeholder).toBe(t('meal.search.placeholder'));
    expect(screen.queryByText(t('meal.search.tooShort', { min: foodParams.searchMinChars }))).toBeNull();
    await type('egg');
    await type('');
    expect(field().props.placeholder).toBe(t('meal.search.placeholder'));
    expect(screen.queryByText(t('meal.search.tooShort', { min: foodParams.searchMinChars }))).toBeNull();
  });

  test('a clear button empties the box and the list (and only shows while there are words)', async () => {
    await show();
    expect(screen.queryByRole('button', { name: t('meal.search.clear') })).toBeNull();
    await type('egg');
    await wait(DELAY);
    expect(row(EGG)).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: t('meal.search.clear') })));
    expect(field().props.value).toBe('');
    expect(row(EGG)).toBeNull();
    expect(screen.queryByRole('button', { name: t('meal.search.clear') })).toBeNull();
  });

  test('nothing found says so, and offers to create the words as the person\'s own food', async () => {
    mockSearch = async () => ok([]);
    await show();
    await type('zzz');
    await wait(DELAY);
    expect(screen.getByText(t('meal.search.none'))).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: t('meal.search.createNamedSpoken', { name: 'zzz' }) })));
    expect(screen.getByDisplayValue('zzz')).toBeOnTheScreen();
  });
});

// K-1410 (ADR-210 #6): the list answers at once where the phone already knows the answer; the server's is still the one that stays.
describe('a search the phone can answer at once', () => {
  test('words searched before in this picker come back at once, without asking the server again', async () => {
    mockSearch = async (q) => ok(q === 'egg' ? [EGG] : [EGGNOG]);
    await show();
    await type('egg');
    await wait(DELAY);
    await type('eggn');
    await wait(DELAY);
    expect(row(EGGNOG)).toBeOnTheScreen();
    await type('egg');
    // No wait: the answer is the one this picker already had, at full strength.
    expect(row(EGG)).toBeOnTheScreen();
    expect(row(EGGNOG)).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId('results').props.style)?.opacity ?? 1).toBe(1);
    await wait(DELAY * 2);
    expect(searches().map(([, init]) => init.body.q)).toEqual(['egg', 'eggn']);
  });

  test('more letters narrow the list on the screen at once to the foods that still hold every word, until the answer comes', async () => {
    const later = held<Answer>();
    const RICE = food('fdc-4', 'Rice, white, cooked');
    const RICE_CAKE = food('fdc-5', 'Rice cake');
    mockSearch = async (q) => (q === 'rice' ? ok([RICE, RICE_CAKE]) : later.promise);
    await show();
    await type('rice');
    await wait(DELAY);
    await type('rice ca');
    expect(row(RICE_CAKE)).toBeOnTheScreen();
    expect(row(RICE)).toBeNull();
    await wait(DELAY);
    await act(async () => later.release(ok([RICE_CAKE, food('fdc-6', 'Rice cake, brown')])));
    expect(screen.getByRole('button', { name: t('meal.search.add', { name: 'Rice cake, brown' }) })).toBeOnTheScreen();
  });

  test('a failed search is not kept: the same words ask the server again', async () => {
    let calls = 0;
    mockSearch = async () => (++calls === 1 ? refused(500) : ok([EGG]));
    await show();
    await type('egg');
    await wait(DELAY);
    await type('eg');
    await type('egg');
    await wait(DELAY);
    expect(searches()).toHaveLength(2);
    expect(row(EGG)).toBeOnTheScreen();
  });
});

describe('when the search does not work', () => {
  test('no answer at all (the request threw): the connection is named', async () => {
    mockSearch = async () => {
      throw new TypeError('Network request failed');
    };
    await show();
    await type('egg');
    await wait(DELAY);
    expect(screen.getByText(t('meal.search.failed'))).toBeOnTheScreen();
    expect(screen.queryByText(t('meal.search.serverError'))).toBeNull();
  });

  test('the server answered with an error: it is not blamed on the connection', async () => {
    mockSearch = async () => refused(500);
    await show();
    await type('egg');
    await wait(DELAY);
    expect(screen.getByText(t('meal.search.serverError'))).toBeOnTheScreen();
    expect(screen.queryByText(t('meal.search.failed'))).toBeNull();
  });

  test('a search that did not work can be tried again with one press, and the same words are searched (walk-through of 30 Nov)', async () => {
    mockSearch = async () => {
      throw new TypeError('Network request failed');
    };
    await show();
    await type('egg');
    await wait(DELAY);
    mockSearch = async () => ok([EGG]);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: t('meal.search.retry') })));
    await wait(0);
    expect(searches().at(-1)).toEqual(['/v1/foods/search', { body: { q: 'egg', limit: foodParams.searchResults } }]);
    expect(row(EGG)).toBeOnTheScreen();
    expect(screen.queryByText(t('meal.search.failed'))).toBeNull();
  });

  test('without a connection Quick add is still offered: it is kept on the phone and needs no search', async () => {
    const onQuickAdd = jest.fn();
    mockSearch = async () => {
      throw new TypeError('Network request failed');
    };
    await render(
      <ThemeProvider scheme="light">
        <FoodPicker full={false} onFood={onFood} onQuickAdd={onQuickAdd} />
      </ThemeProvider>,
    );
    await type('egg');
    await wait(DELAY);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: t('meal.quickAdd.open') })));
    expect(onQuickAdd).toHaveBeenCalledTimes(1);
  });

  test('the two texts are different words', () => {
    expect(t('meal.search.serverError')).not.toBe(t('meal.search.failed'));
  });
});

describe('a result row', () => {
  // K1 (ADR-090 #1, #5, K-1063; Evre 7 A): a row said "1 large · 72 kcal · P 6 · C 0 · F 5" in one muted line; it is now the name, the
  // portion under it, the calories as one number at the end and the macros as three marks with their letters.
  test('an answer without portions says the middle of its energy per 100 g, one number, under the name', async () => {
    await show();
    await type('egg');
    await wait(DELAY);
    expect(screen.getByText(EGG.name)).toBeOnTheScreen();
    expect(screen.getByText(t('meal.search.per100gShort'))).toBeOnTheScreen();
    expect(screen.getByTestId('result-fdc-1-kcal')).toHaveTextContent(t('food.single.kcal', { value: 145 }));
    expect(screen.queryByText(/130-160/)).toBeNull();
  });

  test('a food with portions says its natural portion, the calories of that portion, and protein, carbs and fat as marks', async () => {
    mockSearch = async () => ok([LARGE_EGG]);
    await show();
    await type('egg');
    await wait(DELAY);
    expect(screen.getByText('1 large')).toBeOnTheScreen();
    expect(screen.getByTestId('result-fdc-3-kcal')).toHaveTextContent('72 kcal');
    expect(screen.getByText('P 6')).toBeOnTheScreen();
    expect(screen.getByText('C 0')).toBeOnTheScreen();
    expect(screen.getByText('F 5')).toBeOnTheScreen();
    expect(screen.getByLabelText(t('food.macro.spoken', { protein: 6, carbs: 0, fat: 5 }))).toBeOnTheScreen();
  });

  test('a product says its brand with the portion; a food of the person\'s own is badged; no row is marked as avoided (ADR-130)', async () => {
    // An older server could still send `avoided`: the phone shows no mark for it.
    mockSearch = async () => ok([{ ...LARGE_EGG, brand: 'Happy Hens', avoided: true, own: true }]);
    await show();
    await type('egg');
    await wait(DELAY);
    expect(screen.getByText('Happy Hens · 1 large')).toBeOnTheScreen();
    expect(screen.queryByText(/avoid/i)).toBeNull();
    expect(screen.getByText(t('meal.row.own'))).toBeOnTheScreen();
  });

  test('a heart keeps the food in Favorites (and takes it out); a check shows on the plus of a row just logged', async () => {
    mockSearch = async () => ok([LARGE_EGG]);
    const onFavorite = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <FoodPicker full={false} onFood={onFood} onLogNow={jest.fn()} favorites={new Set([LARGE_EGG.id])} onFavorite={onFavorite} added={new Set([LARGE_EGG.id])} />
      </ThemeProvider>,
    );
    await type('egg');
    await wait(DELAY);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: t('meal.favorite.remove', { name: LARGE_EGG.name }) })));
    expect(onFavorite).toHaveBeenCalledWith(LARGE_EGG.id, false);
    expect(screen.getByRole('button', { name: t('meal.row.added') })).toBeOnTheScreen();
  });

  test('a plus logs the portion shown at once; the row itself opens the portion step', async () => {
    mockSearch = async () => ok([LARGE_EGG]);
    const onLogNow = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <FoodPicker full={false} onFood={onFood} onLogNow={onLogNow} />
      </ThemeProvider>,
    );
    await type('egg');
    await wait(DELAY);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: t('meal.search.logNow', { name: LARGE_EGG.name }) })));
    expect(onLogNow).toHaveBeenCalledWith(LARGE_EGG);
    expect(onFood).not.toHaveBeenCalled();
  });
});

// K-1052: a value sent back on every key raced fast typing and dropped letters on the phone (14 typed, 1 kept). The field
// holds the words itself; only an empty box is sent, so a pick still empties it.
test('the field keeps the words itself while it holds any; the screen only empties it', async () => {
  await show();
  expect(field().props.value).toBe('');
  await type('chicken breast');
  expect(field().props.value).toBeUndefined();
});

describe('the buttons', () => {
  test('there is no Search button any more; Scan stays', async () => {
    await show();
    expect(screen.queryByRole('button', { name: 'Search' })).toBeNull();
    expect(screen.getByRole('button', { name: t('meal.barcode.scan') })).toBeOnTheScreen();
    // The barcode is an icon at the end of the box while it is empty; once there are words it gives way to the clear button.
    await type('egg');
    expect(screen.queryByRole('button', { name: t('meal.barcode.scan') })).toBeNull();
  });

  test('picking a row hands the food over and empties the box', async () => {
    await show();
    await type('egg');
    await wait(DELAY);
    await act(async () => fireEvent.press(row(EGG) as never));
    expect(onFood).toHaveBeenCalledWith(EGG);
    expect(field().props.value).toBe('');
    expect(row(EGG)).toBeNull();
  });
});
