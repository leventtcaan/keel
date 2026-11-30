/**
 * #ob-plan's lead (K-1058, prototype section 11 frame 6): the starting call, in the call's serif voice on the page (ADR-094 §1: no
 * block) — where the food starts, the protein, the day of the first call. The news of the plan, ahead of the workout. Every figure
 * is the server's (the starting target, the first call's day): shown and counted, never worked out here (U1). A row with nothing
 * to say is not drawn, and the call is not drawn when no row is (no consent: no food, no calls).
 * It sits on the page's edge as the workout card and the cardio row under it (K-1362): one edge for the whole plan.
 */
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

export type StartingCallRow = {
  label: string;
  value: string;
  note?: string;
};

/**
 * One fact of the plan: its label in a column, the value and its note beside it. The call's rows and the cardio row are this one,
 * so their columns line up. The label keeps its column while it fits; at a larger text size or a longer word it takes the line
 * and the value goes under it.
 */
export function PlanFact({ label, value, note, testID }: StartingCallRow & { testID?: string }) {
  const { color } = useTheme();
  return (
    <View testID={testID} style={[styles.row, { borderTopColor: color.line }]}>
      <Text style={[styles.key, { color: color.muted }]}>{label}</Text>
      <View style={styles.value}>
        <Text style={[styles.strong, { color: color.text }]}>{value}</Text>
        {note !== undefined && <Text style={[styles.small, { color: color.muted }]}>{note}</Text>}
      </View>
    </View>
  );
}

export function StartingCall({ rows }: { rows: StartingCallRow[] }) {
  const { color } = useTheme();
  if (rows.length === 0) return null;
  return (
    <View testID="starting-call" style={styles.call}>
      <Text accessibilityRole="header" style={[styles.title, { color: color.decisionText }]}>
        {t('onboarding.plan.callTitle')}
      </Text>
      {rows.map((row) => (
        <PlanFact key={row.label} testID="plan-fact" {...row} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  call: { gap: tokens.space.sm },
  title: { ...tokens.face.display, fontSize: tokens.type.decisionTitle },
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: tokens.space.md, rowGap: tokens.space.xs, paddingTop: tokens.space.sm, borderTopWidth: tokens.border.hairline },
  key: { minWidth: tokens.size.row * 2, fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.bold },
  value: { flexGrow: 1, flexBasis: tokens.size.touch * 4 },
  strong: { fontSize: tokens.type.body, fontWeight: tokens.weight.bold },
  small: { fontSize: tokens.type.bodySmall },
});
