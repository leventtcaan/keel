import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { t } from '@/copy';
import { useAppServices } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/**
 * After a session, once (ADR-120 #7): the reminders arrive quietly (iOS's provisional delivery, asked at onboarding's end), so the lock
 * screen is offered. Taken, iOS shows its sheet; let go, they stay quiet. Either way it is not offered again. Nothing here holds the end
 * of the session up: a failure is reported by name and the offer goes.
 */
export function LockScreenOffer() {
  const { reminders, report } = useAppServices();
  const { color } = useTheme();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let live = true;
    reminders.lockScreenOffer().then(
      (offer) => live && setShown(offer),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [reminders]);
  if (!shown) return null;
  const named = (error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' });
  const answer = (show: boolean) => {
    setShown(false);
    void (show ? reminders.showOnLockScreen() : reminders.notOnLockScreen()).catch(named);
  };
  return (
    <View testID="lock-screen-offer" style={[styles.block, { borderTopColor: color.line }]}>
      <Text style={[styles.text, { color: color.text }]}>{t('workoutEnd.lockScreen.body')}</Text>
      <View style={styles.row}>
        <Button label={t('workoutEnd.lockScreen.yes')} variant="secondary" size="sm" onPress={() => answer(true)} />
        <Button label={t('workoutEnd.lockScreen.no')} variant="text" size="sm" onPress={() => answer(false)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { borderTopWidth: tokens.border.hairline, paddingTop: tokens.space.md, gap: tokens.space.sm },
  text: { fontSize: tokens.type.bodySmall },
  row: { flexDirection: 'row', gap: tokens.space.sm, alignItems: 'center' },
});
