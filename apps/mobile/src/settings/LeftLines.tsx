import { useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';

import { ListGroup, ListRow } from '@/components/ListGroup';
import { ProblemText } from '@/components/ProblemText';
import { t } from '@/copy';
import { useAppServices } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import type { LeftItem } from './left';

const keyOf = (item: LeftItem) => (item.kind === 'KNOWN' ? item.kind : item.id);

/** Settings › Rest: what this person left for other members, each with the way to take it down (left.ts). Nothing at all for everyone else. */
export function LeftLines() {
  const { left } = useAppServices();
  const { color } = useTheme();
  const [items, setItems] = useState<LeftItem[]>([]);
  const [said, setSaid] = useState<'takenDown' | 'failed' | null>(null);
  useEffect(() => {
    let live = true;
    void left.read().then((found) => {
      if (live) setItems(found);
    });
    return () => {
      live = false;
    };
  }, [left]);
  // A ref, not state: two taps in the same moment share it.
  const sending = useRef(false);
  const takeDown = async (item: LeftItem) => {
    if (sending.current) return;
    sending.current = true;
    setSaid(null);
    const done = await left.takeDown(item);
    if (done) setItems((now) => now.filter((other) => keyOf(other) !== keyOf(item)));
    setSaid(done ? 'takenDown' : 'failed');
    sending.current = false;
  };
  // Built outside the JSX (the raw-text guard reads what is inside it).
  const rows =
    items.length === 0 ? null : (
      <ListGroup footer={t('settings.left.note')}>
        {items.map((item) => (
          <ListRow
            key={keyOf(item)}
            label={t('settings.left.takeDown')}
            detail={item.kind === 'KNOWN' ? undefined : item.text}
            accessibilityLabel={item.kind === 'KNOWN' ? undefined : `${t('settings.left.takeDown')}, ${item.text}`}
            onPress={() => void takeDown(item)}
          />
        ))}
      </ListGroup>
    );
  const words = said === null ? null : <ProblemText style={[styles.said, { color: color.text }]}>{t(`settings.left.${said}`)}</ProblemText>;
  return (
    <>
      {rows}
      {words}
    </>
  );
}

const styles = StyleSheet.create({ said: { fontSize: tokens.type.label } });
