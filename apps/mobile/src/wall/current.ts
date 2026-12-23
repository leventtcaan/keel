/** The phone's wall, set once when the app's services are built (as telemetry/track.ts); none before that, and in tests of other screens. */
import { useSyncExternalStore } from 'react';

import type { Card, Wall } from './wall';

let wall: Wall | null = null;

export const setWall = (service: Wall | null) => {
  wall = service;
};
export const theWall = (): Wall | null => wall;

const nothing = () => () => undefined;

/** What the rest shows now; the screen re-renders as it changes. */
export const useWallCard = (): Card | null => useSyncExternalStore(wall?.subscribe ?? nothing, () => wall?.current() ?? null);
export const useWallOn = (): boolean => useSyncExternalStore(wall?.subscribe ?? nothing, () => wall?.isOn() ?? false);
export const useOwnLine = () => useSyncExternalStore(wall?.subscribe ?? nothing, () => wall?.own() ?? null);
/** Whether a line of one's own is known to be up, the wall read or not (K-1556). */
export const useLineUp = (): boolean => useSyncExternalStore(wall?.subscribe ?? nothing, () => wall?.lineUp() ?? false);
