import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Panel } from '@/components/Panel';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Props = {
  /** Already translated. */
  title?: string;
  /** One paragraph, or several (a sign-out with entries waiting and photos on the phone says both). */
  body: string | readonly string[];
  confirmLabel: string;
  keepLabel: string;
  onConfirm: () => void;
  onKeep: () => void;
  busy: boolean;
  /** A step to take before deciding (K-231: export the data first), drawn quiet, above the two choices. */
  aside?: ReactNode;
};

/**
 * The confirming step of a destructive action as a card (K-1520): its warning sentence in ink, the one place the warn colour is used is the confirm's words (ADR-016). Keeping is as easy as
 * going on, and is the second button, so a tap in a hurry lands on neither by accident.
 */
export function Confirm({ title, body, confirmLabel, keepLabel, onConfirm, onKeep, busy, aside }: Props) {
  const { color } = useTheme();
  // Built outside the JSX children (the raw-text guard reads them).
  const paragraphs = (typeof body === 'string' ? [body] : body).map((paragraph) => (
    <Text key={paragraph} style={[styles.body, { color: color.text }]}>
      {paragraph}
    </Text>
  ));
  return (
    <Panel title={title}>
      {paragraphs}
      {aside}
      <Button label={confirmLabel} variant="destructive" onPress={onConfirm} disabled={busy} />
      <Button label={keepLabel} variant="secondary" onPress={onKeep} disabled={busy} />
    </Panel>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: tokens.type.body },
});
