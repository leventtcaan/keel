import { useEffect, useState } from 'react';

import { ListGroup, ListRow } from '@/components/ListGroup';
import { t, tp } from '@/copy';
import { theWall, useOwnLine, useWallOn } from '@/wall/current';
import { WallSheet } from '@/wall/WallSheet';

/**
 * Settings › Training › Rest: the wall (K-1551, K-1552, ADR-282 #8). The switch, and one's own line with how many nodded at it. Off,
 * nothing is asked of the server and no line shows; one's own line stays until it is taken down, which is said here.
 */
export function WallRows() {
  const on = useWallOn();
  const own = useOwnLine();
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [down, setDown] = useState(false);
  useEffect(() => {
    if (on) void theWall()?.load().then(setReady);
  }, [on]);
  const wall = theWall();
  if (wall === null) return null;
  // Off, no line is read, so one's own is not known here: it can still be taken down (nothing happens where there is none).
  const row = !on ? (
    <ListRow label={down ? t('wall.settings.takenDown') : t('wall.sheet.takeDown')} disabled={down} onPress={() => void wall.takeDown().then(setDown)} />
  ) : (
    <ListRow
      label={own === null ? t('wall.leave') : own.text}
      value={own === null ? undefined : tp('wall.nodCount', own.nods)}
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
