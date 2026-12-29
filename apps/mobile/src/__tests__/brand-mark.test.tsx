/**
 * The paywall's small app icon is the icon of ADR-288 §4 (the condensed "n." on orange), drawn from the approved icon's own shape: the
 * path comes from docs/magaza/icon/v3-demir/icon.svg, the colours from the orange and ink tokens, which the drawing's own must equal.
 */
import { render, screen } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { processColor } from 'react-native';
import { join } from 'path';

import { BrandMark } from '@/subscription/BrandMark';
import { palettes } from '@/theme/tokens';

const svg = readFileSync(join(__dirname, '../../../../docs/magaza/icon/v3-demir/icon.svg'), 'utf8');
const approvedPath = (svg.match(/<path[^>]* d="([^"]+)"/) ?? [])[1]?.replace(/\s+/g, ' ').trim();
// react-native-svg hands a fill to the native side as a processed colour.
const filled = (hex: string) => ({ type: 0, payload: processColor(hex) });

// K1 (ADR-288 §4, Levent chose "A · Harf", 29 Dec): was ADR-097's paper tile, serif petrol n and round coral dot.
test('the mark is the approved icon: an orange tile, the ink letter and its square stop from the approved path, in both themes', async () => {
  await render(<BrandMark />);
  expect(screen.getByTestId('brand-mark')).toBeOnTheScreen();
  // Every drawn shape's props, top to bottom (react-native-svg renders host nodes in tests).
  const shapes: Record<string, unknown>[] = [];
  const walk = (node: unknown) => {
    if (node === null || typeof node !== 'object') return;
    const { props, children } = node as { props: Record<string, unknown>; children: unknown[] | null };
    shapes.push(props);
    (children ?? []).forEach(walk);
  };
  [screen.toJSON()].flat().forEach(walk);
  const find = (match: (props: Record<string, unknown>) => boolean) => shapes.find(match) as Record<string, any>;
  const rect = find((props) => props.width === 1024 && props.height === 1024);
  expect(rect.fill).toEqual(filled(palettes.dark.cta));
  const paths = shapes.filter((props) => typeof props.d === 'string') as Record<string, any>[];
  expect(paths.map((path) => path.d.replace(/\s+/g, ' ').trim())).toEqual([approvedPath]);
  expect(paths[0].fill).toEqual(filled(palettes.light.text));
});

test("the drawing's two colours are the palette's", () => {
  expect(svg.match(/fill="(#\w+)"/g)).toEqual([`fill="${palettes.dark.cta}"`, `fill="${palettes.light.text}"`]);
});
