import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { OnSurface } from '@/components/Button';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Props = {
  /** The group's heading, in the serif voice, inside the card. Already translated. */
  title?: string;
  /** A quiet label at the right of the title line. Already translated; shown only with a title. */
  aside?: string;
  /** The ground: the sand card for a group of the day (default), the soft green one for time and history (a chart, past things). */
  tint?: 'day' | 'time';
  testID?: string;
  children: ReactNode;
};

/** A titled group as a soft rounded card (ADR-094 §3): the sand card with its serif heading inside, as the tabs draw theirs. */
export function Panel({ title, aside, tint = 'day', testID, children }: Props) {
  const { color } = useTheme();
  // Built outside the JSX children (the raw-text guard reads them).
  const note = aside === undefined ? null : <Text style={[styles.aside, { color: color.muted }]}>{aside}</Text>;
  const head =
    title === undefined ? null : (
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
          {title}
        </Text>
        {note}
      </View>
    );
  return (
    <View testID={testID} style={[styles.card, { backgroundColor: tint === 'time' ? color.tintTime : color.surface }]}>
      {head}
      {/* A secondary button on the sand would be the card's own colour and vanish: inside, it takes the raised fill. */}
      <OnSurface.Provider value>{children}</OnSurface.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: tokens.radius.card, padding: tokens.space.md, gap: tokens.space.sm },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: tokens.space.sm },
  title: { ...tokens.face.display, fontSize: tokens.type.heading, flexShrink: 1 },
  aside: { fontSize: tokens.type.bodySmall },
});
