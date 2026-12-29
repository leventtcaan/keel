/**
 * The cards to share (K-975, ADR-076; on a workout's end since K-1590, ADR-288): made on this phone from what the server says (the
 * workout's summary, the weeks, the lifts) and swiped through one at a time; the user may add their own photo behind the card (else a dark
 * ground), and the card as shown goes to the share sheet as an image, Instagram's Story there among the rest (ADR-094 Ek 2 › Uygulama #10,
 * Levent 26 Nov: one Share, no Story or "In Instagram" buttons, a photo only, free). Nothing goes to the server: the cards only read
 * (GET), and the image is never sent by the app. Moved here from the share screen's test when that screen went (K-1591); the workout's
 * end itself is workout-end-screen.test.tsx.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useEffect, useState } from 'react';

import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { t } from '@/copy';
import { discardBackground, pickBackground } from '@/share/background';
import { readCardFacts, useShareCards } from '@/share/ShareCards';
import { type Sticker, type StickerFacts, stickersFor } from '@/share/stickers';
import { ThemeProvider } from '@/theme/theme';
import type { UnitSystem } from '@/units/units';

import { answerSheet } from './support/systemChoices';

type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });
const none: Answer = { error: { code: 'NOT_FOUND', message: 'x' }, response: new Response(null, { status: 404 }) };

let mockAnswers: Record<string, Answer> = {};
const PROGRAM = { days: [{ id: 'day-a', nameKey: 'programDays.full_body_a.name', exercises: [] }] } as unknown as components['schemas']['Program'];
let units: UnitSystem = 'METRIC';
const mockServices = {
  api: {
    GET: jest.fn(async (path: string, _init?: unknown) => mockAnswers[path] ?? none),
    POST: jest.fn(),
    PUT: jest.fn(),
    PATCH: jest.fn(),
    DELETE: jest.fn(),
  },
  shareImage: jest.fn(async (_base64: string) => {}),
  shareStory: jest.fn(async (_input: unknown): Promise<string> => 'opened'),
  // The app's own progress photos (K-614): the picker has no way to reach them, and the cards never ask.
  photos: { list: jest.fn(), read: jest.fn() },
  report: jest.fn(),
};
jest.mock('@/share/background', () => ({ pickBackground: jest.fn(), discardBackground: jest.fn() }));
const mockTrack = jest.fn();
jest.mock('@/telemetry/track', () => ({ ...jest.requireActual('@/telemetry/track'), track: (...args: unknown[]) => mockTrack(...args) }));
const mockPick = pickBackground as jest.Mock;
const mockDiscard = discardBackground as jest.Mock;
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));
// The card as text, with the image a capture of its view would make: the real drawing is share-sticker-view.test.tsx.
let mockDataUrl: string | undefined = 'iVBORw0KGgo=';
// react-native-view-shot turns a view into the PNG: here it answers with the image of the card it is handed (none: empty).
jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn(async (ref: { current: { kind: string } | null }) => (ref.current === null ? '' : (mockDataUrl ?? ''))),
}));
jest.mock('@/share/Sticker', () => {
  const { forwardRef: mockForwardRef, useImperativeHandle: mockHandle } = jest.requireActual<typeof import('react')>('react');
  const { Text: MockText } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    StickerImage: mockForwardRef(function MockSticker({ sticker, backdrop }: { sticker: Sticker; backdrop?: { kind: string; uri?: string } }, ref) {
      mockHandle(ref, () => ({ kind: sticker.kind }));
      const mark = sticker.mark === undefined ? [] : [sticker.mark.label, sticker.mark.text];
      return (
        <>
          <MockText testID={`sticker-${sticker.kind}`}>{[sticker.kicker, sticker.title, ...sticker.stats.flatMap((s) => [s.value, s.label]), ...mark, ...sticker.lines].join('\n')}</MockText>
          <MockText testID={`backdrop-${sticker.kind}`}>{backdrop === undefined ? 'none' : `${backdrop.kind} ${backdrop.uri ?? ''}`.trim()}</MockText>
        </>
      );
    }),
  };
});

const WORKOUT: NonNullable<StickerFacts['workout']> = {
  summary: {
    workoutId: 'w1',
    liftedKg: 4280,
    workingSets: 14,
    minutes: 52,
    marks: [{ exerciseId: 'squat', kind: 'RECORD', loadKg: 100, reps: 8 }],
    moves: [],
    weekOf: '2026-10-12',
    muscles: [],
  },
  program: PROGRAM,
  programDayId: 'day-a',
  endedAt: '2026-10-13T08:52:00Z',
};
const CONSISTENCY = {
  weekOf: '2026-10-12',
  training: { done: 3, planned: 3 },
  protein: { done: 5, planned: 7 },
  steps: { done: 5, planned: 7 },
  weighIns: { done: 6, planned: 7 },
  planned: 24,
  done: 18,
  record: { onTrackWeeks: 11, countedWeeks: 12, currentRun: 4, forgivenWeeks: 1 },
  weeks: [{ weekOf: '2026-09-28', state: 'ON_TRACK' }],
};
const lift = { exerciseId: 'squat', baseline: { loadKg: 80, reps: 8, day: '2026-07-13' }, best: { loadKg: 100, reps: 8, day: '2026-10-12' }, stronger: true, weeks: [] };
const PROGRESS = { weekOf: '2026-10-12', muscles: [], lifts: [lift], strongerLifts: 1, trackedLifts: 1 };

const fetchSpy = jest.fn();
beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchSpy;
  units = 'METRIC';
  mockDataUrl = 'iVBORw0KGgo=';
  mockPick.mockResolvedValue(null);
  mockAnswers = { '/v1/consistency': ok(CONSISTENCY), '/v1/training-progress': ok(PROGRESS) };
});
afterEach(() => {
  // The image never goes to the server: no write of any kind, no fetch of its own.
  for (const write of [mockServices.api.POST, mockServices.api.PUT, mockServices.api.PATCH, mockServices.api.DELETE]) expect(write).not.toHaveBeenCalled();
  expect(fetchSpy).not.toHaveBeenCalled();
  expect(mockServices.photos.list).not.toHaveBeenCalled();
  expect(mockServices.photos.read).not.toHaveBeenCalled();
  // One way out of the app: the share sheet (Instagram's Story is in it); the Story hand-over is not used.
  expect(mockServices.shareStory).not.toHaveBeenCalled();
});

/** The cards and a Share button, as a screen places them: what is read, made into cards. */
function Cards() {
  const [facts, setFacts] = useState<StickerFacts | null>(null);
  useEffect(() => {
    void readCardFacts(mockServices.api as never).then((read) => setFacts({ ...read, workout: WORKOUT, moves: new Map() }));
  }, []);
  const { cards, share, busy } = useShareCards(facts === null ? [] : stickersFor(facts, units));
  return (
    <>
      {cards}
      <Button label={t(busy ? 'share.preparing' : 'share.share')} disabled={busy} busy={busy} onPress={share} />
    </>
  );
}

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <Cards />
    </ThemeProvider>,
  );
  await act(async () => {});
}
/** The cards' control: VoiceOver's adjustable, its value the card shown ("Workout, 1 of 4"). */
const cards = () => screen.getByRole('adjustable', { name: t('share.cards') });
const current = () => String(cards().props.accessibilityValue?.text ?? '');
const kindOf = (value: string) => (['workout', 'pr', 'call', 'streak', 'progress'] as const).find((k) => value.startsWith(t(`share.kind.${k}`)));
/** The card shown, by its words. */
const sticker = () => screen.getByTestId(`sticker-${kindOf(current())}`).props.children as string;
const backdrop = () => screen.getByTestId(`backdrop-${kindOf(current())}`).props.children as string;
/** The next card, as a swipe or VoiceOver's swipe up would. */
const next = () => fireEvent(cards(), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
async function goTo(kind: string) {
  for (let i = 0; i < 4 && kindOf(current()) !== kind; i++) await next();
  expect(kindOf(current())).toBe(kind);
}
const addPhoto = async (from: 'gallery' | 'camera') => {
  answerSheet(t(`share.background.${from}`));
  await fireEvent.press(screen.getByRole('button', { name: t('share.photo.add') }));
  await act(async () => {});
};

test('from a workout: the four cards, the workout first, its words shown; one Share, no Story or Instagram button', async () => {
  await show();

  expect(current()).toBe(t('share.page', { kind: t('share.kind.workout'), n: 1, count: 4 }));
  expect(sticker()).toContain(t('programDays.full_body_a.name'));
  expect(sticker()).toContain('52');
  for (const k of ['workout', 'pr', 'streak', 'progress']) expect(screen.getByTestId(`sticker-${k}`)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: t('share.share') })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /story|instagram/i })).toBeNull();
});

