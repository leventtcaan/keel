/**
 * The paywall's small app icon is the icon of ADR-097 (the warm notebook's "n." on paper), drawn from the approved icon's own
 * shapes: the path and the dot come from docs/magaza/icon/v2-defter/icon.svg, the colours from the paper, petrol and coral tokens.
 */
import { render, screen } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { processColor } from 'react-native';
import { join } from 'path';

import { BrandMark } from '@/subscription/BrandMark';
import { palettes } from '@/theme/tokens';

const svg = readFileSync(join(__dirname, '../../../../docs/magaza/icon/v2-defter/icon.svg'), 'utf8');
const approvedPath = (svg.match(/<path[^>]*d="([^"]+)"/) ?? [])[1]?.replace(/\s+/g, ' ').trim();
// react-native-svg hands a fill to the native side as a processed colour.
const filled = (hex: string) => ({ type: 0, payload: processColor(hex) });
const approvedDot = svg.match(/<circle cx="(\d+)" cy="(\d+)" r="(\d+)"/);

test("the mark is ADR-097's icon: paper tile, petrol n from the approved path, coral dot", async () => {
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
  expect(rect.fill).toEqual(filled(palettes.light.background));
  const path = find((props) => typeof props.d === 'string');
  expect(path.d.replace(/\s+/g, ' ').trim()).toBe(approvedPath);
  expect(path.fill).toEqual(filled(palettes.light.accent));
  const dot = find((props) => props.r !== undefined);
  expect([String(dot.cx), String(dot.cy), String(dot.r)]).toEqual(approvedDot?.slice(1, 4));
  expect(dot.fill).toEqual(filled(palettes.light.progress));
});
