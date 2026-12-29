import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { variantOf } from '@/today/call';
import { isLocked, labelKey } from '@/today/today';
import { shortDate } from '@/train/program';
import type { UnitSystem } from '@/units/units';
import { numbersOf } from '@/weeklyUpdate/update';

import { ProgressPart } from './ProgressPart';

type Update = components['schemas']['CallView'];

/** An update in a few words: what it moved, old to new, or that the plan stayed; nothing of one that comes with a subscription. */
export function updateLine(update: Update, units: UnitSystem): string {
  if (isLocked(update)) return t('progress.updates.ready');
  const variant = variantOf(update);
  if (variant === 'hold') return t('progress.updates.same');
  if (variant === 'wait') return t('progress.updates.waited');
  const { main } = numbersOf(update, units);
  const what = main === null ? t(labelKey(update.copyKey)) : main.from === null ? main.to : t('progress.updates.change', { from: main.from, to: main.to });
  const { state } = update.application;
  return state === 'DECLINED' || state === 'UNDONE' ? t('progress.updates.notUsed', { what }) : what;
}

/**
 * The past updates, one line each, newest first (K-1589, ADR-286). The latest opens as this week's own screen, where it can still be
 * changed; an older one, or the latest once a new week has begun, read only. The first `folded` show; the rest open in place.
 */
export function PastUpdates({ items, units, folded, today }: { items: Update[]; units: UnitSystem; folded: number; today: string }) {
  const { color } = useTheme();
  const [open, setOpen] = useState(false);
  const stacked = useWindowDimensions().fontScale > tokens.size.setStackedFrom;
  const shown = open ? items : items.slice(0, folded);
  const hidden = items.length - shown.length;
  const more = hidden === 0 ? null : <Button label={t('progress.calls.more', { count: hidden })} variant="text" size="sm" onPress={() => setOpen(true)} />;
  return (
    <ProgressPart testID="section-updates" title={t('progress.updates.title')}>
      <View>
        {shown.map((update, index) => {
          const [date, what] = [shortDate(update.madeOn), updateLine(update, units)];
          return (
            <Pressable
              key={update.id}
              testID={`update-row-${update.id}`}
              accessibilityRole="button"
              accessibilityLabel={t('progress.updates.row', { date, what })}
              onPress={() => router.push(index === 0 && today < update.nextCallOn ? '/weekly-update' : { pathname: '/weekly-update', params: { id: update.id } })}
              style={({ pressed }) => [styles.row, stacked && styles.stacked, index > 0 && { borderTopWidth: tokens.border.hairline, borderTopColor: color.line }, pressed && styles.dim]}>
              <Text style={[styles.date, { color: color.muted }]}>{date}</Text>
              <View style={[styles.said, !stacked && styles.grow]}>
                <Text style={[styles.what, { color: color.text }]}>{what}</Text>
                <SymbolView name="chevron.right" size={tokens.type.bodySmall} tintColor={color.muted} />
              </View>
            </Pressable>
          );
        })}
      </View>
      {more}
    </ProgressPart>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: tokens.size.touch, paddingVertical: tokens.space.xs },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  said: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  grow: { flex: 1 },
  date: { fontSize: tokens.type.bodySmall },
  what: { flex: 1, fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  dim: { opacity: tokens.opacity.dim },
});
