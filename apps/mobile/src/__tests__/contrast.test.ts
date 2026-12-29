/**
 * Text on filled controls, and every text colour on its surface, must reach WCAG AA (4.5:1) in both themes and in the
 * workout's focus mode (ADR-094; ADR-070 before it), including the palette components receive inside the decision block
 * and on the three soft grounds. Marks (progress, edges) reach 3:1 (WCAG 1.4.11).
 */
import { inverse } from '@/theme/theme';
import { type Palette, palettes } from '@/theme/tokens';

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('the contrast formula', () => {
  test('matches known WCAG values', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrast('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
    expect(contrast('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
    expect(contrast('#007C8C', '#FFFFFF')).toBeCloseTo(4.93, 2); // ADR-070's stated ratio for its turquoise fill
  });

  test.each(Object.entries(palettes))('reads every %s value as six-digit hex (the formula needs it)', (_, p) => {
    for (const value of Object.values(p)) expect(value).toMatch(/^#[0-9A-F]{6}$/i);
  });
});

const surfaces: [string, Palette][] = [
  ['light', palettes.light],
  ['dark', palettes.dark],
  ['inverse light (inside the decision block)', inverse(palettes.light)],
  ['inverse dark (inside the decision block)', inverse(palettes.dark)],
];

describe.each(surfaces)('%s palette', (_, p) => {
  test.each(['text', 'textSecondary', 'muted'] as const)('%s reaches 4.5:1 on background and surface', (ink) => {
    expect(contrast(p[ink], p.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p[ink], p.surface)).toBeGreaterThanOrEqual(4.5);
  });

  // Raised controls (RIR and scale pickers) label in the text colour; muted text does not sit on them.
  test('text on a raised control reaches 4.5:1', () => {
    expect(contrast(p.text, p.raise)).toBeGreaterThanOrEqual(4.5);
  });

  test('text on the accent fill reaches 4.5:1', () => {
    expect(contrast(p.accent, p.onAccent)).toBeGreaterThanOrEqual(4.5);
  });

  test('text on the warning fill reaches 4.5:1', () => {
    expect(contrast(p.warn, p.onWarn)).toBeGreaterThanOrEqual(4.5);
  });

  test('text on the primary button reaches 4.5:1, and the button stands out from the page', () => {
    expect(contrast(p.cta, p.onCta)).toBeGreaterThanOrEqual(4.5);
    // A non-text control needs 3:1 against what is next to it (WCAG 1.4.11).
    expect(contrast(p.cta, p.background)).toBeGreaterThanOrEqual(3);
  });

  test('text on the soft accent ground reaches 4.5:1', () => {
    expect(contrast(p.text, p.accentSoft)).toBeGreaterThanOrEqual(4.5);
  });

  test('a selected chip (text fill, background label) reaches 4.5:1', () => {
    expect(contrast(p.text, p.background)).toBeGreaterThanOrEqual(4.5);
  });

  test('warning is a separate colour from the accent', () => {
    expect(p.warn).not.toBe(p.accent);
  });
});

describe.each(Object.entries(palettes))('%s decision block', (_, p) => {
  test('its text, secondary and muted text reach 4.5:1', () => {
    expect(contrast(p.decisionText, p.decisionBackground)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.decisionTextSecondary, p.decisionBackground)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.decisionMuted, p.decisionBackground)).toBeGreaterThanOrEqual(4.5);
  });

  test('the block accent as text on the block reaches 4.5:1', () => {
    expect(contrast(p.accentInk, p.decisionBackground)).toBeGreaterThanOrEqual(4.5);
  });
});

// K-807 (Accessibility Nutrition Labels › Sufficient Contrast): the accent and the warning are text too — "in use" on a
// gym, a failed save — on the page, in both themes.
describe.each(Object.entries(palettes))('%s accent and warning as text', (_, p) => {
  test('the accent reaches 4.5:1 on the soft accent ground (a selected option)', () => {
    expect(contrast(p.accent, p.accentSoft)).toBeGreaterThanOrEqual(4.5);
  });

  test.each(['accent', 'warn'] as const)('%s reaches 4.5:1 on background and surface', (ink) => {
    expect(contrast(p[ink], p.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p[ink], p.surface)).toBeGreaterThanOrEqual(4.5);
  });
});

test('nothing inside the decision block is drawn in the warning colour: the call is never a warning', () => {
  // inverse() keeps the warning's colour (a warning looks the same everywhere), so it may not appear on the block. A file
  // that puts something in the block builds it in variables too (the raw-text guard), so the whole file is held to it.
  const fs = jest.requireActual<typeof import('fs')>('fs');
  const path = jest.requireActual<typeof import('path')>('path');
  const walk = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? (e.name === '__tests__' ? [] : walk(path.join(dir, e.name))) : /\.tsx$/.test(e.name) ? [path.join(dir, e.name)] : [],
    );
  const block = walk(path.resolve(__dirname, '..')).filter((file) => /<(DecisionBlock|InverseSurface)\b|function DecisionBlock\b/.test(fs.readFileSync(file, 'utf8')));
  expect(block.length).toBeGreaterThan(2);
  const warned = block.filter((file) => /color\.warn|['"]warn['"]/.test(fs.readFileSync(file, 'utf8')));
  expect(warned.map((file) => path.relative(path.resolve(__dirname, '..'), file))).toEqual([]);
});

// K-816 (WCAG 1.4.11 Non-text Contrast, Apple's Sufficient Contrast): what shows that something is a control, or in what
// state it is, reaches 3:1 against what is next to it. Text-only filled cards keep their fill (ADR-070 #6): their words
// identify them; a field, a chip and a row of dots have no words that do, so their edge or mark does.
describe.each(surfaces)('%s palette: non-text parts of controls', (_, p) => {
  test('the control edge (text field box, unselected chip, outlined row) reaches 3:1 on the page and on a surface', () => {
    expect(contrast(p.edge, p.background)).toBeGreaterThanOrEqual(3);
    expect(contrast(p.edge, p.surface)).toBeGreaterThanOrEqual(3);
  });

  test('the accent (a selected ring, the current dot, a filled mark) reaches 3:1 on the page, a surface and the soft ground', () => {
    expect(contrast(p.accent, p.background)).toBeGreaterThanOrEqual(3);
    expect(contrast(p.accent, p.surface)).toBeGreaterThanOrEqual(3);
    expect(contrast(p.accent, p.accentSoft)).toBeGreaterThanOrEqual(3);
  });

  test('the filled part of a bar tells from the empty track (progress, the week segments)', () => {
    expect(contrast(p.accent, p.track)).toBeGreaterThanOrEqual(3);
  });
});

describe.each(Object.entries({ light: palettes.light, dark: palettes.dark }))('%s palette: edge on a raised control', (_, p) => {
  test('the edge reaches 3:1 on the raised ground too', () => {
    expect(contrast(p.edge, p.raise)).toBeGreaterThanOrEqual(3);
  });
});

// ADR-160 #5: the muscle map on a card read as an empty card before a set was done (the body and the planned muscle at 1.0:1 on the
// sand). Each step of the map tells from the card and from the next: the body, planned, partly done, done. The legend's words say which.
describe.each(Object.entries({ light: palettes.light, dark: palettes.dark }))('%s palette: the muscle map on a card', (_, p) => {
  test('the body and a planned muscle each show on the card, and planned tells from the body and from partly done', () => {
    expect(contrast(p.mapBody, p.surface)).toBeGreaterThanOrEqual(1.25);
    expect(contrast(p.mapPlanned, p.surface)).toBeGreaterThanOrEqual(1.3);
    expect(contrast(p.mapPlanned, p.mapBody)).toBeGreaterThanOrEqual(1.05);
    expect(contrast(p.accentMid, p.mapPlanned)).toBeGreaterThanOrEqual(1.3);
    expect(contrast(p.accent, p.accentMid)).toBeGreaterThanOrEqual(1.3);
  });
});

// A selected state drawn as a soft fill alone is 1.1:1 on the page; the ring of the accent carries it.
describe.each(Object.entries(palettes))('%s palette: a soft accent ground that is a control', (_, p) => {
  test('the soft ground alone is not enough on the page (1.4.11): the accent ring around it is', () => {
    expect(contrast(p.accentSoft, p.background)).toBeLessThan(3);
    expect(contrast(p.accent, p.background)).toBeGreaterThanOrEqual(3);
  });
});

// Evre 7 A: the macro colours are drawn as dots and bars beside their letters, on the page and on a card (never inside the decision block).
describe.each(Object.entries(palettes))('%s palette: the macro colours', (_, p) => {
  test.each(['macroProtein', 'macroCarbs', 'macroFat'] as const)('%s reaches 4.5:1 on background and surface', (macro) => {
    expect(contrast(p[macro], p.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p[macro], p.surface)).toBeGreaterThanOrEqual(4.5);
  });

  test('the three macro colours are three different colours', () => {
    expect(new Set([p.macroProtein, p.macroCarbs, p.macroFat]).size).toBe(3);
  });
});

// ADR-094 §1: the three soft grounds group things (time, the day, a suggestion); text and the accent read on each of them.
const tints = ['tintTime', 'tintDay', 'tintSuggest'] as const;
describe.each(Object.entries({ light: palettes.light, dark: palettes.dark }))('%s palette: the soft grounds', (_, p) => {
  test.each(tints)('text, muted text, the accent and the progress label reach 4.5:1 on %s', (tint) => {
    for (const ink of ['text', 'textSecondary', 'muted', 'accent', 'progressText'] as const) {
      expect(contrast(p[ink], p[tint])).toBeGreaterThanOrEqual(4.5);
    }
  });

  test.each(tints)('the edge of a control reaches 3:1 on %s', (tint) => {
    expect(contrast(p.edge, p[tint])).toBeGreaterThanOrEqual(3);
  });
});

// ADR-094 §1: coral marks where you are and how far you came (today, the walked part of the week, a progress bar's fill).
describe.each(Object.entries({ light: palettes.light, dark: palettes.dark }))('%s palette: progress', (_, p) => {
  test('the progress mark reaches 3:1 on the page, a surface, each soft ground and the empty track', () => {
    for (const ground of ['background', 'surface', 'track', ...tints] as const) {
      expect(contrast(p.progress, p[ground])).toBeGreaterThanOrEqual(3);
    }
  });

  test('the progress label reaches 4.5:1 on the page and a surface', () => {
    expect(contrast(p.progressText, p.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.progressText, p.surface)).toBeGreaterThanOrEqual(4.5);
  });
});

// ADR-288 §1: a set done is green, the set to do now has its cells inverted and an orange tick, a set to come an outlined empty box.
describe.each(Object.entries({ light: palettes.light, dark: palettes.dark }))('%s palette: the set table', (_, p) => {
  test('words on a set done, its tick and the arrow of a weight going up reach their ratios', () => {
    expect(contrast(p.onDone, p.done)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.onDoneMark, p.doneMark)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.doneMark, p.done)).toBeGreaterThanOrEqual(3);
    // The strip over a workout: an exercise done, straight on the page.
    expect(contrast(p.doneMark, p.background)).toBeGreaterThanOrEqual(3);
    for (const ground of ['background', 'surface'] as const) expect(contrast(p.up, p[ground])).toBeGreaterThanOrEqual(4.5);
  });

  test('the cells of the set to do now, and the previous set beside them, are read', () => {
    expect(contrast(p.background, p.text)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.muted, p.raise)).toBeGreaterThanOrEqual(4.5);
  });

  test('the tick of the set to do now stands out from the block (3:1)', () => {
    expect(contrast(p.cta, p.surface)).toBeGreaterThanOrEqual(3);
  });
});
