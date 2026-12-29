import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { type AdDoor, deviceAds } from '@/ads/adDoor';
import { ListGroup, ListRow } from '@/components/ListGroup';
import { ProblemText } from '@/components/ProblemText';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { useReadOnFocus } from '@/today/useReadOnFocus';

import { useAction } from './useAction';

/**
 * Settings › About › Ad choices (K-1554, ADR-283): the answer given in Google's consent form (EEA, UK, Switzerland), changed or taken
 * back as easily as it was given (GDPR 7(3)); the finish screen that asked cannot be opened again. Only for whoever has answered: read
 * from the phone, so opening Settings asks Google nothing. A subscriber who answered before keeps the row.
 */
export function AdChoicesRow({ ads = deviceAds }: { ads?: AdDoor }) {
  const { color } = useTheme();
  const { busy, problem, run } = useAction();
  const { data: answer } = useReadOnFocus(useCallback(() => ads.answer().catch(() => 'none' as const), [ads]));
  const here = useRef(false);
  useFocusEffect(
    useCallback(() => {
      here.current = true;
      return () => {
        here.current = false;
      };
    }, []),
  );
  if (answer === null || answer === 'none') return null;
  return (
    <View style={styles.stack}>
      <ListGroup footer={t('ads.choicesNote')} testID="group-ads">
        <ListRow icon="hand.raised" label={t('ads.choices')} disabled={busy} onPress={() => void run(() => ads.change(() => here.current), {}, 'ads.choicesFailed')} />
      </ListGroup>
      {problem !== null && <ProblemText style={[styles.note, { color: color.text }]}>{problem}</ProblemText>}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: tokens.space.sm },
  note: { fontSize: tokens.type.bodySmall },
});
