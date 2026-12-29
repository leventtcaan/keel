import { currentLink } from '@/navigation/oldLinks';

/** Every link from outside comes through here before a screen opens (expo-router): an old one is turned to the screen that took its place. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  return currentLink(path);
}
