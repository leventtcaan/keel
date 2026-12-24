/** The phone's wall, set once when the app's services are built (as telemetry/track.ts); none before that, and in tests of other screens. */
import { useSyncExternalStore } from 'react';

import type { Floor } from './floor';
import type { Card, Wall } from './wall';

let wall: Wall | null = null;
let floor: Floor | null = null;

export const setWall = (service: Wall | null) => {
  wall = service;
};
export const theWall = (): Wall | null => wall;
export const setFloor = (service: Floor | null) => {
  floor = service;
};
export const theFloor = (): Floor | null => floor;

const nothing = () => () => undefined;

/** What the rest shows now; the screen re-renders as it changes. */
export const useWallCard = (): Card | null => useSyncExternalStore(wall?.subscribe ?? nothing, () => wall?.current() ?? null);
export const useWallOn = (): boolean => useSyncExternalStore(wall?.subscribe ?? nothing, () => wall?.isOn() ?? false);
export const useOwnLine = () => useSyncExternalStore(wall?.subscribe ?? nothing, () => wall?.own() ?? null);
/** Whether a line of one's own is known to be up, the wall read or not (K-1556). */
export const useLineUp = (): boolean => useSyncExternalStore(wall?.subscribe ?? nothing, () => wall?.lineUp() ?? false);
/** The floor as last read, and whether the last read failed (K-1563). */
export const useFloor = () => useSyncExternalStore(floor?.subscribe ?? nothing, () => floor?.current() ?? null);
export const useFloorFailed = (): boolean => useSyncExternalStore(floor?.subscribe ?? nothing, () => floor?.failed() ?? false);
/** The sentences one's own line can be, once the wall was read. */
export const useWallChoices = () => useSyncExternalStore(wall?.subscribe ?? nothing, () => wall?.choices() ?? null);
