import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/** A bar of the welcome's picture, part of the way to its target. Apart from the picture, whose set table has the action colour (ADR-094 #1). */
export function SampleBar({ share, thick = false }: { share: number; thick?: boolean }) {
  const { color } = useTheme();
  return (
    <View style={[styles.track, thick ? styles.thick : styles.thin, { backgroundColor: color.track }]}>
      <View style={[styles.fill, { width: `${Math.round(share * 100)}%`, backgroundColor: color.progress }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { overflow: 'hidden', borderRadius: tokens.radius.track },
  thick: { height: tokens.space.sm },
  thin: { height: tokens.space.xs },
  fill: { height: '100%' },
});
