import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { Card } from '@/components/Card';
import { ListGroup } from '@/components/ListGroup';
import { Section } from '@/components/Section';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { changeRows } from '@/today/callChanges';
import { groupByMonth } from '@/progress/ledgerSummary';
import { outcomeLine } from '@/progress/outcome';
import { isLocked, labelKey } from '@/today/today';
import { shortDate } from '@/train/program';
import type { UnitSystem } from '@/units/units';

type Call = components['schemas']['CallView'];

/**
 * Calls (ADR-078 #2, Ek 3, prototype `#progress`): the latest calls the server listed, newest first. A row opens that call on
 * the call screen, read only (`?id=`, back to where it came from); one that was not applied says so, in plain words (U7: no blame).
 * Each row is one story (K-1512): its date and name, what it moved, and what was measured after it (K-1452, ADR-251). On Progress the
 * card lists the latest calls_shown, the first `folded` of them at first and "and N more" for the rest, opened in the same card
 * (ADR-094 Ek 3 #7), and a way to the ledger; the ledger screen shows them all, by month (`from="ledger"`).
 */
export function CallsCard({ items, units, folded, from = 'progress' }: { items: Call[]; units: UnitSystem; folded: number; from?: 'progress' | 'ledger' }) {
  const { color } = useTheme();
  const [open, setOpen] = useState(false);
  const ledger = from === 'ledger';
  const hidden = open ? 0 : Math.max(0, items.length - folded);
  const rows = items.slice(0, items.length - hidden).map((call) => <CallRow key={call.id} call={call} units={units} from={from} inset={false} divided={false} />);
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
  const toLedger = ledger ? null : (
    <Pressable
      testID="calls-ledger"
      accessibilityRole="button"
      accessibilityLabel={t('progress.calls.ledgerOpen')} // the words alone, never the chevron's own English name
      onPress={() => router.push('/ledger')}
      style={({ pressed }) => [styles.more, pressed && styles.dim]}>
      <Text style={[styles.moreText, { color: color.accent }]}>{t('progress.calls.ledgerOpen')}</Text>
      <SymbolView name="chevron.right" size={tokens.type.bodySmall} tintColor={color.accent} />
    </Pressable>
  );
  // The ledger: the calls by month, each month a group of rows split by hairlines (K-1512).
  if (ledger) {
    const months = groupByMonth(items).map((month) => (
      <ListGroup key={month.key} testID={`calls-month-${month.key}`} title={month.title}>
        {month.items.map((call, index) => (
          <CallRow key={call.id} call={call} units={units} from={from} inset divided={index > 0} />
        ))}
      </ListGroup>
    ));
    return (
      <View testID="calls-list" style={styles.months}>
        {months}
      </View>
    );
  }
  return (
    <Section card testID="section-calls" title={t('progress.calls.title')}>
      <Card testID="calls-list">{rows}</Card>
      {more}
      {toLedger}
    </Section>
  );
}

/**
 * One call as a row (K-1512): its date, its name and, quietly, how it stands in the plan on one line; under it what it moved (the
 * first change) and what was measured after it, two lines at most. The call's sentence is on the call screen, not here.
 */
function CallRow({ call, units, from, inset, divided }: { call: Call; units: UnitSystem; from: 'progress' | 'ledger'; inset: boolean; divided: boolean }) {
  const { color } = useTheme();
  const date = shortDate(call.madeOn);
  const open = () => router.push({ pathname: '/call', params: { id: call.id, from } });
  // Inside a group's card the row has padding of its own, and a hairline above it unless it is the first.
  const frame = [styles.row, inset && styles.inset];
  const line = divided ? <View style={[styles.line, { backgroundColor: color.line }]} /> : null;
  const chevron = <SymbolView name="chevron.right" size={tokens.type.bodySmall} tintColor={color.muted} />;
  // A call not unlocked (ADR-091 Ek 1) is its day and that it is ready; it opens the call screen's locked view.
  if (isLocked(call)) {
    return (
      <Pressable
        testID={`call-${call.id}`}
        accessibilityRole="button"
        accessibilityLabel={t('progress.calls.rowLabelLocked', { date })}
        onPress={open}
        style={({ pressed }) => [frame, pressed && styles.dim]}>
        {line}
        <View style={styles.grow}>
          <Text style={[styles.title, { color: color.text }]}>{date}</Text>
          <Text style={[styles.fine, { color: color.textSecondary }]}>{t('lockedCall.ledger')}</Text>
        </View>
        {chevron}
      </Pressable>
    );
  }
  const title = t(`${call.copyKey}.title`);
  const declined = call.application.state === 'DECLINED';
  // How the call stands in the plan (ADR-251 #2): not applied, not used yet, put back; an applied one needs no word (U7: no blame).
  const standing = declined
    ? t('progress.calls.notApplied')
    : call.application.state === 'PENDING'
      ? t('progress.calls.pending')
      : call.application.state === 'UNDONE'
        ? t('progress.calls.undone')
        : null;
  // What the call moved, old to new: the first change only; a call that changed nothing says nothing here (its name says it).
  const first = changeRows(call, units)[0];
  const moved =
    first === undefined
      ? null
      : first.from === null
        ? t('progress.calls.moved', { label: first.label, to: first.to })
        : t('progress.calls.change', { label: first.label, from: first.from, to: first.to });
  const after = outcomeLine('outcome' in call ? call.outcome : undefined, units);
  const outcomeId = `outcome-${call.id}`;
  const dot = '·';
  const standingWord =
    standing === null ? null : (
      <>
        <Text style={[styles.name, { color: color.muted }]}>{dot}</Text>
        <Text style={[styles.standing, { color: color.textSecondary }]}>{standing}</Text>
      </>
    );
  // Every fact, for VoiceOver: title, date, standing, what it moved and the outcome ("not applied" is in the row label already).
  const spoken = [t(declined ? 'progress.calls.rowLabelNotApplied' : 'progress.calls.rowLabel', { title, date }), declined ? null : standing, moved, after]
    .filter((part) => part !== null)
    .join('. ');
  return (
    <Pressable testID={`call-${call.id}`} accessibilityRole="button" accessibilityLabel={spoken} onPress={open} style={({ pressed }) => [frame, pressed && styles.dim]}>
      {line}
      <View style={styles.grow}>
        {/* The call's name beside its date (ADR-260 #3): "Keep going", "Move more", "New calorie target" read apart at a glance. */}
        <View style={styles.head}>
          <Text style={[styles.title, { color: color.text }]}>{date}</Text>
          <Text style={[styles.name, { color: color.accentInk }]}>{t(labelKey(call.copyKey))}</Text>
          {standingWord}
        </View>
        {moved === null ? null : <Text style={[styles.fine, { color: color.accent }]}>{moved}</Text>}
        {after === null ? null : (
          <Text testID={outcomeId} style={[styles.fine, { color: color.text }]}>
            {after}
          </Text>
        )}
      </View>
      {chevron}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: tokens.size.touch },
  inset: { paddingHorizontal: tokens.space.md, paddingVertical: tokens.space.sm },
  line: { position: 'absolute', top: 0, left: tokens.space.md, right: 0, height: tokens.border.hairline },
  months: { gap: tokens.space.md },
  grow: { flex: 1 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: tokens.space.sm },
  name: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  title: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  standing: { fontSize: tokens.type.bodySmall },
  fine: { fontSize: tokens.type.bodySmall },
  dim: { opacity: tokens.opacity.dim },
  more: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs, minHeight: tokens.size.touch },
  moreText: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
});
