import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import type { Access } from '@/permissions/phoneAccess';
import { useAppServices } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/**
 * The phone's step counter, asked where steps are looked at (ADR-221 #1-#3): on Today's walk while no steps are counted. Not asked
 * yet: what it reads and what it does not, and Continue, which shows iOS's sheet (5.1.1: "Continue", never "Allow"); the rest of
 * the page works without it. Refused: said plainly, with the one way back, iOS Settings (Motion & Fitness is on the app's page
 * there). Allowed, or no counter on this phone: nothing. Read again when the app comes back to the front. `onAllowed`: the steps
 * can be read now.
 */
export function StepsAccess({ onAllowed }: { onAllowed: () => void }) {
  const { phoneAccess, report } = useAppServices();
  const { color } = useTheme();
  const [access, setAccess] = useState<Access | null>(null);
  const working = useRef(false); // two taps in the same moment must not show iOS's sheet twice

  const read = useCallback(
    () =>
      void phoneAccess.motion.status().then(setAccess, (error: unknown) => {
        report({ name: error instanceof Error ? error.name : 'Unknown' });
        setAccess(null);
      }),
    [phoneAccess, report],
  );
  useEffect(() => {
    read();
    const subscription = AppState.addEventListener('change', (state) => state === 'active' && read());
    return () => subscription.remove();
  }, [read]);

  if (access !== 'ask' && access !== 'denied') return null;

  const allow = async () => {
    if (working.current) return;
    working.current = true;
    try {
      const answer = await phoneAccess.motion.request();
      setAccess(answer);
      if (answer === 'granted') onAllowed();
    } catch (error) {
      report({ name: error instanceof Error ? error.name : 'Unknown' });
    } finally {
      working.current = false;
    }
  };

  // Built before the JSX: a literal inside a JSX child is read as text by the copy guard (copy-literals.test.ts).
  const ask = access === 'ask';
  const title = ask ? (
    <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
      {t('walks.today.motion.title')}
    </Text>
  ) : null;
  const action = ask ? (
    <Button label={t('walks.today.motion.continue')} variant="secondary" onSurface onPress={() => void allow()} />
  ) : (
    <Button label={t('settings.reminders.openSettings')} variant="text" size="sm" onPress={() => void Linking.openSettings()} />
  );
  const words = t(ask ? 'walks.today.motion.body' : 'walks.today.motion.off');
  return (
    <Card testID="steps-access">
      {title}
      <Text style={[styles.text, { color: color.textSecondary }]}>{words}</Text>
      <View style={styles.actions}>{action}</View>
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: tokens.type.body, fontWeight: tokens.weight.bold },
  text: { fontSize: tokens.type.body },
  actions: { gap: tokens.space.sm, alignItems: 'flex-start' },
});
