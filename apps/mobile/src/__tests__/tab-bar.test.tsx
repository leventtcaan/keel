/**
 * The tab bar is the system layer (ADR-016): native tabs, neutral — no custom background — and the brand colour only
 * on the selected tab. The native view is replaced by a recorder so the props given to it can be checked.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import TabsLayout from '@/app/(tabs)/_layout';
import { t } from '@/copy';
import { ADD, TABS } from '@/navigation/tabs';
import { ThemeProvider } from '@/theme/theme';
import { type ColorScheme, palettes } from '@/theme/tokens';

type MockKids = { children?: ReactNode };

const mockBar: { props?: Record<string, unknown> } = {};
const mockTriggers: { name: string; label?: string; icon?: unknown }[] = [];
const mockAdd: { props?: Record<string, unknown> } = {};
const mockGo = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (to: unknown) => mockGo('push', to), navigate: (to: unknown) => mockGo('navigate', to) } }));

jest.mock('expo-router/unstable-native-tabs', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  function Label({ children }: MockKids) {
    return <>{children}</>;
  }
  function Icon() {
    return null;
  }
  function Trigger({ name, children, ...rest }: MockKids & { name: string }) {
    if (name === 'add') mockAdd.props = rest;
    const entry: { name: string; label?: string; icon?: unknown } = { name };
    React.Children.forEach(children, (child) => {
      if (!React.isValidElement(child)) return;
      const props = child.props as Record<string, unknown>;
      if (child.type === Label) entry.label = String(props.children);
      if (child.type === Icon) entry.icon = props.sf;
    });
    mockTriggers.push(entry);
    return null;
  }
  Trigger.Label = Label;
  Trigger.Icon = Icon;
  function NativeTabs({ children, ...props }: MockKids & Record<string, unknown>) {
    mockBar.props = props;
    React.Children.forEach(children, (child) => {
      if (React.isValidElement(child)) Trigger(child.props as MockKids & { name: string });
    });
    return null;
  }
  NativeTabs.Trigger = Trigger;
  return { NativeTabs };
});

// The layout also asks the server whether to ask about coming back (K-981); that is return-prompt.test.tsx's and navigation.test.tsx's.
jest.mock('@/return/useReturnPrompt', () => ({ useReturnPrompt: () => {} }));

beforeEach(() => {
  mockBar.props = undefined;
  mockTriggers.length = 0;
  mockAdd.props = undefined;
  mockGo.mockClear();
});

describe.each(['light', 'dark'] as ColorScheme[])('%s theme', (scheme) => {
  test('only the selected tab carries the brand colour; the bar keeps the system background', async () => {
    await render(
      <ThemeProvider scheme={scheme}>
        <TabsLayout />
      </ThemeProvider>,
    );
    expect(mockBar.props?.tintColor).toBe(palettes[scheme].accent);
    expect(mockBar.props?.backgroundColor).toBeUndefined();
    expect(mockBar.props?.blurEffect).toBeUndefined();
  });
});

// K1 (K-1586, ADR-286): the "+" is the bar's last item, after the four tabs.
test('one trigger per tab, in order, labelled from en.json, each with a symbol', async () => {
  await render(
    <ThemeProvider scheme="light">
      <TabsLayout />
    </ThemeProvider>,
  );
  expect(mockTriggers).toEqual([
    ...TABS.map((tab) => ({ name: tab.name, label: t(tab.titleKey), icon: tab.icon })),
    { name: ADD.name, label: t(ADD.titleKey), icon: ADD.icon },
  ]);
});

describe('the "+" beside the tabs (K-1586, ADR-286)', () => {
  const openSheet = async () => {
    await render(
      <ThemeProvider scheme="light">
        <TabsLayout />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId('add-sheet')).toBeNull();
    const { tabPress } = mockAdd.props?.listeners as { tabPress: () => void };
    await act(async () => tabPress());
  };

  test("the system's separate circle, never a page: it cannot be selected, and a screen reader hears its name", async () => {
    await openSheet();
    expect(mockAdd.props).toMatchObject({ role: 'search', disabled: true, accessibilityLabel: t('tabs.add') });
    expect(screen.getByTestId('add-sheet')).toBeOnTheScreen();
    expect(screen.getAllByRole('button').map((one) => one.props.accessibilityLabel)).toEqual([
      t('modal.dismiss'), 'Log food', 'Scan barcode', 'Start workout', 'Log weight',
    ]);
  });

  test.each([
    ['food', ['push', '/meal']],
    ['barcode', ['push', { pathname: '/meal', params: { scan: '1' } }]],
    ['workout', ['navigate', '/train']],
    ['weight', ['push', '/weigh-in']],
  ])('%s: one tap opens it, and the sheet is gone', async (door, to) => {
    await openSheet();
    await fireEvent.press(screen.getByTestId(`add-${door}`));
    expect(mockGo.mock.calls).toEqual([to]);
    expect(screen.queryByTestId('add-sheet')).toBeNull();
  });
});