// ADR-076 Ek 2: this week's call, when it is one share.json lists, is a card after the PR; a locked call is none.
test("this week's call is a card: its sentence and its reason, after the PR", async () => {
  mockAnswers['/v1/decisions/current'] = ok({
    id: 'd1', madeOn: '2026-10-12', action: { type: 'STOP_LOAD_INCREASE' }, confidence: 'MEDIUM', nextReview: '2026-10-26', nextCallOn: '2026-10-19',
    reasons: [{ rule: 'plateau', source: { tag: 'EXPERIENCE' }, facts: { sessions: 3 } }],
    copyKey: 'decision.stop_load_increase.plateau', application: { state: 'APPLIED' }, declinable: true, changes: [],
  });
  await show();

  expect(current()).toBe(t('share.page', { kind: t('share.kind.workout'), n: 1, count: 5 }));
  await goTo('call');
  expect(current()).toBe(t('share.page', { kind: t('share.kind.call'), n: 3, count: 5 }));
  expect(sticker()).toContain('Keep the same weight this week.');
  expect(sticker()).toContain('Sessions stalled: 3.');
});

test('a locked call (no subscription) is no card', async () => {
  mockAnswers['/v1/decisions/current'] = ok({ id: 'd1', madeOn: '2026-10-12', weekOf: '2026-10-12', nextCallOn: '2026-10-19', locked: true });
  await show();
  expect(current()).toBe(t('share.page', { kind: t('share.kind.workout'), n: 1, count: 4 }));
});

