import { router } from 'expo-router';
import type { SFSymbol } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { t } from '@/copy';
import { tokens } from '@/theme/tokens';
import { ActionTile } from '@/today/ActionTile';

const DOORS: readonly { key: 'food' | 'barcode' | 'workout' | 'weight'; icon: SFSymbol; open: () => void }[] = [
  { key: 'food', icon: 'fork.knife', open: () => router.push('/meal') },
  { key: 'barcode', icon: 'barcode.viewfinder', open: () => router.push({ pathname: '/meal', params: { scan: '1' } }) },
  // The Workout tab picks and starts one: today's, another day's, or an empty one.
  { key: 'workout', icon: 'dumbbell', open: () => router.navigate('/train') },
  { key: 'weight', icon: 'scalemass', open: () => router.push('/weigh-in') },
];

/** The "+" of the tab bar (ADR-286): the four things one logs, two by two. The sheet closes first, so back never lands on it. */
export function AddSheet({ onClose }: { onClose: () => void }) {
  return (
    <BottomSheet testID="add-sheet" onClose={onClose}>
      <View style={styles.doors}>
        {DOORS.map((door) => (
          <ActionTile
            key={door.key}
            testID={`add-${door.key}`}
            icon={door.icon}
            label={t(`plus.${door.key}`)}
            onPress={() => {
              onClose();
              door.open();
            }}
          />
        ))}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  doors: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
});
