import { Children, createContext, type ReactNode, useContext } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import type { SFSymbol } from 'expo-symbols';

import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { useStacked } from '@/food/useStacked';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/** Whether the row being drawn is the first in its group (it has no line above it); a row outside a group has none either. */
const FirstRow = createContext(true);

/**
 * Lists on the paper (ADR-094 Ek 9, K-1258): Settings' pages draw their groups with no sand card and their rows with no system
 * icon, split by hairlines, the group's title in the serif voice. Every other list keeps its card; a ground of its own (Settings'
 * "Your call reads these") turns it back off for its rows.
 */
export const OnPaper = createContext(false);

type GroupProps = {
  /** The section title: small, semibold, ink (not grey), above the card. Already translated. */
  title?: string;
  /** One muted line under the card at most; longer explanations belong on a page of their own (ADR-070 Ek 2 #2). */
  footer?: string;
  children: ReactNode;
  testID?: string;
};

/** A section of a grouped list: a title, then one surface card whose rows are split by a hairline (ADR-070 Ek 2 #2). */
export function ListGroup({ title, footer, children, testID }: GroupProps) {
  const { color } = useTheme();
  const paper = useContext(OnPaper);
  // Built outside the JSX children (the raw-text guard reads them).
  const heading = title === undefined ? null : (
    <Text accessibilityRole="header" style={[paper ? styles.paperTitle : styles.title, { color: color.text }]}>
      {title}
    </Text>
  );
  const cardId = testID === undefined ? undefined : `${testID}-card`;
  return (
    <View testID={testID} style={styles.group}>
      {heading}
      <View testID={cardId} style={paper ? null : [styles.card, { backgroundColor: color.surface }]}>
        <ListRows>{children}</ListRows>
      </View>
      {footer !== undefined && <Text style={[paper ? styles.paperFooter : styles.footer, { color: color.muted }]}>{footer}</Text>}
    </View>
  );
}

/** Rows split by a hairline, on whatever ground holds them: a ListGroup's card, or a group of its own (Settings' "Your call reads these"). */
export function ListRows({ children }: { children: ReactNode }) {
  return (
    <>
      {Children.toArray(children).map((child, index) => (
        <FirstRow.Provider key={index} value={index === 0}>
          {child}
        </FirstRow.Provider>
      ))}
    </>
  );
}

type RowProps = {
  /** Already translated. */
  label: string;
  /** Left of the label; decorative (the label says it). */
  icon?: SFSymbol;
  /** On the right, muted. */
  value?: string;
  /** A second line under the label, muted and smaller: the range of a food, what a recipe makes. Already translated. */
  detail?: string;
  /** At the very end, in the accent: what pressing the row does ("plus.circle.fill" adds). Decorative; the row's label says it. */
  trailing?: SFSymbol;
  /** The row is a button. */
  onPress?: () => void;
  /** The press opens another page: only then the chevron shows. A row that acts in place (a sheet, an alert) has none. */
  navigates?: boolean;
  /** Starts a destructive action: the warning colour, icon and label. */
  destructive?: boolean;
  /** A switch row (not a button): the row is the label and the switch. */
  switch?: { value: boolean; onValueChange: (value: boolean) => void };
  /** What a screen reader says when the label is short for it; the switch is named by it. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** One of several choices (a picked gap): said as selected or not; the tick is the row's `trailing`. */
  selected?: boolean;
  disabled?: boolean;
  testID?: string;
};

/** The line starts under the label, past the icon and its gap; a row with no icon starts at its own padding. */
const INSET_PAST_ICON = tokens.space.md + tokens.icon.regular + tokens.space.md;