test('the cards are swiped through, one at a time: a swipe that comes to rest on a card makes it the one shared', async () => {
  await show();

  const row = screen.getByTestId('cards-row');
  const interval = row.props.snapToInterval as number;
  expect(interval).toBeGreaterThan(0);
  await fireEvent(row, 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: interval * 2, y: 0 } } });

  expect(current()).toBe(t('share.page', { kind: t('share.kind.streak'), n: 3, count: 4 }));
  expect(sticker()).toContain(t('share.sticker.streak.title', { onTrack: 11, counted: 12 }));
});

test('with VoiceOver the cards are one adjustable: up and down move between them, each said by name and place', async () => {
  await show();

  await next();
  expect(current()).toBe(t('share.page', { kind: t('share.kind.pr'), n: 2, count: 4 }));
  expect(sticker()).toContain(t('share.sticker.pr.best'));
  await fireEvent(cards(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
  expect(kindOf(current())).toBe('workout');
  // Not past either end.
  await fireEvent(cards(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
  expect(kindOf(current())).toBe('workout');
});

test('the weeks card is called "Weeks on track", for VoiceOver too, not "Streak" (U7, Levent 15 Oct)', async () => {
  await show();
  await goTo('streak');

  expect(current()).toContain('Weeks on track');
  expect(current()).not.toMatch(/streak/i);
});

test('the dots under the cards: one per card, the one shown marked, none read out (the adjustable says it)', async () => {
  await show();
  await next();

  const dots = screen.getAllByTestId(/^dot-/);
  expect(dots).toHaveLength(4);
  expect(dots.map((d) => d.props.testID)).toEqual(['dot-off', 'dot-on', 'dot-off', 'dot-off']);
});

test('Share makes the PNG on the phone from the card shown, and hands it to the sheet once; the button waits for the sheet', async () => {
  let close: () => void = () => {};
  mockServices.shareImage.mockImplementationOnce(() => new Promise<void>((resolve) => (close = resolve)));
  await show();
  await next();

  await fireEvent.press(screen.getByRole('button', { name: t('share.share') }));
  // While it waits the button names what is happening (B22), so it is found by that name.
  await fireEvent.press(screen.getByRole('button', { name: t('share.preparing') }));
  expect(mockServices.shareImage).toHaveBeenCalledTimes(1);
  expect(mockServices.shareImage).toHaveBeenCalledWith('iVBORw0KGgo=');
  // A PNG, in base64 for the sheet's file, of the card shown (the PR card here).
  const { captureRef } = jest.requireMock('react-native-view-shot') as { captureRef: jest.Mock };
  expect(captureRef).toHaveBeenCalledTimes(1);
  expect(captureRef.mock.calls[0][0].current).toEqual({ kind: 'pr' });
  expect(captureRef.mock.calls[0][1]).toEqual({ format: 'png', result: 'base64' });
  expect(screen.getByRole('button', { name: t('share.preparing') }).props.accessibilityState).toMatchObject({ busy: true, disabled: true });

  await act(async () => close());
  expect(screen.getByRole('button', { name: t('share.share') }).props.accessibilityState?.disabled).toBe(false);
  expect(screen.queryByText(t('share.preparing'))).toBeNull();
});

test('a card handed to the sheet is counted by its kind, never what it showed; a failed one is not (ADR-280 #2)', async () => {
  mockTrack.mockClear();
  mockServices.shareImage.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'ShareFailed' }));
  await show();
  await next();

  await fireEvent.press(screen.getByRole('button', { name: t('share.share') }));
  await act(async () => {});
  expect(mockTrack).not.toHaveBeenCalledWith('STICKER_SHARED', expect.anything());

  await fireEvent.press(screen.getByRole('button', { name: t('share.share') }));
  await act(async () => {});
  expect(mockTrack.mock.calls.filter(([name]) => name === 'STICKER_SHARED')).toEqual([['STICKER_SHARED', { kind: 'PR' }]]);
});

test('a share that fails says so by name only, and trying again clears it', async () => {
  mockServices.shareImage.mockRejectedValueOnce(Object.assign(new Error('weights'), { name: 'ShareFailed' }));
  await show();

  await fireEvent.press(screen.getByRole('button', { name: t('share.share') }));
  await act(async () => {});
  expect(screen.getByText(t('share.failed'))).toBeOnTheScreen();
  expect(mockServices.report).toHaveBeenCalledWith({ name: 'ShareFailed' });
  expect(JSON.stringify(mockServices.report.mock.calls)).not.toContain('weights');

  await fireEvent.press(screen.getByRole('button', { name: t('share.share') }));
  await act(async () => {});
  expect(mockServices.shareImage).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(t('share.failed'))).toBeNull();
});

