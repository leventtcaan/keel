/**
 * The preview (K-975, ADR-076 #8 and Ek 3): the card's own shape, 9:16 with a photo, and the real image shown smaller, never a second drawing.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { PixelRatio, StyleSheet } from 'react-native';

import { shareParams } from '@/share/params';
import { Preview } from '@/share/Preview';
import type { Backdrop } from '@/share/Sticker';
import type { Sticker } from '@/share/stickers';

const STICKER: Sticker = { kind: 'streak', kicker: 'Weeks on track', title: '11 of 12', stats: [], lines: [], weeks: ['ON_TRACK', 'SPARE'] };

type Node = { type: string; props: Record<string, unknown>; children: (Node | string)[] | null };
const views = (node: Node | null, out: Node[] = []): Node[] => {
  if (node === null || typeof node === 'string') return out;
  if (node.type === 'View') out.push(node);
  for (const child of node.children ?? []) if (typeof child !== 'string') views(child, out);
  return out;
};
const style = (node: Node) => StyleSheet.flatten(node.props.style) as Record<string, any>;

async function shown(backdrop: Backdrop = { kind: 'dark' }) {
  const { toJSON } = await render(<Preview sticker={STICKER} backdrop={backdrop} width={240} imageRef={{ current: null }} />);
  const [frame, image] = views(toJSON() as Node);
  return { frame: style(frame), image: style(image) };
}

test('a clear card, as tall as its words, stands at the foot of the frame, where the others stand', async () => {
  const { image } = await shown({ kind: 'clear' });
  expect(image).toMatchObject({ bottom: 0, transformOrigin: 'bottom left' });
  expect(image.top).toBeUndefined();
});

test('the frame has an edge: a light image is told from a light page', async () => {
  const { frame } = await shown();
  expect(frame).toMatchObject({ borderWidth: expect.any(Number), borderColor: expect.any(String) });
});

// K1 (K-1590, ADR-076 Ek 3): was 9:16 on every ground.
test.each(['dark', 'light', 'clear'] as const)('on %s the frame is the card, 4:5 at the width asked', async (kind) => {
  const { frame } = await shown({ kind });
  expect(frame.width).toBe(240);
  expect(frame.height).toBeCloseTo((240 * shareParams.cardHeight) / shareParams.storyWidth, 5);
});

test('with a photo the frame is 9:16 at the width asked', async () => {
  const { frame } = await shown({ kind: 'photo', uri: 'file:///a.jpg' });
  expect(frame.width).toBe(240);
  expect(frame.height).toBeCloseTo((240 * shareParams.storyHeight) / shareParams.storyWidth, 5);
});

test('the image is drawn at the size whose pixels are the width in share.json, and scaled to the frame', async () => {
  const { image } = await shown({ kind: 'dark' });
  const drawn = shareParams.storyWidth / PixelRatio.get();

  expect(image.width).toBeCloseTo(drawn, 5);
  expect(image.transform).toEqual([{ scale: 240 / drawn }]);
  expect(image).toMatchObject({ top: 0, transformOrigin: 'top left' }); // a backdrop fills the frame
});

test('a card taller than that is shown whole, never cut', async () => {
  await render(<Preview sticker={STICKER} backdrop={{ kind: 'dark' }} width={240} imageRef={{ current: null }} />);
  const drawn = shareParams.storyWidth / PixelRatio.get();
  await fireEvent(screen.getByTestId('preview-image'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: drawn, height: drawn * 1.5 } } });
  expect(StyleSheet.flatten(screen.getByTestId('preview').props.style).height).toBeCloseTo(360, 5);
});
