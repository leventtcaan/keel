import { StyleSheet } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/**
 * The screen's heading; in the condensed face, sentence case (ADR-288 §2). `accent` is a second line in the accent colour (the
 * paywall's "for 2 weeks"); `label` is what a screen reader says of both lines together.
 */
export function ScreenTitle({ children, accent, label }: { children: string; accent?: string; label?: string }) {
  const { color } = useTheme();
  return (
    <Text accessibilityRole="header" accessibilityLabel={label} style={[styles.title, { color: color.text }]}>
      {children}
      {accent !== undefined && (
        <>
          {'\n'}
          {/* Its own size too: without one it would grow as a reading text does, past the title it stands in. */}
          <Text style={[styles.title, { color: color.accent }]}>{accent}</Text>
        </>
      )}
    </Text>
  );
}

const styles = StyleSheet.create({
  title: { ...tokens.face.display, fontSize: tokens.type.screenTitle },
});