test('an image the drawing could not make (empty): said, nothing handed to the sheet, the button free again', async () => {
  mockDataUrl = undefined;
  await show();

  await fireEvent.press(screen.getByRole('button', { name: t('share.share') }));
  await act(async () => {});

  expect(mockServices.shareImage).not.toHaveBeenCalled();
  expect(screen.getByText(t('share.failed'))).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: t('share.share') }).props.accessibilityState?.disabled).toBe(false);
});

test("in pounds when that is the user's unit", async () => {
  units = 'IMPERIAL';
  await show();

  expect(sticker()).toContain(t('workoutEnd.liftedLb'));
});

// K-1590: what is behind the card, one tap each, for every card.
describe('the ground', () => {
  const choice = (key: string) => screen.getByRole('radio', { name: t(`share.ground.${key}`) });

  test('dark, light or clear: dark to begin with, one chosen at a time, the same for every card', async () => {
    await show();
    expect(choice('dark').props.accessibilityState).toMatchObject({ checked: true });

    for (const key of ['light', 'clear', 'dark']) {
      await fireEvent.press(choice(key));
      expect(backdrop()).toBe(key);
      expect(['dark', 'light', 'clear'].filter((k) => choice(k).props.accessibilityState?.checked)).toEqual([key]);
    }
    await fireEvent.press(choice('light'));
    await next();
    expect(backdrop()).toBe('light');
  });

  test("another ground takes the photo's place, and the picker's copy of it is removed", async () => {
    mockPick.mockResolvedValueOnce({ uri: 'file:///cache/ImagePicker/a.jpg' });
    await show();
    await addPhoto('gallery');
    expect(choice('dark').props.accessibilityState).toMatchObject({ checked: false });

    await fireEvent.press(choice('light'));

    expect(backdrop()).toBe('light');
    expect(mockDiscard).toHaveBeenCalledWith('file:///cache/ImagePicker/a.jpg');
    expect(screen.getByRole('button', { name: t('share.photo.add') })).toBeOnTheScreen();
  });
});

