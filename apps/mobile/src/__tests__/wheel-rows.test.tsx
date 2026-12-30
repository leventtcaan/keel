/**
 * A wheel's column is a few hundred rows, all mounted (Wheel.tsx). A step changes two of them: the row left and the row reached.
 * Drawing the others again too made every step, and every other answer on the page, cost the whole column (K-1591).
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { Wheel } from '@/onboarding/Wheel';
import { ThemeProvider } from '@/theme/theme';

const mockDrawn: string[] = [];
jest.mock('@/components/Text', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Text: ({ children, ...props }: { children: string }) => {
      mockDrawn.push(children);
      return <Text {...props}>{children}</Text>;
    },
  };
});

const VALUES = Array.from({ length: 300 }, (_, i) => 40 + i);
function Page() {
  const [value, setValue] = useState(100);
  return <Wheel label="Weight" values={VALUES} value={value} format={(v) => `${v} kg`} onChange={setValue} />;
}

test('a step draws the row left and the row reached again, no other', async () => {
  await render(
    <ThemeProvider scheme="light">
      <Page />
    </ThemeProvider>,
  );
  expect(mockDrawn.filter((text) => text.endsWith(' kg'))).toHaveLength(VALUES.length);
  mockDrawn.length = 0;
  await fireEvent(screen.getByRole('adjustable', { name: 'Weight' }), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
  expect(mockDrawn.filter((text) => text.endsWith(' kg'))).toEqual(['100 kg', '101 kg']);
});
