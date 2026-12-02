import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { Card } from '@/components/Card';
import { Section } from '@/components/Section';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { changeRows } from '@/today/callChanges';
import { outcomeLine } from '@/progress/outcome';
import { isLocked, labelKey } from '@/today/today';
import { shortDate } from '@/train/program';
import type { UnitSystem } from '@/units/units';

/**
 * Calls (ADR-078 #2, Ek 3, prototype `#progress`): the latest calls the server listed, newest first. A row opens that call on
 * the call screen, read only (`?id=`, back to where it came from); one that was not applied says so, in plain words (U7: no blame).
 * Under each, what was measured after it (K-1452, ADR-251): the call ledger's line. On Progress the card lists the latest calls_shown,
 * the first `folded` of them at first and "and N more" for the rest, opened in the same card (ADR-094 Ek 3 #7), and a way to the
 * ledger; the ledger screen shows them all (`from="ledger"`).
 */
export function CallsCard({
  items,
  units,
  folded,
  from = 'progress',
}: {
  items: components['schemas']['CallView'][];
  units: UnitSystem;
  folded: number;
  from?: 'progress' | 'ledger';
}) {
  const { color } = useTheme();
  const [open, setOpen] = useState(false);
  const hidden = open ? 0 : Math.max(0, items.length - folded);
  const rows = items.slice(0, items.length - hidden).map((call, index) => {
    // A call not unlocked (ADR-091 Ek 1) is its day and that it is ready; it opens the call screen's locked view.
    if (isLocked(call)) {
      const date = shortDate(call.madeOn);
      return (
        <Pressable
          key={call.id}
          testID={`call-${call.id}`}
          accessibilityRole="button"
          accessibilityLabel={t('progress.calls.rowLabelLocked', { date })}
          onPress={() => router.push({ pathname: '/call', params: { id: call.id, from } })}
          style={({ pressed }) => [styles.row, pressed && styles.dim]}>
          <View style={styles.grow}>
            <Text style={[styles.title, { color: color.text }]}>{date}</Text>
            <Text style={[styles.fine, { color: color.textSecondary }]}>{t('lockedCall.ledger')}</Text>
          </View>
          <SymbolView name="chevron.right" size={tokens.type.bodySmall} tintColor={color.muted} />
        </Pressable>
      );
    }
    const title = t(`${call.copyKey}.title`);
    const date = shortDate(call.madeOn);
    const declined = call.application.state === 'DECLINED';
    // How the call stands in the plan (ADR-251 #2): not applied, not used yet, put back; an applied one needs no word (U7: no blame).
    const standing =
      call.application.state === 'PENDING' ? t('progress.calls.pending') : call.application.state === 'UNDONE' ? t('progress.calls.undone') : null;
    // The date tells the rows apart (three calls can all be "Keep going exactly as you are."): then what the call moved, old to new;
    // the words of the call only when they differ from the row above, else "No change".
    const moved = changeRows(call, units).slice(0, MOVED_SHOWN).map((row) =>
      row.from === null ? t('progress.calls.moved', { label: row.label, to: row.to }) : t('progress.calls.change', { label: row.label, from: row.from, to: row.to }),
    );
    const before = index > 0 ? items[index - 1] : undefined;
    const repeats = before !== undefined && !isLocked(before) && t(`${before.copyKey}.title`) === title;
    const words = repeats ? (moved.length === 0 ? t('progress.calls.noChange') : null) : title;
    const after = outcomeLine('outcome' in call ? call.outcome : undefined, units);
    const outcomeId = `outcome-${call.id}`;
    const afterLine =
      after === null ? null : (
        <Text testID={outcomeId} style={[styles.fine, { color: color.text }]}>
          {after}
        </Text>
      );
    return (
      <Pressable
        key={call.id}
        testID={`call-${call.id}`}
        accessibilityRole="button"
        accessibilityLabel={[t(declined ? 'progress.calls.rowLabelNotApplied' : 'progress.calls.rowLabel', { title, date }), standing, after]
          .filter((part) => part !== null)
          .join('. ')}
        onPress={() => router.push({ pathname: '/call', params: { id: call.id, from } })}
        style={({ pressed }) => [styles.row, pressed && styles.dim]}>
        <View style={styles.grow}>
          {/* The call's name beside its date (ADR-260 #3): "Keep going", "Move more", "New calorie target" read apart at a glance. */}
          <View style={styles.head}>
            <Text style={[styles.title, { color: color.text }]}>{date}</Text>
            <Text style={[styles.name, { color: color.accentInk }]}>{t(labelKey(call.copyKey))}</Text>
          </View>
          {words === null ? null : <Text style={[styles.fine, { color: color.textSecondary }]}>{words}</Text>}
          {moved.map((line) => (
            <Text key={line} style={[styles.fine, { color: color.accent }]}>
              {line}
            </Text>
          ))}
          {declined ? <Text style={[styles.fine, { color: color.textSecondary }]}>{t('progress.calls.notApplied')}</Text> : null}
          {standing === null ? null : <Text style={[styles.fine, { color: color.textSecondary }]}>{standing}</Text>}
          {afterLine}
        </View>
        <SymbolView name="chevron.right" size={tokens.type.bodySmall} tintColor={color.muted} />
      </Pressable>
    );
  });
  // Built outside the JSX below (the raw-text guard reads JSX children).
  const more =
    hidden === 0 ? null : (
      <Pressable
        testID="calls-more"
        accessibilityRole="button"
        accessibilityState={{ expanded: false }}
        accessibilityLabel={t('progress.calls.more', { count: hidden })}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.more, pressed && styles.dim]}>
        <Text style={[styles.moreText, { color: color.accent }]}>{t('progress.calls.more', { count: hidden })}</Text>
        <SymbolView name="chevron.down" size={tokens.type.bodySmall} tintColor={color.accent} />
      </Pressable>
    );
  const toLedger =
    from === 'ledger' ? null : (
      <Pressable
        testID="calls-ledger"
        accessibilityRole="button"
        onPress={() => router.push('/ledger')}
        style={({ pressed }) => [styles.more, pressed && styles.dim]}>
        <Text style={[styles.moreText, { color: color.accent }]}>{t('progress.calls.ledgerOpen')}</Text>
        <SymbolView name="chevron.right" size={tokens.type.bodySmall} tintColor={color.accent} />
      </Pressable>
    );
  if (from === 'ledger') return <Card testID="calls-list">{rows}</Card>;
  return (
    <Section card testID="section-calls" title={t('progress.calls.title')}>
      <Card testID="calls-list">{rows}</Card>
      {more}
      {toLedger}
    </Section>
  );
}

/** The most targets a row of the list says it moved. */
const MOVED_SHOWN = 2;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: tokens.size.touch },
  grow: { flex: 1 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: tokens.space.sm },
  name: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  title: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  fine: { fontSize: tokens.type.bodySmall },
  dim: { opacity: tokens.opacity.dim },
  more: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs, minHeight: tokens.size.touch },
  moreText: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
});
