import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Panel } from '@/components/Panel';
import { ProblemText } from '@/components/ProblemText';
import { ScreenTitle } from '@/components/ScreenTitle';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { openDetail } from '@/settings/detail';
import { track } from '@/telemetry/track';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { theFloor, theWall, useFloor, useFloorFailed, useOwnLine, useWallChoices, useWallOn } from '@/wall/current';
import type { FloorItem, FloorView } from '@/wall/floor';
import { FloorNote } from '@/wall/FloorNote';
import { OwnSheet } from '@/wall/OwnSheet';
import { type Lean, PaperNote } from '@/wall/PaperNote';
import { WallSheet } from '@/wall/WallSheet';

type Sheet = { about: 'others' | 'own'; item: FloorItem } | { about: 'leave' };

/** Counted from the foot of the list: a new line on top turns none of those under it. */
const leanOf = (index: number, of: FloorItem[]): Lean => ((of.length - index) % 2 === 0 ? 'left' : 'right');

/**
 * The floor (K-1563, ADR-284): one screen for all members. The week's most nodded at on top, larger, with their nods; under them every
 * other line and finish note, newest first, to a plain end. Lines are ranked, never people: no place, no total, no name, and nothing
 * says two of them are one person's. No paging, no badge; it is read when opened and when pulled.
 */
export default function FloorScreen() {
  const { color } = useTheme();
  const on = useWallOn();
  const floor = useFloor();
  const failed = useFloorFailed();
  const [pulling, setPulling] = useState(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);

  // Counted once a visit, when there is a floor to see.
  const viewed = useRef(false);
  const there = on && floor !== null;
  useEffect(() => {
    if (!there || viewed.current) return;
    viewed.current = true;
    track('FLOOR_VIEWED');
  }, [there]);
  useEffect(() => {
    if (!on) return;
    void theFloor()?.read();
    // The sentences a line can be, and one's own: ready before the button that needs them is there.
    void theWall()?.load();
  }, [on]);

  const again = () => void theFloor()?.read();
  const pull = () => {
    setPulling(true);
    void theFloor()?.read().finally(() => setPulling(false));
  };
  const close = () => setSheet(null);
  // The wall's sheet can leave a line, change it, or find one gone: the floor is read again after it.
  const closeAndRead = () => {
    close();
    again();
  };
  const more = (item: FloorItem) => setSheet({ about: item.mine === undefined ? 'others' : 'own', item });

  // Built outside the JSX (the raw-text guard reads what is inside it).
  let body;
  if (!on)
    body = (
      <>
        <Text style={[styles.text, { color: color.text }]}>{t('floor.off')}</Text>
        <Button label={t('floor.toSettings')} variant="secondary" size="touch" onPress={() => openDetail('rest')} />
      </>
    );
  else if (floor !== null) body = <Everyone floor={floor} failed={failed} onMore={more} onLeave={() => setSheet({ about: 'leave' })} />;
  else if (failed)
    body = (
      <Panel testID="floor-failed">
        <ProblemText style={[styles.text, { color: color.text }]}>{t('floor.failed')}</ProblemText>
        <Button label={t('floor.retry')} variant="secondary" size="sm" onPress={again} />
      </Panel>
    );
  else body = <ActivityIndicator accessible accessibilityLabel={t('floor.loading')} color={color.muted} style={styles.loading} />;

  let open = null;
  if (sheet?.about === 'others') open = <WallSheet line={sheet.item} aboutOnly onClose={closeAndRead} />;
  else if (sheet?.about === 'own') open = <OwnSheet item={sheet.item} onClose={closeAndRead} />;
  else if (sheet?.about === 'leave') open = <WallSheet line={null} onClose={closeAndRead} />;
  const refresh = on ? <RefreshControl refreshing={pulling} onRefresh={pull} tintColor={color.muted} /> : undefined;
  return (
    <SafeAreaView testID="floor" style={[styles.safe, { backgroundColor: color.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.body} refreshControl={refresh}>
        <View>
          <ScreenTitle>{t('floor.title')}</ScreenTitle>
          <Text style={[styles.small, { color: color.muted }]}>{t('floor.intro')}</Text>
        </View>
        {body}
      </ScrollView>
      {open}
    </SafeAreaView>
  );
}

function Everyone({ floor, failed, onMore, onLeave }: { floor: FloorView; failed: boolean; onMore: (item: FloorItem) => void; onLeave: () => void }) {
  const { color } = useTheme();
  const own = useOwnLine();
  const choices = useWallChoices();
  const { week, items, whole } = floor;
  const all = [...week, ...items];
  const others = all.some((item) => item.mine === undefined);
  const lineUp = own !== null || all.some((item) => item.mine === 'LINE');

  const heading = (words: string) => (
    <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
      {words}
    </Text>
  );
  const stale = !failed ? null : <ProblemText style={[styles.small, { color: color.muted }]}>{t('floor.stale')}</ProblemText>;
  // Offered once the sentences are here and none of one's own is up: one line a person. Above the lines, not under fifty of them.
  const leave = choices === null || lineUp ? null : <Button label={t('wall.leave')} variant="secondary" size="touch" onPress={onLeave} />;
  if (all.length === 0) {
    return (
      <>
        {stale}
        {/* A blank note, waiting: the app's words on it, in the app's own face. */}
        <PaperNote testID="floor-empty">
          <Text style={[styles.text, { color: color.text }]}>{t('floor.empty')}</Text>
          {leave}
        </PaperNote>
      </>
    );
  }
  const top =
    week.length === 0 ? null : (
      <View testID="floor-week" style={styles.group}>
        {heading(t('floor.week'))}
        {week.map((item, index) => (
          <FloorNote key={item.id} item={item} lean={leanOf(index, week)} ofTheWeek onMore={onMore} />
        ))}
      </View>
    );
  // The three on top have a title, so what is under them needs one; alone, the list is the screen.
  const title = week.length === 0 || items.length === 0 ? null : heading(t('floor.rest'));
  const end = !others ? t('floor.onlyMine') : whole ? t('floor.end') : t('floor.endMore');
  return (
    <>
      {stale}
      {leave}
      {top}
      <View style={styles.group}>
        {title}
        {items.map((item, index) => (
          <FloorNote key={item.id} item={item} lean={leanOf(index, items)} onMore={onMore} />
        ))}
      </View>
      <Text style={[styles.end, { color: color.muted }]}>{end}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { paddingHorizontal: tokens.space.lg, paddingBottom: tokens.space.xl, gap: tokens.space.lg },
  group: { gap: tokens.space.md },
  heading: { ...tokens.face.display, fontSize: tokens.type.heading },
  text: { fontSize: tokens.type.body },
  small: { fontSize: tokens.type.bodySmall },
  end: { fontSize: tokens.type.bodySmall, textAlign: 'center' },
  loading: { alignSelf: 'flex-start', minHeight: tokens.size.touch },
});