describe('a photo of your own', () => {
  test('none to begin with: a dark ground; one way to add one, the gallery or the camera asked in a sheet', async () => {
    const sheet = answerSheet(t('share.photo.cancel'));
    await show();
    expect(backdrop()).toBe('dark');

    await fireEvent.press(screen.getByRole('button', { name: t('share.photo.add') }));
    await act(async () => {});

    expect(sheet.mock.calls[0][0].options).toEqual([t('share.background.gallery'), t('share.background.camera'), t('share.photo.cancel')]);
    expect(mockPick).not.toHaveBeenCalled();
    expect(backdrop()).toBe('dark');
  });

  test("the gallery: the user's photo is the ground of every card; the button then takes it away", async () => {
    mockPick.mockResolvedValueOnce({ uri: 'file:///cache/ImagePicker/a.jpg' });
    await show();

    await addPhoto('gallery');

    expect(mockPick).toHaveBeenCalledWith('gallery');
    expect(backdrop()).toBe('photo file:///cache/ImagePicker/a.jpg');
    await next();
    expect(backdrop()).toBe('photo file:///cache/ImagePicker/a.jpg');
    expect(screen.queryByRole('button', { name: t('share.photo.add') })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: t('share.photo.remove') }));
    expect(backdrop()).toBe('dark');
    expect(mockDiscard).toHaveBeenCalledWith('file:///cache/ImagePicker/a.jpg');
  });

  test('the camera takes the photo the same way', async () => {
    mockPick.mockResolvedValueOnce({ uri: 'file:///cache/ImagePicker/b.jpg' });
    await show();

    await addPhoto('camera');

    expect(mockPick).toHaveBeenCalledWith('camera');
    expect(backdrop()).toBe('photo file:///cache/ImagePicker/b.jpg');
  });

  test('a picker closed without a photo changes nothing', async () => {
    await show();

    await addPhoto('gallery');

    expect(backdrop()).toBe('dark');
    expect(screen.getByRole('button', { name: t('share.photo.add') })).toBeOnTheScreen();
  });

  test("a camera that is not allowed: said, with the way out, and the ground stays", async () => {
    mockPick.mockResolvedValueOnce('denied');
    await show();

    await addPhoto('camera');

    expect(screen.getByText(t('share.denied'))).toBeOnTheScreen();
    expect(backdrop()).toBe('dark');
  });

  test('a picker that fails: said by name only, the ground stays', async () => {
    mockPick.mockRejectedValueOnce(Object.assign(new Error('/private/var/IMG_1.jpg'), { name: 'PickerFailed' }));
    await show();

    await addPhoto('gallery');

    expect(screen.getByText(t('share.photoFailed'))).toBeOnTheScreen();
    expect(mockServices.report).toHaveBeenCalledWith({ name: 'PickerFailed' });
    expect(JSON.stringify(mockServices.report.mock.calls)).not.toContain('IMG_1');
    expect(backdrop()).toBe('dark');
  });

  test('a photo is shared like the dark ground: once, made on the phone', async () => {
    mockPick.mockResolvedValueOnce({ uri: 'file:///cache/ImagePicker/a.jpg' });
    await show();
    await addPhoto('gallery');

    await fireEvent.press(screen.getByRole('button', { name: t('share.share') }));
    await act(async () => {});

    expect(mockServices.shareImage).toHaveBeenCalledTimes(1);
    expect(mockServices.shareImage).toHaveBeenCalledWith('iVBORw0KGgo=');
  });

  test("the picker's copy of a photo is removed when another replaces it, and when the screen closes", async () => {
    mockPick.mockResolvedValueOnce({ uri: 'file:///cache/ImagePicker/a.jpg' }).mockResolvedValueOnce({ uri: 'file:///cache/ImagePicker/b.jpg' });
    const { unmount } = await render(
      <ThemeProvider scheme="light">
        <Cards />
      </ThemeProvider>,
    );
    await act(async () => {});

    await addPhoto('gallery');
    expect(mockDiscard).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: t('share.photo.remove') }));
    expect(mockDiscard).toHaveBeenLastCalledWith('file:///cache/ImagePicker/a.jpg');

    await addPhoto('camera');
    await unmount();
    expect(mockDiscard).toHaveBeenLastCalledWith('file:///cache/ImagePicker/b.jpg');
    expect(mockDiscard).toHaveBeenCalledTimes(2);
  });
});

test('the cards ask the server for the weeks, the lifts and the weekly update, once each, and for nothing else', async () => {
  await show();
  expect(mockServices.api.GET.mock.calls.map(([path]) => path).sort()).toEqual(['/v1/consistency', '/v1/decisions/current', '/v1/training-progress']);
});
