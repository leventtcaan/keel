import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, View } from 'react-native';

import { ListGroup, ListRow } from '@/components/ListGroup';
import { ProblemText } from '@/components/ProblemText';
import { t } from '@/copy';
import { type Access, accessOf } from '@/permissions/phoneAccess';
import { useAppServices } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { openDetail } from './detail';
import { useAction } from './useAction';

type Kind = 'notifications' | 'camera' | 'motion';
type States = Record<Kind, Access | null>;
const UNREAD: States = { notifications: null, camera: null, motion: null };

/** A permission's state in a word; not read yet is no word, never a guess. */
function word(access: Access | null): string | undefined {
  if (access === null) return undefined;
  return t(`settings.access.state.${access}`);
}

/**
 * Settings › Health and data › Phone access (ADR-221 #4): each permission the app uses, its state as iOS says it now, and one tap
 * that fixes it — not asked yet: iOS's sheet (the row's label is the reason, the tap the person's own); on or off: iOS Settings, where
 * the switch is. Apple Health opens its own page (iOS does not tell an app whether reading was refused); the photo library needs no
 * permission (the system's picker hands over only the photo picked) and says so. Read on arrival and each time the app comes back to
 * the front, the way back from iOS Settings.
 */
export function PhoneAccessPage() {
  const { reminders, phoneAccess } = useAppServices();
  const { color } = useTheme();
  const { busy, problem, run } = useAction();
  const [states, setStates] = useState<States>(UNREAD);
  const reads = useRef(0);

  const read = useCallback(() => {
    const mine = ++reads.current;
    void Promise.all([
      reminders.permission().then(accessOf, () => null),
      phoneAccess.camera.status().catch(() => null),
      phoneAccess.motion.status().catch(() => null),
    ]).then(([notifications, camera, motion]) => {
      if (mine === reads.current) setStates({ notifications, camera, motion });
    });
  }, [reminders, phoneAccess]);

  useEffect(() => {
    read();
    const subscription = AppState.addEventListener('change', (state) => state === 'active' && read());
    return () => {
      reads.current += 1; // a read still on its way lands on nothing
      subscription.remove();
    };
  }, [read]);

  const ask: Record<Kind, () => Promise<unknown>> = {
    notifications: () => reminders.askPermission(),
    camera: () => phoneAccess.camera.request(),
    motion: () => phoneAccess.motion.request(),
  };
  const press = (kind: Kind) =>
    void run(
      async () => {
        if (states[kind] === 'ask') await ask[kind]();
        else await Linking.openSettings();
        read();
      },
      {},
      'settings.access.failed',
    );

  const row = (kind: Kind, icon: 'bell' | 'camera' | 'figure.walk') => {
    const access = states[kind];
    // Nothing to fix where it is not on this phone: the row says so and does nothing.
    const pressable = access !== null && access !== 'unavailable';
    return (
      <ListRow
        key={kind}
        icon={icon}
        label={t(`settings.access.${kind}`)}
        value={word(access)}
        onPress={pressable ? () => press(kind) : undefined}
        disabled={busy}
        accessibilityHint={pressable ? t(access === 'ask' ? 'settings.access.askHint' : 'settings.access.settingsHint') : undefined}
        testID={`access-${kind}`}
      />
    );
  };

  return (
    <View style={styles.stack}>
      <ListGroup footer={t('settings.access.note')} testID="group-access">
        {row('notifications', 'bell')}
        {row('camera', 'camera')}
        {row('motion', 'figure.walk')}
        <ListRow icon="heart" label={t('settings.consents.APPLE_HEALTH')} detail={t('settings.access.healthNote')} navigates onPress={() => openDetail('apple')} testID="access-health" />
        <ListRow icon="photo" label={t('settings.access.photos')} value={t('settings.access.photosValue')} detail={t('settings.access.photosNote')} testID="access-photos" />
      </ListGroup>
      {problem !== null && <ProblemText style={[styles.note, { color: color.text }]}>{problem}</ProblemText>}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: tokens.space.sm },
  note: { fontSize: tokens.type.bodySmall },
});
