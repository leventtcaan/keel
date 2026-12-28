/**
 * The theme is the person's choice, the phone's own until they pick (ADR-288); System follows the phone. The decision block
 * flips it (inverse surface) and the workout's focus mode is always dark (ADR-070 #4).
 */
import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { InverseSurface, inverse, ThemeProvider, useTheme } from '@/theme/theme';
import { palettes } from '@/theme/tokens';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: jest.fn(() => 'light'),
}));
const mockScheme = useColorScheme as jest.Mock;

function inProvider() {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <ThemeProvider>{children}</ThemeProvider>;
  };
}

test.each(['light', 'dark'] as const)('nothing chosen: the phone decides (%s) (ADR-288)', async (phone) => {
  mockScheme.mockReturnValue(phone);
  const { result } = await renderHook(() => useTheme(), { wrapper: inProvider() });
  expect(result.current.scheme).toBe(phone);
  expect(result.current.color).toEqual(palettes[phone]);
});

test.each([
  ['light', 'dark'],
  ['dark', 'light'],
] as const)('choosing %s overrides a phone set to %s', async (choice, phone) => {
  mockScheme.mockReturnValue(phone);
  const { result } = await renderHook(() => useTheme(), {
    wrapper: ({ children }: { children: ReactNode }) => <ThemeProvider appearance={choice}>{children}</ThemeProvider>,
  });
  expect(result.current.scheme).toBe(choice);
  expect(result.current.color).toEqual(palettes[choice]);
});

test.each([
  ['light', palettes.light],
  ['dark', palettes.dark],
] as const)('System follows the phone: %s', async (scheme, palette) => {
  mockScheme.mockReturnValue(scheme);
  const { result } = await renderHook(() => useTheme(), {
    wrapper: ({ children }: { children: ReactNode }) => <ThemeProvider appearance="system">{children}</ThemeProvider>,
  });
  expect(result.current.scheme).toBe(scheme);
  expect(result.current.color).toEqual(palette);
});

test('System with an unspecified phone setting falls back to light', async () => {
  mockScheme.mockReturnValue('unspecified');
  const { result } = await renderHook(() => useTheme(), {
    wrapper: ({ children }: { children: ReactNode }) => <ThemeProvider appearance="system">{children}</ThemeProvider>,
  });
  expect(result.current.scheme).toBe('light');
});

// K1 (K-1510, ADR-094 Ek 10): was "focus mode is dark whatever the choice". There is no forced mode any more: the choice holds
// everywhere, read through the same provider (the workout's own test checks its page in both themes).
test.each(['light', 'dark'] as const)('the choice holds for every screen under the provider (%s)', async (choice) => {
  mockScheme.mockReturnValue(choice === 'light' ? 'dark' : 'light');
  const { result } = await renderHook(() => useTheme(), {
    wrapper: ({ children }: { children: ReactNode }) => <ThemeProvider appearance={choice}>{children}</ThemeProvider>,
  });
  expect(result.current.scheme).toBe(choice);
  expect(result.current.color).toEqual(palettes[choice]);
});

test('an explicit scheme overrides the phone setting', async () => {
  mockScheme.mockReturnValue('light');
  const { result } = await renderHook(() => useTheme(), {
    wrapper: ({ children }: { children: ReactNode }) => <ThemeProvider scheme="dark">{children}</ThemeProvider>,
  });
  expect(result.current.color).toEqual(palettes.dark);
});

test('useTheme outside a provider fails loudly instead of guessing a palette', async () => {
  const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    await expect(renderHook(() => useTheme())).rejects.toThrow(/ThemeProvider/);
  } finally {
    quiet.mockRestore();
  }
});

describe.each(Object.entries(palettes))('inverse of the %s palette', (_, p) => {
  const inv = inverse(p);

  test('text, surfaces, lines and accent take the decision-block values; nothing else changes', () => {
    expect(inv).toEqual({
      ...p,
      background: p.decisionBackground,
      // The block has no separate surface: a card or chip inside it sits on the block itself.
      surface: p.decisionBackground,
      raise: p.decisionLine,
      text: p.decisionText,
      textSecondary: p.decisionTextSecondary,
      muted: p.decisionMuted,
      line: p.decisionLine,
      track: p.decisionLine,
      accent: p.accentInk,
      onAccent: p.onAccentInk,
      // A primary button inside the block takes the block's accent (petrol: the block is the page under ADR-094).
      cta: p.accentInk,
      onCta: p.onAccentInk,
      // A selection keeps its soft petrol ground inside the block (ADR-094 §1).
      accentSoft: p.accentSoft,
    });
  });

  test('warnings keep their colour inside the block', () => {
    expect(inv.warn).toBe(p.warn);
  });
});

test('InverseSurface gives its children the inverse palette', async () => {
  const { result } = await renderHook(() => useTheme(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ThemeProvider appearance="dark">
        <InverseSurface>{children}</InverseSurface>
      </ThemeProvider>
    ),
  });
  expect(result.current.color).toEqual(inverse(palettes.dark));
  expect(result.current.scheme).toBe('dark');
});
