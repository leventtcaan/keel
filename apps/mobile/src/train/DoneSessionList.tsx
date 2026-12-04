import { Pressable, StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { formatTime } from '@/copy/format';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import type { DoneSession } from './doneSessions';
import { dayName } from './program';
import { weekdayOf } from './week';

type Schemas = components['schemas'];

/** A session's name: its program day's, else "Workout" (a day the program no longer has, a session started off the program). */
export function doneName(session: DoneSession, program: Schemas['Program'] | null): string {
  const day = program?.days.find((d) => d.id === session.programDayId);
  return day === undefined ? t('doneSessions.workout') : dayName(day);
}

/** "Tue 7:30 AM": the weekday it started on and the hour, on the phone's clock. */
export function doneWhen(session: DoneSession): string {
  return t('doneSessions.when', { day: t(`programEditor.weekdayShort.${weekdayOf(session.day)}`), time: formatTime(new Date(session.startedAt)) });
}

type Props = {
  title: string;
  sessions: DoneSession[];
  program: Schemas['Program'] | null;
  onOpen: (session: DoneSession) => void;
};

/**
 * A week's finished sessions (K-1488), newest first, in one card as the week above it: the session's name, when it started, its
 * active time and its work sets; a tap opens what was logged. Nothing is said of a session not done (U7): only the done are listed.
 */
export function DoneSessions({ title, sessions, program, onOpen }: Props) {
  const { color } = useTheme();
  if (sessions.length === 0) return null;
  return (
    <View style={styles.block}>
      <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
        {title}
      </Text>
      <View style={[styles.card, { backgroundColor: color.surface }]}>
        {sessions.map((session, index) => {
          const name = doneName(session, program);
          const when = doneWhen(session);
          const sets = t(session.workingSets === 1 ? 'doneSessions.sets.one' : 'doneSessions.sets.other', { count: session.workingSets });
          return (
            <Pressable
              key={session.clientId}
              testID={`done-${session.clientId}`}
              accessibilityRole="button"
              accessibilityLabel={t('doneSessions.rowLabel', { name, when, minutes: session.minutes, sets })}
              onPress={() => onOpen(session)}
              style={({ pressed }) => [styles.row, index > 0 && { borderTopWidth: tokens.border.hairline, borderColor: color.line }, pressed && styles.dim]}>
              <View style={styles.grow}>
                <Text style={[styles.name, { color: color.text }]}>{name}</Text>
                <Text style={[styles.small, { color: color.muted }]}>{t('doneSessions.row', { when, minutes: session.minutes, sets })}</Text>
              </View>
              <Icon name="chevron.right" size="small" tone="muted" />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: tokens.space.sm },
  card: { borderRadius: tokens.radius.card, paddingHorizontal: tokens.space.md },
  row: { minHeight: tokens.size.touch, flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, paddingVertical: tokens.space.sm },
  grow: { flex: 1, gap: tokens.space.xs },
  name: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  heading: { fontSize: tokens.type.heading, fontWeight: tokens.weight.bold },
  small: { fontSize: tokens.type.bodySmall },
  dim: { opacity: tokens.opacity.dim },
});
