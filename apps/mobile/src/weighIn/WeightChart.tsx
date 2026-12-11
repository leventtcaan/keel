import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { shortDate } from '@/train/program';
import { formatWeight, weightNumber } from '@/units/units';

type Schemas = components['schemas'];
type Props = {
  from: string;
  to: string;
  weighIns: Schemas['WeighIn'][];
  trend: Schemas['TrendPoint'][];
};

const HEIGHT = 140;
const DOT = 6;
const TREND_DOT = 8;
const DAY_MS = 24 * 3600 * 1000;

/**
 * The weigh-ins of the window, faint, and the server's 7-day trend (U8, the engine's WeightTrend), clear — one morning is
 * mostly water, the trend is what counts. Under it, as the call's chart has: the window's first and last day, and the
 * trend's first and latest weight, the server's values only (U1); in the first 14 days nothing about the trend (U8).
 */
export function WeightChart({ from, to, weighIns, trend }: Props) {
  const { color } = useTheme();
  const units = useUnits();
  const start = Date.parse(`${from}T00:00:00Z`);
  const span = Math.max(DAY_MS, Date.parse(`${to}T00:00:00Z`) - start);
  const all = [...weighIns.map((w) => w.kg), ...trend.map((p) => p.kg)];
  const range = Math.max(Math.max(...all) - Math.min(...all), 0.5);
  // A flat stretch (less than the least range) draws in the middle, not on the bottom edge (K-402 review).
  const low = Math.min(...all) - (range - (Math.max(...all) - Math.min(...all))) / 2;
  const x = (ms: number) => `${Math.min(100, Math.max(0, ((ms - start) / span) * 100))}%` as const;
  const y = (kg: number) => (HEIGHT - TREND_DOT) * (1 - (kg - low) / range);

  const first = trend[0];
  const latest = trend[trend.length - 1];
  const spoken =
    first === undefined || latest === undefined
      ? t('weighIn.chart.spoken')
      : [
          t('weighIn.chart.spoken'),
          t('weighIn.chart.spokenEnds', {
            first: formatWeight(first.kg, units),
            latest: formatWeight(latest.kg, units),
            from: shortDate(from),
            to: shortDate(to),
          }),
        ].join('. ');

  const values =
    first === undefined || latest === undefined ? null : (
      <View testID="weigh-in-chart-ends" style={styles.ends}>
        <Text style={[styles.small, { color: color.textSecondary }]}>{weightNumber(first.kg, units)}</Text>
        <Text style={[styles.small, styles.strong, { color: color.text }]}>{formatWeight(latest.kg, units)}</Text>
      </View>
    );

  return (
    <View accessible accessibilityLabel={spoken}>
      <View style={[styles.chart, { borderColor: color.line }]}>
        {weighIns.map((w) => (
          <View
            key={w.id}
            testID="raw-point"
            style={[
              styles.dot,
              {
                left: x(Date.parse(w.measuredAt)),
                top: y(w.kg),
                backgroundColor: color.muted,
                opacity: 0.4,
              },
            ]}
          />
        ))}
        {trend.map((p) => (
          <View
            key={p.day}
            testID="trend-point"
            style={[
              styles.trend,
              {
                left: x(Date.parse(`${p.day}T12:00:00Z`)),
                top: y(p.kg),
                backgroundColor: color.accent,
              },
            ]}
          />
        ))}
      </View>
      <View testID="weigh-in-chart-axis" style={styles.ends}>
        <Text style={[styles.tiny, { color: color.muted }]}>{shortDate(from)}</Text>
        <Text style={[styles.tiny, { color: color.muted }]}>{shortDate(to)}</Text>
      </View>
      {values}
    </View>
  );
}

const styles = StyleSheet.create({
  ends: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: tokens.space.xs,
  },
  tiny: { fontSize: tokens.type.label, fontVariant: ['tabular-nums'] },
  small: { fontSize: tokens.type.bodySmall, fontVariant: ['tabular-nums'] },
  strong: { fontWeight: tokens.weight.semibold },
  chart: {
    height: HEIGHT,
    borderBottomWidth: tokens.border.hairline,
    marginTop: tokens.space.sm,
    marginHorizontal: TREND_DOT / 2,
  },
  // Placed by their centre, so a point on the window's first or last day stays inside the chart.
  dot: {
    position: 'absolute',
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    marginLeft: -DOT / 2,
  },
  trend: {
    position: 'absolute',
    width: TREND_DOT,
    height: TREND_DOT,
    borderRadius: TREND_DOT / 2,
    marginLeft: -TREND_DOT / 2,
  },
});
