/**
 * The visual language ADR-288 decided ("Demir", replaces ADR-094), held where it is easy to lose in a later edit: a flat page,
 * square blocks, large condensed system numbers, orange for the action and progress, green for done, no capitals.
 */
import { fontAssets } from '@/theme/fonts';
import * as tokenModule from '@/theme/tokens';
import { palettes, tokens } from '@/theme/tokens';

test('the colours of ADR-070 and of the warm notebook are gone from both palettes', () => {
  const values = [...Object.values(palettes.light), ...Object.values(palettes.dark)].map((v) => v.toUpperCase());
  const old070 = ['#007684', '#007C8C', '#2EE6D6', '#35D7CF', '#0B0C0C', '#B0129A'];
  const old094 = ['#F7F5F0', '#F1ECE3', '#CF6647', '#F08C70', '#E8F0EA', '#24221F'];
  for (const old of [...old070, ...old094]) expect(values).not.toContain(old);
});

test('a flat page with a card told from it by its colour (ADR-288 §1)', () => {
  expect(palettes.light.background).toBe('#E9EAEB');
  expect(palettes.light.surface).toBe('#FFFFFF');
  expect(palettes.light.text).toBe('#0D0D0E');
  expect(palettes.dark.background).toBe('#0A0A0B');
  expect(palettes.dark.surface).toBe('#18191B');
  expect(palettes.dark.text).toBe('#F7F7F5');
});

test('orange is the action, with near-black words on its fill, and a deeper orange as words (ADR-288 §1)', () => {
  expect(palettes.light.cta).toBe('#E9510F');
  expect(palettes.dark.cta).toBe('#FF6B2C');
  expect(palettes.light.accent).toBe('#AD3A05');
  expect(palettes.dark.accent).toBe('#FF8A55');
  for (const p of [palettes.light, palettes.dark]) expect(p.onCta).toBe('#160700');
});

test('orange is progress too, never the warning (ADR-288 §1)', () => {
  expect(palettes.light.progress).toBe('#D94C0C');
  expect(palettes.light.progressText).toBe('#AD3A05');
  expect(palettes.dark.progress).toBe('#FF6B2C');
  for (const p of [palettes.light, palettes.dark]) {
    expect(p.progress).not.toBe(p.warn);
    expect(p.progressText).not.toBe(p.warn);
  }
});

test('green says done and nothing else: a colour of its own in both themes (ADR-288 §1)', () => {
  expect(palettes.light.done).toBe('#D3F0DF');
  expect(palettes.dark.done).toBe('#143823');
  for (const p of [palettes.light, palettes.dark]) {
    const greens = [p.done, p.onDone, p.doneMark, p.up];
    for (const other of [p.accent, p.cta, p.progress, p.warn]) expect(greens).not.toContain(other);
  }
});

test('no inverted block: the decision sits on the page (kept from ADR-094)', () => {
  for (const p of [palettes.light, palettes.dark]) {
    expect(p.decisionBackground).toBe(p.background);
    expect(p.decisionText).toBe(p.text);
    expect(p.accentInk).toBe(p.accent);
  }
});

test('warnings keep their own colours, apart from the accent and from progress (kept from ADR-094)', () => {
  expect(palettes.light.warn).toBe('#B3261E');
  expect(palettes.dark.warn).toBe('#FF8A80');
});

// K1 (K-1510, ADR-094 Ek 10): was "focus mode is the dark palette with the same roles (ADR-094 §4)". No palette of its own for the
// workout any more: it takes the person's theme.
test('no forced palette for the workout: two themes, nothing else (ADR-094 Ek 10)', () => {
  expect(Object.keys(palettes)).toEqual(['light', 'dark']);
  expect(Object.keys(tokenModule)).not.toContain('focusPalette');
});

test('headings and numbers speak in the condensed system face, heavy; nothing to load (ADR-288 §2)', () => {
  // React Native 0.86.3 gives this family name the condensed trait (RCTFontUtils.mm, checked 2026-12-29).
  expect(tokens.font.display).toBe('SystemCondensed');
  expect(tokens.font.displayBold).toBe('SystemCondensed');
  expect(tokens.font.displaySemiBold).toBe('SystemCondensed');
  expect(Object.keys(fontAssets)).toEqual([]);
  expect(tokens.face.display).toEqual({ fontFamily: 'SystemCondensed', fontWeight: tokens.weight.heavy });
  expect(tokens.face.displayBold.fontFamily).toBe('SystemCondensed');
});

test('body text is 17 pt and nothing goes under 11 (kept from ADR-070 #5)', () => {
  expect(tokens.type.body).toBe(17);
  const screenSizes = Object.entries(tokens.type).filter(([name]) => !name.startsWith('share'));
  for (const [, size] of screenSizes) expect(size).toBeGreaterThanOrEqual(tokens.type.min);
});

test('shapes: square blocks of 6, cells 3 to 4, a sheet 10, the primary button 52 tall, touch targets 44 (ADR-288 §3)', () => {
  expect(tokens.radius.card).toBe(6);
  expect(tokens.radius.button).toBe(6);
  expect(tokens.radius.cell).toBe(3);
  expect(tokens.radius.check).toBe(4);
  expect(tokens.radius.sheet).toBe(10);
  expect(tokens.size.primaryButton).toBe(52);
  expect(tokens.size.touch).toBeGreaterThanOrEqual(44);
});
