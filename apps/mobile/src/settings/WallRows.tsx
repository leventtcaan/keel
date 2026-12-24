import { useEffect, useState } from 'react';

import { ListGroup, ListRow } from '@/components/ListGroup';
import { t, tp } from '@/copy';
import { theWall, useLineUp, useOwnLine, useWallOn } from '@/wall/current';
import { WallSheet } from '@/wall/WallSheet';

/**
 * Settings › Your week › Rest: the wall (K-1551, K-1552, ADR-282 #8). The switch, and one's own line with how many nodded at it. Off,
 * nothing is asked of the server and no line shows; one's own line stays until it is taken down, which is said here.
 */
export function WallRows() {
  const on = useWallOn();
  const own = useOwnLine();
  const up = useLineUp();
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [down, setDown] = useState(false);
  useEffect(() => {
    if (on) void theWall()?.load().then(setReady);
  }, [on]);
  const wall = theWall();
  if (wall === null) return null;
  // Off, no line is read: the way to take one's own down is here only while this phone knows one is up (K-1556).
  const nods = own === null || own.nods === 0 ? undefined : tp('wall.nodCount', own.nods);
  const row = !on ? (
    up ? (
      <ListRow label={t('wall.sheet.takeDown')} onPress={() => void wall.takeDown().then(setDown)} />
    ) : down ? (
      <ListRow label={t('wall.settings.takenDown')} />
    ) : null
  ) : (
    <ListRow
      label={own === null ? t('wall.leave') : t('wall.sheet.titleOwn')}
      detail={own?.text}
      value={nods}
      accessibilityLabel={own === null ? undefined : [t('wall.sheet.titleOwn'), own.text, nods].filter((part) => part !== undefined).join(', ')}
      disabled={!ready}
      navigates={false}
      onPress={() => setOpen(true)}
    />
  );
  const sheet = open ? <WallSheet line={null} onClose={() => setOpen(false)} /> : null;
  return (
    <>
      <ListGroup>
        <ListRow label={t('wall.settings.title')} detail={t('wall.settings.note')} accessibilityLabel={t('wall.settings.label')} switch={{ value: on, onValueChange: (next) => void wall.set(next) }} />
        {row}
      </ListGroup>
      {sheet}
    </>
  );
}
