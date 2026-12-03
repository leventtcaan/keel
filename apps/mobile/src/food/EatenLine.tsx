import { StyleSheet } from 'react-native';

import { Text } from '@/components/Text';
import { t } from '@/copy';
import { formatNumber } from '@/copy/format';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Props = { value: number; unit: string; testID: string };

/**
 * What was eaten of one number, written under its bar (K-1412: the owner saw only "left"). The target is not repeated here (ADR-270):
 * it stands once, in the Targets line, with the one way to change it. The number is the server's, the middle of its range (ADR-090 #5).
 */
export function EatenLine({ value, unit, testID }: Props) {
  const { color } = useTheme();
  return (
    <Text testID={testID} style={[styles.text, { color: color.textSecondary }]}>
      {t('food.eatenLine.text', { value: formatNumber(value), unit })}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: tokens.type.bodySmall, fontVariant: ['tabular-nums'] },
});
