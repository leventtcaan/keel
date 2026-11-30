/**
 * A fatal error's report, written to a file at once (ADR-230 #4): the app is about to die and SQLite's write may not finish, so
 * this one is synchronous (expo-file-system's File.write, checked against the installed SDK 57 types). The cache folder: a report
 * lost with a cleared cache is no loss. Read and removed at the next start (telemetry.recoverFatal). Never throws: the handler it
 * is called from must not fail.
 */
import { File, Paths } from 'expo-file-system';

import type { FatalFile } from './telemetry';

const NAME = 'telemetry-fatal.json';

export function deviceFatalFile(): FatalFile {
  const file = () => new File(Paths.cache, NAME);
  return {
    write: (text) => {
      try {
        file().write(text);
      } catch {
        // nothing more can be done while the app is going down
      }
    },
    read: () => {
      try {
        const found = file();
        return found.exists ? found.textSync() : null;
      } catch {
        return null;
      }
    },
    clear: () => {
      try {
        const found = file();
        if (found.exists) found.delete();
      } catch {
        // tried again at the next start
      }
    },
  };
}
