import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { OnSurface } from '@/components/Button';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/** One part of Progress (ADR-288): a flat block with its condensed heading, and a quiet word beside it. */
export function ProgressPart({ title, aside, testID, children }: { title: string; aside?: string; testID: string; children: ReactNode }) {
  const { color } = useTheme();
  // Built outside the JSX children (the raw-text guard reads them).
  const quiet = aside === undefined ? null : <Text style={[styles.aside, { color: color.muted }]}>{aside}</Text>;
  return (
    <View testID={testID} style={[styles.part, { backgroundColor: color.surface }]}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
          {title}
        </Text>
        {quiet}
      </View>
      <OnSurface.Provider value>{children}</OnSurface.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  part: { borderRadius: tokens.radius.card, padding: tokens.space.md, gap: tokens.space.sm },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: tokens.space.sm },
  title: { ...tokens.face.display, fontSize: tokens.type.heading },
  aside: { fontSize: tokens.type.bodySmall },
});
