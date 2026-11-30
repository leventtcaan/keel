import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { ProblemText, useProblem } from '@/components/ProblemText';
import { t } from '@/copy';
import { useSaved } from '@/saved/saved';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { appliedSave, applyCall } from '@/today/call';

type Decision = components['schemas']['Decision'];

// No connection is the user's to fix; a call that is past (409) is said so; anything else is ours (as CallCard).
const SAID: Record<string, string> = { NoConnection: 'today.call.applyFailed', ApplyRefused: 'today.call.applyRefused' };
const nameOf = (error: unknown) => (error instanceof Error ? error.name : 'Unknown');

/**
 * This week's call on the Train tab (K-970; prototype `#train` call row): its title in the app's words. A call kept from
 * last week ("Keep last week's plan", K-963, DECLINED) says it is not applied and offers the one tap that uses it after
 * all; then the tab reads again, as it does when the call turns out to be past (409: another one is in force). A failure
 * is said each time it happens (K-815) and goes with its call. No call yet (the engine's "not yet", U3): no row. The call
 * itself and its reasons are on This week.
 */
export function CallRow({ decision, onChanged }: { decision: Decision; onChanged: () => void }) {
  const { api } = useAppServices();
  const units = useUnits();
  const saved = useSaved();
  const { color } = useTheme();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed, occurrence] = useProblem();
  const sending = useRef(false);
  const declined = decision.application.state === 'DECLINED';
  // A failure belongs to the call it was for.
  useEffect(() => setFailed(null), [decision.id, setFailed]);

  const use = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      await applyCall(api, decision.id);
      setFailed(null);
      saved(appliedSave(api, decision, units));
      onChanged();
    } catch (error) {
      const name = nameOf(error);
      setFailed(t(SAID[name] ?? 'today.call.applyError'));
      // Past: the call in force is another one; the tab reads it.
      if (name === 'ApplyRefused') onChanged();
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  const action = declined ? <Button label={t('train.call.use')} variant="secondary" size="sm" disabled={busy} onPress={() => void use()} /> : null;
  // The week's call on the time ground (ADR-094 §1: accentSoft is a selection's ground now, not the call's).
  return (
    <View testID="call-row" style={[styles.row, { backgroundColor: color.tintTime }]}>
      <Text style={[styles.text, { color: color.text }]}>{declined ? t('train.call.notApplied') : t(`${decision.copyKey}.title`)}</Text>
      {action}
      {failed !== null && (
        <ProblemText occurrence={occurrence} style={[styles.small, { color: color.text }]}>
          {failed}
        </ProblemText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { borderRadius: tokens.radius.card, padding: tokens.space.md, gap: tokens.space.sm, minHeight: tokens.size.touch, justifyContent: 'center' },
  text: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  small: { fontSize: tokens.type.bodySmall },
});