/** One row of a ListGroup: icon, label, value, and a chevron, a switch or nothing at the end. */
export function ListRow({ label, icon: givenIcon, value: given, detail, trailing, onPress, navigates = false, destructive = false, switch: toggle, accessibilityLabel, accessibilityHint, disabled = false, selected, testID }: RowProps) {
  const { color } = useTheme();
  const first = useContext(FirstRow);
  const paper = useContext(OnPaper);
  const stacked = useStacked();
  // On the paper a row has no icon: the label says it (ADR-094 Ek 9).
  const icon = paper ? undefined : givenIcon;
  // A value still being read is no value: the row is named by its label alone.
  const value = given === '' ? undefined : given;
  const ink = destructive ? color.warn : color.text;
  const tone = destructive ? 'warn' : 'text';
  // Built outside the JSX children (the raw-text guard reads them).
  const separator = first ? null : (
    <View
      testID={testID === undefined ? undefined : `${testID}-separator`}
      style={[styles.separator, { backgroundColor: color.line, left: paper ? 0 : icon === undefined ? tokens.space.md : INSET_PAST_ICON }]}
    />
  );
  const chevron =
    onPress !== undefined && navigates ? <Icon name="chevron.right" size="small" tone="muted" testID={testID === undefined ? undefined : `${testID}-chevron`} /> : null;
  const end = trailing === undefined || chevron !== null ? null : <Icon name={trailing} tone="accent" testID={testID === undefined ? undefined : `${testID}-trailing`} />;
  // The row read as one: "Label, value" or "Label, detail" (a row has either on its second part, rarely both).
  const spokenSecond = value ?? detail;
  // Large text leaves the label no room beside a value ("Your pro/gra/m"): the value goes under it.
  const under = stacked && toggle === undefined ? value : undefined;
  const valueUnder = under === undefined ? null : <Text style={[styles.under, { color: color.muted }]}>{under}</Text>;
  const text =
    detail === undefined && under === undefined ? (
      <Text style={[styles.label, { color: ink }]}>{label}</Text>
    ) : (
      <View style={styles.texts}>
        <Text style={{ fontSize: tokens.type.body, color: ink }}>{label}</Text>
        {valueUnder}
        {detail === undefined ? null : <Text style={[styles.detail, { color: color.muted }]}>{detail}</Text>}
      </View>
    );
  const body = (
    <>
      {separator}
      {icon !== undefined && <Icon name={icon} tone={tone} />}
      {text}
      {value !== undefined && under === undefined && (
        <Text style={[styles.value, { color: color.muted }]}>{value}</Text>
      )}
      {toggle !== undefined && (
        <Switch
          accessibilityLabel={accessibilityLabel ?? label}
          accessibilityHint={accessibilityHint}
          value={toggle.value}
          onValueChange={toggle.onValueChange}
          disabled={disabled}
          trackColor={{ false: color.edge, true: color.accent }}
          ios_backgroundColor={color.edge}
        />
      )}
      {chevron}
      {end}
    </>
  );
  if (onPress === undefined || toggle !== undefined) {
    // Read as one: "Version, 1.0". A switch row is not accessible as a whole, or the switch could not be reached.
    return (
      <View
        testID={testID}
        {...(toggle === undefined ? { accessible: true, accessibilityLabel: accessibilityLabel ?? (spokenSecond === undefined ? label : `${label}, ${spokenSecond}`) } : {})}
        style={[styles.row, paper && styles.paperRow]}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (spokenSecond === undefined ? label : `${label}, ${spokenSecond}`)}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled, ...(selected === undefined ? {} : { selected }) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, paper && styles.paperRow, (pressed || disabled) && styles.dim]}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { gap: tokens.space.sm },
  title: { marginLeft: tokens.space.xs, fontSize: tokens.type.label, fontWeight: tokens.weight.semibold },
  card: { borderRadius: tokens.radius.card, overflow: 'hidden' },
  footer: { marginHorizontal: tokens.space.xs, fontSize: tokens.type.label },
  paperTitle: { ...tokens.face.display, fontSize: tokens.type.groupTitle },
  paperFooter: { fontSize: tokens.type.label },
  paperRow: { paddingHorizontal: 0 },
  row: {
    minHeight: tokens.size.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.md,
    paddingHorizontal: tokens.space.md,
    paddingVertical: tokens.space.sm,
  },
  separator: { position: 'absolute', top: 0, right: 0, height: tokens.border.hairline },
  label: { flex: 1, minWidth: 0, fontSize: tokens.type.body },
  // Label over detail in the room the label alone would take.
  texts: { flex: 1, minWidth: 0, gap: tokens.space.xs },
  detail: { fontSize: tokens.type.bodySmall, fontVariant: ['tabular-nums'] },
  under: { fontSize: tokens.type.bodySmall },
  // A long value (a list of foods, the user's own sentence) wraps in its share of the row, never cut (Larger Text) and never taking the label's room.
  value: { flexShrink: 1, maxWidth: '60%', textAlign: 'right', fontSize: tokens.type.bodySmall },
  dim: { opacity: tokens.opacity.dim },
});
