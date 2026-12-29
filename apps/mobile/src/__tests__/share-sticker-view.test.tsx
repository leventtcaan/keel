/**
 * A sticker as drawn (K-975; in Demir, ADR-288, K-1590): the app's name at its head, the orange kicker, the condensed title, the record's
 * set as the largest number, the numbers in one row, where the app is at its foot. Drawn as
 * views in the app's own faces (react-native-view-shot turns the view into the PNG), on the user's photo, a dark or a light ground or
 * nothing; no other picture, no figure (U12, V1). The share code stays on the phone and away from the progress photos (a
 * scan of src/share and the screen).
 */
import fs from 'node:fs';
import path from 'node:path';

import { render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { StyleSheet, type View } from 'react-native';

import { t } from '@/copy';
import { CARD, FRAME, INNER } from '@/share/layout';
import { shareParams } from '@/share/params';
import { type Backdrop, StickerImage } from '@/share/Sticker';
import type { Sticker } from '@/share/stickers';
import { palettes, tokens } from '@/theme/tokens';

const WORKOUT: Sticker = {
  kind: 'workout',
  kicker: 'Workout complete · Oct 13',
  title: 'Full body A',
  stats: [
    { value: '52', label: 'minutes' },
    { value: '4,280', label: 'kg lifted' },
    { value: '14', label: 'sets' },
  ],
  mark: { kind: 'record', label: 'New best', text: 'Squat · 100 kg × 8', move: 'Squat', set: '100 kg × 8' },
  lines: [],
  weeks: [],
};
const STREAK: Sticker = { kind: 'streak', kicker: 'Weeks on track', title: '11 of 12', stats: [], lines: ['1 off week taken in stride'], weeks: ['ON_TRACK', 'SPARE', 'MISSED', 'PAUSED'] };
const KINDS: Sticker[] = [
  WORKOUT,
  { kind: 'pr', kicker: 'New best', title: 'Squat', stats: [{ value: '100 kg × 8', label: 'best set ever' }], lines: [], weeks: [] },
  STREAK,
  { kind: 'progress', kicker: 'Progress', title: '12 weeks in', stats: [], lines: ['Squat +20 kg', 'Row +10 kg'], weeks: [] },
];
const PHOTO: Backdrop = { kind: 'photo', uri: 'file:///cache/ImagePicker/a.jpg' };

const style = (node: { props: Record<string, unknown> }) => StyleSheet.flatten(node.props.style as never) as Record<string, any>;
type Node = { type: string; props: Record<string, unknown>; children: (Node | string)[] | null };
const all = (node: Node | null, out: Node[] = []): Node[] => {
  if (node === null || typeof node === 'string') return out;
  out.push(node);
  for (const child of node.children ?? []) if (typeof child !== 'string') all(child, out);
  return out;
};
let tree: Node[] = [];
const show = async (sticker: Sticker, width = 360, backdrop?: Backdrop) => {
  const shown = await render(<StickerImage sticker={sticker} width={width} backdrop={backdrop} testID="image" />);
  tree = all(shown.toJSON() as Node);
  return shown;
};
const texts = () => tree.filter((n) => n.type === 'Text').map((n) => (n.children ?? []).join(''));
const images = () => tree.filter((n) => n.type === 'Image');
/** The user's photo: an image of a file, not the app's own mark. */
const photos = () => images().filter((n) => typeof (n.props.source as { uri?: unknown })?.uri === 'string' && !String((n.props.source as { uri: string }).uri).includes('icon'));
/** The view right round a text: the record's mark is the one round its line. */
const holder = (words: string) => tree.find((n) => n.type === 'View' && (n.children ?? []).some((c) => typeof c !== 'string' && c.type === 'Text' && (c.children ?? []).join('') === words))!;

// K1 (K-1590, ADR-288): the app's name leads the card (it was the last line), and the record's move and its set are two pieces.
test.each(KINDS.map((s) => [s.kind, s] as const))("%s: every piece of its words is drawn, in order, the app's name first and where it is last", async (_, sticker) => {
  await show(sticker);

  const mark = sticker.mark ? [sticker.mark.label, sticker.mark.move, sticker.mark.set] : [];
  expect(texts()).toEqual([t('app.name'), sticker.kicker, sticker.title, ...mark, ...sticker.stats.flatMap((s) => [s.value, s.label]), ...sticker.lines, t('share.sticker.find')]);
});

// K1 (K-1590, ADR-288): the card is Demir's, dark unless the light ground is chosen (it was always the paper card).
test.each([
  ['dark', { kind: 'dark' }, palettes.dark],
  ['photo', PHOTO, palettes.dark],
  ['light', { kind: 'light' }, palettes.light],
] as [string, Backdrop, typeof palettes.dark][])('on %s: a flat card, its words, an orange kicker', async (_, backdrop, ink) => {
  await show(WORKOUT, 360, backdrop);

  expect(style(screen.getByTestId('card'))).toMatchObject({ backgroundColor: ink.surface, borderRadius: expect.any(Number) });
  expect(style(screen.getByText(WORKOUT.kicker)).color).toBe(ink.progressText);
  expect(style(screen.getByText(WORKOUT.title)).color).toBe(ink.text);
  expect(style(screen.getByText('4,280')).color).toBe(ink.text);
  expect(style(screen.getByText('kg lifted')).color).toBe(ink.muted);
});

test("the app's faces: the title, the record's move and set, the numbers and the app's name are condensed", async () => {
  await show(WORKOUT);

  for (const words of [WORKOUT.title, WORKOUT.mark!.move, WORKOUT.mark!.set, t('app.name')]) expect(style(screen.getByText(words))).toMatchObject(tokens.face.display);
  for (const value of ['52', '4,280', '14']) expect(style(screen.getByText(value)).fontFamily).toBe(tokens.face.displaySemiBold.fontFamily);
});

// K1 (K-1590, ADR-288): no highlighter; the record is told by its size and its orange label.
test("the record's set is the largest thing on the card; a record's label is orange, a baseline's is quiet", async () => {
  await show(WORKOUT);
  const size = (words: string) => style(screen.getByText(words)).fontSize as number;
  for (const words of [WORKOUT.title, WORKOUT.mark!.move, '4,280', t('app.name')]) expect(size(WORKOUT.mark!.set)).toBeGreaterThan(size(words));
  expect(style(screen.getByText(WORKOUT.mark!.label)).color).toBe(palettes.dark.progressText);

  await show({ ...WORKOUT, mark: { kind: 'baseline', label: 'Baseline set', text: 'Squat · 60 kg × 8', move: 'Squat', set: '60 kg × 8' } });
  expect(style(screen.getByText('Baseline set')).color).toBe(palettes.dark.muted);
});

test('a long set steps down in size to stay on one line, never with its reps on the next', async () => {
  // The face's own widths as shares of the size (SF, condensed, heavy, digits of one width), read from the font: a set is the sum of its parts.
  const WIDTHS: Record<string, number> = { ' ': 0.18, '.': 0.24, k: 0.51, g: 0.55, l: 0.24, b: 0.55, '×': 0.59, '+': 0.59 };
  const wide = (set: string) => [...set].reduce((sum, c) => sum + (WIDTHS[c] ?? 0.6), 0);
  for (const set of ['60 kg × 8', '100 kg × 8', '100 kg × 10', '102.5 kg × 10', '225.5 lb × 12', '+102.5 kg × 10', '1000 kg × 100']) {
    await show({ ...WORKOUT, mark: { ...WORKOUT.mark!, set } }, shareParams.storyWidth);
    expect(wide(set) * (style(screen.getByText(set)).fontSize as number)).toBeLessThanOrEqual(INNER);
    await screen.unmount();
  }
});

test('sizes in image units scaled to the width asked: the title at 1080 wide is the token, at 360 a third of it', async () => {
  await show(STREAK, shareParams.storyWidth);
  expect(style(screen.getByText(STREAK.title)).fontSize).toBe(tokens.type.shareTitle);

  await show(STREAK, shareParams.storyWidth / 3);
  expect(style(screen.getByText(STREAK.title)).fontSize).toBeCloseTo(tokens.type.shareTitle / 3, 5);
});

// K1 (K-1590, ADR-288): the mark and the name are the card's first row, at the left (they were its last, at the right): whoever sees it knows the app.
test("the app's mark beside its name, the card's first row: a picture the card's own label covers", async () => {
  for (const sticker of KINDS) {
    await show(sticker, shareParams.storyWidth);

    const mark = screen.getByTestId('app-mark');
    expect(mark.props.accessible).toBe(false);
    expect(style(mark)).toMatchObject({ width: CARD.mark, height: CARD.mark });
    expect(CARD.mark).toBeLessThanOrEqual(tokens.type.shareSign * 1.5);
    expect(style(holder(t('app.name')))).toMatchObject({ flexDirection: 'row', alignSelf: 'flex-start' });
  }
});

// K-1544: a way back to the app on every sticker, quiet at its foot: someone who sees it in a Story can find it.
test('every sticker says where the app is, its last line, small and muted', async () => {
  for (const sticker of KINDS) {
    await show(sticker, shareParams.storyWidth);
    expect(style(screen.getByText(t('share.sticker.find')))).toMatchObject({ color: palettes.dark.muted, fontSize: tokens.type.shareLabel });
    expect(texts().at(-1)).toBe(t('share.sticker.find'));
  }
});

describe('behind the card', () => {
  // K1 (K-1590, ADR-076 Ek 3): was a Story-sized image (9:16) with the card in its middle. The card is the whole image, as in the chosen frame.
  test.each([
    ['dark', palettes.dark],
    ['light', palettes.light],
  ] as const)('%s: the card is the whole image, edge to edge, at least 4:5 (share.json) and as tall as its words need', async (kind, ink) => {
    await show(WORKOUT, 360, { kind });

    const k = 360 / shareParams.storyWidth;
    const image = style(screen.getByTestId('image'));
    expect(image).toMatchObject({ width: 360, backgroundColor: ink.surface });
    expect(image.minHeight).toBeCloseTo(360 * (shareParams.cardHeight / shareParams.storyWidth), 5);
    expect(shareParams.cardHeight / shareParams.storyWidth).toBeCloseTo(5 / 4, 5);
    expect(image.height).toBeUndefined();
    expect(image.paddingHorizontal).toBeCloseTo(FRAME.side * k, 5);
    expect(photos()).toEqual([]);
  });

  test("a photo: a Story-sized image (9:16 from share.json), the card low inside its margins", async () => {
    await show(WORKOUT, 360, PHOTO);

    const k = 360 / shareParams.storyWidth;
    const image = style(screen.getByTestId('image'));
    expect(image).toMatchObject({ width: 360, justifyContent: 'flex-end' });
    expect(image.height).toBeCloseTo(360 * (shareParams.storyHeight / shareParams.storyWidth), 5);
    expect(image.paddingHorizontal).toBeCloseTo(FRAME.side * k, 5);
    expect(image.paddingBottom).toBeCloseTo(FRAME.foot * k, 5);
  });

  test('clear: the words alone, no ground and no card behind them, in the light ink a photo needs', async () => {
    await show(WORKOUT, 360, { kind: 'clear' });
    const frame = style(screen.getByTestId('image'));
    expect(frame.height).toBeUndefined();
    expect(frame.backgroundColor).toBeUndefined();
    expect(style(screen.getByTestId('card')).backgroundColor).toBeUndefined();
    // Every word in the full ink: a muted one is lost on a picture.
    for (const words of [WORKOUT.title, 'kg lifted', t('share.sticker.find')]) expect(style(screen.getByText(words)).color).toBe(palettes.dark.text);
    expect(photos()).toEqual([]);
  });

  test("a photo: the user's file, covering the image, under the card", async () => {
    await show(WORKOUT, 360, PHOTO);

    const [photo] = photos();
    expect(photo.props.source).toEqual({ uri: PHOTO.uri });
    expect(photo.props.resizeMode).toBe('cover');
    expect(style(screen.getByTestId('image')).justifyContent).toBe('flex-end');
    expect(style(photo)).toMatchObject({ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 });
  });

  test('none (the sticker alone): the card only, as tall as its words, on nothing; the words the same', async () => {
    await show(WORKOUT, 360);
    const alone = texts();
    const frame = style(screen.getByTestId('image'));
    expect(frame.height).toBeUndefined();
    expect(frame.backgroundColor).toBeUndefined();
    expect(frame.paddingBottom).toBeUndefined();

    await show(WORKOUT, 360, PHOTO);
    expect(texts()).toEqual(alone);
  });
});

test('each week is a cell in its own look: a spare week is not a missed one', async () => {
  await show(STREAK);
  const cells = screen.getAllByTestId('week').map((c) => JSON.stringify([style(c).backgroundColor, style(c).borderColor, style(c).borderWidth]));

  expect(cells).toHaveLength(4);
  expect(new Set(cells).size).toBe(4);
  expect(style(screen.getAllByTestId('week')[0]).width).toBeCloseTo(CARD.cellMax * (360 / shareParams.storyWidth), 5);
});

test('the image says what is on it (the user checks before it leaves the phone); its ref is the view the PNG is made from', async () => {
  const ref = createRef<View>();
  await render(<StickerImage ref={ref} sticker={WORKOUT} width={360} testID="image" />);

  expect(screen.getByLabelText(new RegExp(`${t('share.spoken')}.*${WORKOUT.kicker}.*${WORKOUT.title}.*52 minutes.*${WORKOUT.mark!.text}`))).toBeOnTheScreen();
  expect(ref.current).not.toBeNull();
  // Kept as a real view (not flattened away), so there is a view to capture.
  expect(screen.getByTestId('image').props.collapsable).toBe(false);
});

describe('the share code stays on the phone and away from the photos', () => {
  const uncommented = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const SHARE = path.resolve(__dirname, '../share');
  const FILES = [...fs.readdirSync(SHARE).map((name) => path.join(SHARE, name)), path.resolve(__dirname, '../app/workout-end.tsx')];
  /** A write to the server, a request of its own, an upload — the progress photos (K-614) or the camera roll: none may be named. */
  const FORBIDDEN = /\.(POST|PUT|PATCH|DELETE)\b|\bfetch\b|XMLHttpRequest|upload|sendBeacon|WebSocket|@\/photos|services\.photos|\bphotos\b|MediaLibrary|CameraRoll/;

  test('no file of it writes to the server, fetches, uploads or reads a photo', () => {
    expect(FILES.length).toBeGreaterThan(5);
    expect(FILES.filter((file) => FORBIDDEN.test(uncommented(fs.readFileSync(file, 'utf8')))).map((f) => path.basename(f))).toEqual([]);
  });

  test('the scan catches what it is for', () => {
    for (const bad of ["api.POST('/v1/x')", 'await fetch(url)', "import { x } from '@/photos/library'", 'const { photos } = useAppServices()', 'File.upload(u)']) {
      expect(FORBIDDEN.test(bad)).toBe(true);
    }
    expect(FORBIDDEN.test("api.GET('/v1/consistency')")).toBe(false);
    expect(FORBIDDEN.test('MediaLibrary.saveToLibraryAsync(uri)')).toBe(true);
    // The writing itself is in the scan: the device side lives under src/share.
    expect(FILES.map((f) => path.basename(f))).toContain('deviceShare.ts');
  });
});

// K1 (K-1590, ADR-288): the card is an image that leaves the phone, so its colours follow the ground chosen, never the phone's theme. Every ink
// it writes with reaches 4.5:1 on its card, in both looks. (Before: always the light palette, on paper and on a highlighter.)
test("the card's words read on it in both looks, whatever the phone's theme", () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'share', 'Sticker.tsx'), 'utf8');
  expect(source).not.toMatch(/useTheme/);
  const lum = (hex: string) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a: string, b: string) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  for (const look of [palettes.dark, palettes.light]) for (const ink of [look.text, look.muted, look.progressText]) expect(ratio(ink, look.surface)).toBeGreaterThanOrEqual(4.5);
});
