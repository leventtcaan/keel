import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { dayName, exerciseName } from './program';
import { repCount } from './reps';
import type { Move } from './trainData';
import { type WeekRow as WeekSessionRow, sessionMoves } from './week';

type Props = {
  row: WeekSessionRow;
  moves: ReadonlyMap<string, Move>;
  divided: boolean;
  expanded: boolean;
  past: boolean;
  done: boolean;
  cardio: boolean;
  onToggle: () => void;
  onEdit: () => void;
  /** A done row with its session found: a tap opens that session's summary instead of the plan in place (K-1488). */
  onOpen?: () => void;
  onStart?: () => void;
};

export function WeekRow({ row, moves, divided, expanded, past, done, cardio, onToggle, onEdit, onOpen, onStart }: Props) {
  const { color } = useTheme();
  const day = dayName(row.day);
  const date = Number(row.session.date.slice(8, 10));
  const weekday = t(`programEditor.weekdayName.${row.weekday}`);
  const exercises = sessionMoves(row.day, row.session).map(({ planned }) => ({
    planned,
    name: exerciseName(planned.exerciseId, moves),
  }));
  const [first, second] = exercises;
  const count = exercises.length;
  let summary: string;
  if (first === undefined) summary = t('train.moveCount.other', { count });
  else if (second === undefined) summary = t('train.weekMovesOne', { first: first.name });
  else if (count === 2) summary = t('train.weekMovesTwo', { first: first.name, second: second.name });
  else summary = t('train.weekMovesMore', { first: first.name, second: second.name, count: count - 2 });
  const preview = cardio ? t('train.weekRowCardio', { moves: summary }) : summary;

  const skipped = row.session.skipped === true;
  const tag = skipped ? t('train.skippedTag') : row.session.moved === true ? t('train.moved') : null;
  // A day gone by without its session is only quieter (U7).
  const quiet = skipped || (past && !done);
  const badgeFill = done ? color.accent : quiet ? color.track : expanded ? color.accentSoft : color.raise;
  const badgeInk = done ? color.onAccent : quiet ? color.muted : expanded ? color.accent : color.text;
  const divider = { borderTopWidth: tokens.border.hairline, borderColor: color.line };

  // The moves are part of the row's name, not a hint: VoiceOver can be set to skip hints.
  const rowName = t('train.dayRowLabel', { weekday, date, day });
  const spoken = t('train.dayRowMoves', { row: rowName, moves: preview });
  // Built outside the JSX (the raw-text guard reads what is inside it).
  const tick = done ? (
    <View accessible accessibilityLabel={t('train.doneTag')} style={styles.doneMark}>
      <SymbolView name="checkmark.circle.fill" size={tokens.icon.small} tintColor={color.accent} accessible={false} />
      <Text style={[styles.small, styles.bold, { color: color.accent }]}>{t('train.doneTag')}</Text>
    </View>
  ) : null;
  const startButton =
    onStart === undefined ? null : <Button label={t('train.startThis')} accessibilityLabel={t('train.startDay', { day })} variant="text" onPress={onStart} />;

  return (
    <View style={divided && divider}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={spoken}
          accessibilityState={onOpen === undefined ? { expanded } : undefined}
          onPress={onOpen ?? onToggle}
          style={({ pressed }) => [styles.toggle, pressed && styles.dim]}>
          <View style={[styles.badge, { backgroundColor: badgeFill }]} accessible={false}>
            <Text style={[styles.badgeDay, { color: badgeInk }]}>{t(`programEditor.weekdayShort.${row.weekday}`)}</Text>
            <Text style={[styles.badgeNumber, { color: badgeInk }]}>{date}</Text>
          </View>
          <View style={styles.title}>
            <Text style={[styles.name, { color: quiet ? color.textSecondary : color.text }]}>{day}</Text>
            <Text style={[styles.small, { color: color.muted }]}>{preview}</Text>
          </View>
          <Icon name={expanded ? 'chevron.up' : 'chevron.right'} size="small" tone={expanded ? 'accent' : 'muted'} />
        </Pressable>
        {(tag !== null || done || onStart !== undefined) && (
          <View style={styles.status}>
            {tag !== null && <Text style={[styles.small, { color: color.muted }]}>{tag}</Text>}
            {tick}
            {startButton}
          </View>
        )}
      </View>
      {expanded && (
        <View style={styles.details}>
          {exercises.map(({ planned, name }, index) => (
            <View key={`${planned.exerciseId}-${index}`} style={[styles.move, index > 0 && divider]}>
              <Text style={[styles.name, styles.moveName, { color: color.text }]}>{name}</Text>
              <Text style={[styles.small, styles.moveReps, { color: color.textSecondary }]}>
                {t('train.setsReps', { sets: planned.sets, reps: repCount(planned.reps) })}
              </Text>
            </View>
          ))}
          <View style={styles.edit}>
            <Button label={t('train.editThisDay')} accessibilityLabel={t('train.editThisDayLabel', { day })} onPress={onEdit} />
            <Text style={[styles.small, styles.caption, { color: color.muted }]}>{t('train.everyWeek')}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: tokens.space.sm },
  toggle: {
    flexGrow: 1,
    flexBasis: '65%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm,
    minWidth: tokens.size.touch,
    minHeight: tokens.size.row + tokens.space.md,
    paddingVertical: tokens.space.sm,
  },
  dim: { opacity: tokens.opacity.dim },
  badge: {
    minWidth: tokens.size.touch,
    minHeight: tokens.size.touch,
    maxWidth: '45%',
    padding: tokens.space.xs,
    borderRadius: tokens.radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeDay: { fontSize: tokens.type.label, fontWeight: tokens.weight.semibold, textAlign: 'center' },
  badgeNumber: { ...tokens.face.display, fontSize: tokens.type.heading, fontVariant: ['tabular-nums'], textAlign: 'center' },
  title: { flex: 1 },
  status: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: tokens.space.sm, marginStart: 'auto', maxWidth: '100%' },
  doneMark: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs },
  details: { paddingStart: tokens.size.touch + tokens.space.sm, paddingBottom: tokens.space.md },
  move: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: tokens.space.sm, paddingVertical: tokens.space.sm },
  moveName: { flexGrow: 1, flexBasis: '60%' },
  moveReps: { flexShrink: 1 },
  edit: { gap: tokens.space.xs, marginTop: tokens.space.sm },
  name: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  bold: { fontWeight: tokens.weight.semibold },
  small: { fontSize: tokens.type.bodySmall },
  caption: { textAlign: 'center' },
});
