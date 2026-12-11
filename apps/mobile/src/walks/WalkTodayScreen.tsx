import { useCallback, useSyncExternalStore } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { ListGroup, ListRow } from '@/components/ListGroup';
import { Panel } from '@/components/Panel';
import { ProgressBar } from '@/components/ProgressBar';
import { ScreenTitle } from '@/components/ScreenTitle';
import { t } from '@/copy';
import { formatNumber } from '@/copy/format';
import { useAppServices } from '@/services/ServicesProvider';
import { openDetail } from '@/settings/detail';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { useReadOnFocus } from '@/today/useReadOnFocus';

import { walkParams as W } from './params';
import { stepsPerKm, walkOptions } from './suggest';
import { readTodaySteps, stepsLeft } from './todaySteps';
const num = (n: number) => formatNumber(Math.round(n));


/**
 * Today's walk (K-1251, ADR-094 Ek 6, direction A: a page of its own): the steps left today (the engine's target less Apple Health's
 * count, U1) with the coral bar and the minutes; and which of the user's walks covers it, the one K-1216's suggestion picks marked. A walk
 * that does not cover it is not said short (U7). The map left the product (ADR-254 #1: it adds nothing to a call); a walk once kept from it
 * keeps the name it was saved with. Opened from This week's walk line and from the cardio sheet.
 */
export function WalkTodayScreen() {
  const { api, syncHealth, walks, report } = useAppServices();
  const { color } = useTheme();
  const routes = useSyncExternalStore(walks.subscribe, walks.current);
  const { data } = useReadOnFocus(
    useCallback(() => readTodaySteps({ api, syncHealth, report }), [api, syncHealth, report]),
  );

  const steps = data?.steps ?? null;
  const remaining = stepsLeft(steps);
  const options = walkOptions({ remaining, routes, stepsPerKm: data?.perKm ?? stepsPerKm(null) });

  let band = null;
  if (data !== null && steps === null) band = <Text style={[styles.note, { color: color.text }]}>{t('walks.today.unread')}</Text>;
  else if (steps !== null && steps.steps === null) band = (
      <>
        <Text style={[styles.left, { color: color.text }]}>{t('walks.today.target', { target: num(steps.target) })}</Text>
        <Text style={[styles.note, { color: color.text }]}>{t('walks.today.noCount')}</Text>
      </>
    );
  else if (steps !== null && steps.steps !== null) {
    const values = { steps: num(steps.steps), target: num(steps.target) };
    const share = steps.target > 0 ? steps.steps / steps.target : 1;
    const done = remaining < W.minRemainingSteps;
    band = (
      <>
        <Text style={[styles.left, { color: color.text }]}>{done ? t('walks.today.done') : t('walks.today.left', { steps: num(remaining) })}</Text>
        <ProgressBar value={share} label={t('walks.today.progress', values)} />
        <Text style={[styles.note, { color: color.text }]}>
          {done ? t('walks.today.doneOf', values) : t('walks.today.of', { steps: values.steps, target: values.target, minutes: Math.max(1, Math.round(remaining / W.cadence)) })}
        </Text>
      </>
    );
  }

  const rows = options.map((option) => {
    const name = option.route.name;
    const values = { name, steps: num(option.roundTripSteps), minutes: option.minutes };
    return (
      <ListRow
        key={option.route.id}
        label={name}
        detail={t('walks.today.row', values)}
        value={option.covers ? t('walks.today.coversIt') : undefined}
        trailing={option.covers ? 'checkmark.circle.fill' : undefined}
        accessibilityLabel={t(option.covers ? 'walks.today.coversLabel' : 'walks.today.rowLabel', values)}
      />
    );
  });

  const targetPanel = band === null ? null : <Panel testID="walk-target">{band}</Panel>;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.body}>
        <ScreenTitle>{t('walks.today.title')}</ScreenTitle>
        {targetPanel}
        <Panel title={t('walks.today.covers')}>
          {rows.length === 0 ? <Text style={[styles.note, { color: color.text }]}>{t('walks.today.none')}</Text> : <ListGroup>{rows}</ListGroup>}
          <Button label={t('walks.today.edit')} variant="text" size="sm" onPress={() => openDetail('walks')} />
        </Panel>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  left: { ...tokens.face.displayBold, fontSize: tokens.type.number, fontVariant: ['tabular-nums'] },
  note: { fontSize: tokens.type.bodySmall, fontVariant: ['tabular-nums'] },
});
