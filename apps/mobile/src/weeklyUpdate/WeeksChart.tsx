import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Text } from '@/components/Text';
import { TrendLine } from '@/components/TrendLine';
import { t } from '@/copy';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { load } from '@/today/today';
import { shortDate } from '@/train/program';
import { formatWeight } from '@/units/units';

type Weeks = components['schemas']['DecisionBasis']['weeks'];

/** The weekly weights the engine read for this update, the server's own (GET /v1/decisions/{id}/basis); no weeks, no chart. */
export function WeeksChart({ id }: { id: string }) {
  const { api } = useAppServices();
  const units = useUnits();
  const { color } = useTheme();
  const [read, setRead] = useState<{ id: string; weeks: Weeks } | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    let live = true;
    void load(() => api.GET('/v1/decisions/{id}/basis', { params: { path: { id } } })).then((found) => {
      if (live && found.state === 'ready') setRead({ id, weeks: found.value.weeks });
    });
    return () => {
      live = false;
    };
  }, [api, id]);
  if (read === null || read.id !== id || read.weeks.length < 2) return null;
  const [first, last] = [read.weeks[0], read.weeks[read.weeks.length - 1]];
  const end = (week: Weeks[number], right: boolean) => (
    <View style={right && styles.right}>
      <Text style={[styles.value, { color: color.text }]}>{formatWeight(week.kg, units)}</Text>
      <Text style={[styles.day, { color: color.muted }]}>{shortDate(week.ends)}</Text>
    </View>
  );
  return (
    <View
      testID="update-weeks"
      accessible
      accessibilityLabel={t('weeklyUpdate.weeksSpoken', { first: formatWeight(first.kg, units), firstDate: shortDate(first.ends), latest: formatWeight(last.kg, units), latestDate: shortDate(last.ends) })}
      style={styles.box}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {/* The height is kept from the start, so nothing under it moves once the width is known. */}
      <View style={styles.line}>{width > 0 ? <TrendLine points={read.weeks.map((week) => week.kg)} width={width} height={tokens.size.callChartHeight} /> : null}</View>
      <View style={styles.ends}>
        {end(first, false)}
        {end(last, true)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: tokens.space.sm },
  line: { height: tokens.size.callChartHeight },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  right: { alignItems: 'flex-end' },
  value: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.semibold, fontVariant: ['tabular-nums'] },
  day: { fontSize: tokens.type.label },
});
