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

/** For tests: lets the next install run again. */
export const resetErrorHandlerForTests = () => {
  installed = false;
};
