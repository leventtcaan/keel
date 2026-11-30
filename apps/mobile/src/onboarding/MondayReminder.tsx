/**
 * The reminders offered on the plan (ADR-072 #6, K-434's place; ADR-120 #6): one switch for all of them, named in its label (the check-in
 * morning only where there are calls: without the health data consent there are none), through the same service as Settings — iOS is
 * asked on the switch, never before. Left off, onboarding's end turns them on quietly (ADR-120 #7). iOS saying no is said (only iOS
 * Settings can allow them then), with a way there; a failure is said and reported, and never holds the plan up. Already on: shown on.
 */
import { useRef, useState, useSyncExternalStore } from 'react';
import { Linking, StyleSheet, Switch, View } from 'react-native';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { t } from '@/copy';
import { useAppServices } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

const nameOf = (error: unknown) => (error instanceof Error ? error.name : 'Unknown');

export function MondayReminder({ day, calls }: { day: string; calls: boolean }) {
  const { reminders, report } = useAppServices();
  const settings = useSyncExternalStore(reminders.subscribe, reminders.current);
  const { color } = useTheme();
  const [note, setNote] = useState<'refused' | 'failed' | null>(null);
  const [busy, setBusy] = useState(false);
  // A ref, not state: two flips in the same moment both see state from before either ran, a ref they share.
  const working = useRef(false);

  async function flip(on: boolean) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setNote(null);
    try {
      if (!on) await reminders.turnOff();
      else {
        const answer = await reminders.turnOn();
        // Not allowed is said, whether or not iOS could be asked again: a switch that snaps back with no word looks broken.
        if (!answer.granted) setNote('refused');
      }
    } catch (error) {
      report({ name: nameOf(error) });
      setNote('failed');
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  const label = calls ? t('onboarding.plan.remind', { day }) : t('onboarding.plan.remindNoCalls');
  const said = note === null ? null : (
    <Text style={[styles.note, { color: color.muted }]}>{t(note === 'refused' ? 'onboarding.reminders.refused' : 'settings.reminders.failed')}</Text>
  );
  // The one step that fixes it, as Settings' Reminders row offers it.
  const step = note === 'refused' ? <Button label={t('settings.reminders.openSettings')} variant="text" size="sm" onPress={() => void Linking.openSettings()} /> : null;
  return (
    <View style={styles.block}>
      <View style={styles.row}>
        <Text style={[styles.label, { color: color.text }]}>{label}</Text>
        <Switch accessibilityLabel={label} value={settings.enabled} disabled={busy} onValueChange={(on) => void flip(on)} />
      </View>
      {said}
      {step}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: tokens.space.xs },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: tokens.size.touch, gap: tokens.space.sm },
  label: { flex: 1, fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  note: { fontSize: tokens.type.bodySmall },
});
