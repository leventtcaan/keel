import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text as RNText } from 'react-native';

import { Button } from '@/components/Button';
import { Panel } from '@/components/Panel';
import { ThemeProvider } from '@/theme/theme';
import { palettes } from '@/theme/tokens';

const show = (ui: React.ReactElement) => render(<ThemeProvider scheme="light">{ui}</ThemeProvider>);
const ground = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style).backgroundColor;

describe('Panel (K-1511)', () => {
  test('its title is a header, with the aside beside it', async () => {
    await show(
      <Panel title="Why" aside="3 weeks" testID="p">
        <RNText>body</RNText>
      </Panel>,
    );
    expect(screen.getByRole('header', { name: 'Why' })).toBeOnTheScreen();
    expect(screen.getByText('3 weeks')).toBeOnTheScreen();
    expect(screen.getByText('body')).toBeOnTheScreen();
  });

  test('the tint picks the ground: sand by default, the time ground on request', async () => {
    await show(
      <>
        <Panel testID="day">
          <RNText>a</RNText>
        </Panel>
        <Panel tint="time" testID="time">
          <RNText>b</RNText>
        </Panel>
      </>,
    );
    expect(ground('day')).toBe(palettes.light.surface);
    expect(ground('time')).toBe(palettes.light.tintTime);
  });

  test('no title, no header', async () => {
    await show(
      <Panel aside="alone">
        <RNText>body</RNText>
      </Panel>,
    );
    expect(screen.queryByRole('header')).toBeNull();
    expect(screen.queryByText('alone')).toBeNull();
  });

  test('a secondary button inside takes the raised fill, so it does not vanish into the sand (the Go to chips on the call)', async () => {
    await show(
      <>
        <Panel>
          <Button label="Inside" variant="secondary" size="sm" onPress={() => {}} />
        </Panel>
        <Button label="Outside" variant="secondary" size="sm" onPress={() => {}} />
      </>,
    );
    const fill = (name: string) => StyleSheet.flatten(screen.getByRole('button', { name }).props.style).backgroundColor;
    expect(fill('Inside')).toBe(palettes.light.raise);
    expect(fill('Outside')).toBe(palettes.light.surface);
  });
});
