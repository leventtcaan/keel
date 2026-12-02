import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { InverseSurface, useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Props = {
  /** Small line above the title, e.g. the decision label. */
  eyebrow?: string;
  /** The decision itself, in the serif voice, sentence case (ADR-094 §2). */
  title: string;
  /** Beside the eyebrow, on its line: a small mark such as the arrow of a block that opens (This week's hero, K-969). */
  aside?: ReactNode;
  /** Body and actions; they render on the inverse surface. */
  children?: ReactNode;
  /** The block opens something: the eyebrow, title and children are one control (This week's hero, K-1013). */
  onPress?: () => void;
  /** What a screen reader reads of the control `onPress` makes: the block's own words (its title and line), not only what a tap does. */
  pressLabel?: string;
  /** What the tap does, said after the label ("Open the call"). */
  pressHint?: string;
  /** Under the control, outside it: buttons of their own, which a control around them would hide from a screen reader. */
  footer?: ReactNode;
  /** This week's call as the screen's hero (ADR-111 #1): a ground of its own, the selection's soft petrol with its ring, and the
   * large serif. Never the solid petrol of the screen's one primary button (ADR-094 §1). */
  hero?: boolean;
  /** On a page of its own (the call screen, ADR-260 #2): no side inset, so the title lines up with every section under it. */
  flush?: boolean;
  testID?: string;
};

/** The weekly call. It sits on the page in the serif voice; the inverted black block is gone (ADR-094 §1). */
export function DecisionBlock({ eyebrow, aside, title, children, onPress, pressLabel, pressHint, footer, hero = false, flush = false, testID }: Props) {
  const { color } = useTheme();
  const heading = (
    <Text accessibilityRole="header" style={[styles.title, styles.titleBeside, hero && styles.heroTitle, { color: color.decisionText }]}>
      {title}
    </Text>
  );
  const body = (
    <>
      {aside !== undefined && (eyebrow !== undefined || onPress === undefined) ? (
        <View style={styles.top}>
          {/* A mark with no label keeps to the right; no empty text is laid out beside it. */}
          {eyebrow === undefined ? (
            <View style={styles.eyebrowBeside} />
          ) : (
            <Text style={[styles.eyebrow, styles.eyebrowBeside, { color: color.accentInk }]}>{eyebrow}</Text>
          )}
          <InverseSurface>{aside}</InverseSurface>
        </View>
      ) : (
        eyebrow !== undefined && <Text style={[styles.eyebrow, { color: color.accentInk }]}>{eyebrow}</Text>
      )}
      {aside !== undefined && eyebrow === undefined && onPress !== undefined ? (
        // A block that opens, with no label above: its arrow sits on the title's own line (ADR-094 §3, 9c-3), no band of
        // its own over the call. A block that does not open keeps its mark on its own row (the paywall's tag, approved v2).
        <View style={styles.top}>
          {heading}
          <InverseSurface>{aside}</InverseSurface>
        </View>
      ) : (
        heading
      )}
      <InverseSurface>{children}</InverseSurface>
    </>
  );
  // Built outside the JSX children (the raw-text guard reads them).
  const opening =
    onPress === undefined ? (
      body
    ) : (
      <Pressable accessibilityRole="button" accessibilityLabel={pressLabel} accessibilityHint={pressHint} onPress={onPress} style={({ pressed }) => [styles.press, pressed && styles.dim]}>
        {body}
      </Pressable>
    );
  return (
    <View
      testID={testID}
      style={[styles.block, hero ? { backgroundColor: color.accentSoft, borderColor: color.accent, borderWidth: tokens.border.hairline } : { backgroundColor: color.decisionBackground }, flush && !hero && styles.flush]}>
      {opening}
      {footer === undefined ? null : <InverseSurface>{footer}</InverseSurface>}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { borderRadius: tokens.radius.card, padding: tokens.space.lg, gap: tokens.space.sm },
  flush: { paddingHorizontal: 0 },
  press: { gap: tokens.space.sm },
  dim: { opacity: tokens.opacity.dim },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space.sm },
  eyebrow: { fontSize: tokens.type.label, fontWeight: tokens.weight.bold },
  /** Beside the mark the eyebrow takes the rest of the line, so its box is wider than its text (Bold Text, K-910). */
  eyebrowBeside: { flexGrow: 1, flexShrink: 1 },
  title: {
    ...tokens.face.display,
    fontSize: tokens.type.decisionTitle,
  },
  heroTitle: { fontSize: tokens.type.decisionHero },
  /** Beside the mark the title takes the rest of the line and wraps there (a long Turkish call). */
  titleBeside: { flexShrink: 1 },
});
