/**
 * The global JavaScript error handler (ADR-230 #4): wraps React Native's ErrorUtils handler, reports, and then calls the one that
 * was there — the red box in development, the app's end in a release build. A fatal error is written to its file before that.
 */
export type GlobalHandler = (error: unknown, isFatal?: boolean) => void;
export type ErrorUtilsLike = { getGlobalHandler(): GlobalHandler; setGlobalHandler(handler: GlobalHandler): void };

/** Installs once per process; returns whether it did. */
let installed = false;

export function installGlobalErrorHandler(utils: ErrorUtilsLike | undefined, report: (error: unknown, fatal: boolean) => void): boolean {
  if (utils === undefined || installed) return false;
  installed = true;
  const previous = utils.getGlobalHandler();
  utils.setGlobalHandler((error, isFatal) => {
    try {
      report(error, isFatal === true);
    } catch {
      // a failing report must never hide the error itself
    }
    previous(error, isFatal);
  });
  return true;
}

/** Hermes' own rejection tracker (global.HermesInternal), the part this uses. */
export type RejectionTrackerHost = {
  enablePromiseRejectionTracker?: (options: { allRejections: boolean; onUnhandled: (id: number, error: unknown) => void; onHandled: (id: number) => void }) => void;
};

let tracking = false;

/**
 * A promise rejected with no one to catch it (ADR-230 #4): reported, never fatal — the app goes on. Only in a release build:
 * in development React Native installs its own tracker (LogBox's warning, Libraries/Core/polyfillPromise.js) and this would
 * replace it. Returns whether it installed.
 */
export function installRejectionTracker(host: RejectionTrackerHost | undefined, development: boolean, report: (error: unknown) => void): boolean {
  if (development || tracking || host?.enablePromiseRejectionTracker === undefined) return false;
  tracking = true;
  host.enablePromiseRejectionTracker({
    allRejections: true,
    onUnhandled: (_id, error) => {
      try {
        report(error);
      } catch {
        // a failing report must never become an error of its own
      }
    },
    onHandled: () => undefined,
  });
  return true;
}

/** For tests: lets the next install run again. */
export const resetErrorHandlerForTests = () => {
  installed = false;
  tracking = false;
};
