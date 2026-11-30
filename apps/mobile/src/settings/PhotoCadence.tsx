import { useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';

import { ListGroup, ListRow } from '@/components/ListGroup';
import { ProblemText } from '@/components/ProblemText';
import { t } from '@/copy';
import { photoParams } from '@/photos/params';
import { photoWeeksOf } from '@/photos/window';
import { useAppServices } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { useAction } from './useAction';

/**
 * Settings › Reminders › Progress photos (ADR-220 #2): the gap between progress photos, one of the source's choices (H1 §2.5: 2 to
 * 4 weeks; weekly change is too small to see), the default ticked until another is chosen. A tap keeps it: the window on Progress
 * and the photo morning follow at once. The line under the choices says why there is no weekly one.
 */
export function PhotoCadence() {
  const { reminders } = useAppServices();
  const { color } = useTheme();
  const { busy, problem, run } = useAction();
  const weeks = photoWeeksOf(useSyncExternalStore(reminders.subscribe, reminders.current).photoWeeks);
  return (
    <View style={styles.stack}>
      <ListGroup footer={t('settings.photos.note')} testID="photo-cadence">
        {photoParams.intervalChoices.map((choice) => (
          <ListRow
            key={choice}
            label={t('photos.every', { weeks: choice })}
            accessibilityLabel={t('settings.photos.choiceLabel', { weeks: choice })}
            trailing={choice === weeks ? 'checkmark' : undefined}
            selected={choice === weeks}
            disabled={busy}
            onPress={() => void run(() => reminders.setPhotoWeeks(choice), {}, 'settings.reminders.failed')}
            testID={`photo-weeks-${choice}`}
          />
        ))}
      </ListGroup>
      {problem !== null && <ProblemText style={[styles.note, { color: color.text }]}>{problem}</ProblemText>}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: tokens.space.sm },
  note: { fontSize: tokens.type.bodySmall },
});
