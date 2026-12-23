import { type ReactNode, createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { announce } from '@/components/ProblemText';
import { UndoBanner } from '@/components/UndoBanner';
import { t } from '@/copy';
import { tokens } from '@/theme/tokens';

/** What taking a save back came to. */
export type Undone =
  /** Taken back; `said` is told to VoiceOver ("Weigh-in taken back."). */
  | { done: true; said?: string }
  /** Not taken back; `message` says why, and `again` keeps the save open to another try (the connection may come back). */
  | { done: false; message: string; again: boolean };

/** Something was saved and can be taken back for a few seconds. */
export type Save = {
  /** What it says in place of "Saved", for a save that is not a save: "Deleted", "Removed". Already translated. */
  lead?: string;
  /** One short line after "Saved" ("80.2 kg"). Already translated. */
  detail?: string;
  /**
   * Takes the save back through the very calls the screen that saved it would make (the delete by id, the held send
   * dropped). Closed over services, never over the screen's state: that screen is gone by now.
   */
  undo?: () => Promise<Undone>;
};

type Shown = Save & { id: number };
type Channel = {
  shown: Shown | null;
  publish: (save: Save) => void;
  /** The banner is done (by time or by Undo): only if it is still the one shown, so a late call does not clear a newer save. */
  dismiss: (id: number) => void;
  /** A save was taken back: what the screens show changed again. */
  changed: () => void;
};

// Outside a provider (a screen under test) a save is told to nobody.
const Saved = createContext<Channel>({ shown: null, publish: () => {}, dismiss: () => {}, changed: () => {} });
/** How many times the user's records changed through a save or its Undo (K-1051): a number the reading screens watch. */
const Changes = createContext(0);
/**
 * The height of a screen's own bottom dock, when it has one and no tab bar under it (K-1521, O23): the banner stands above it
 * instead of the tab bar's height. null: no such screen, the tab bar's place. Each screen has its own entry, the one opened last
 * counting: a call opened over a call and closed again leaves the first one's dock in force (K-1557).
 */
const Lift = createContext<{ lift: number | null; setLift: (screen: string, height: number | null) => void }>({ lift: null, setLift: () => {} });

/**
 * The app's one "something was saved, here is how to take it back" (ADR-070 Ek 2 #6): a screen that keeps a weigh-in, a
 * cardio session or a meal publishes it as it closes; the banner at the root of the app shows it on whatever screen is
 * visible. One at a time: a second save replaces the first, whose Undo goes with its banner.
 */
export function SavedProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [changes, setChanges] = useState(0);
  const count = useRef(0);
  const changed = useCallback(() => setChanges((n) => n + 1), []);
  const publish = useCallback((save: Save) => {
    setShown({ ...save, id: ++count.current });
    setChanges((n) => n + 1);
  }, []);
  const dismiss = useCallback((id: number) => setShown((now) => (now !== null && now.id === id ? null : now)), []);
  const channel = useMemo(() => ({ shown, publish, dismiss, changed }), [shown, publish, dismiss, changed]);
  const [docks, setDocks] = useState<{ screen: string; height: number }[]>([]);
  const setLift = useCallback(
    (screen: string, height: number | null) =>
      setDocks((now) => {
        if (height === null) return now.filter((dock) => dock.screen !== screen);
        // Measured again, a dock keeps its place: a screen under another does not come to count over it.
        return now.some((dock) => dock.screen === screen) ? now.map((dock) => (dock.screen === screen ? { screen, height } : dock)) : [...now, { screen, height }];
      }),
    [],
  );
  const lift = docks.at(-1)?.height ?? null;
  const lifted = useMemo(() => ({ lift, setLift }), [lift, setLift]);
  return (
    <Saved.Provider value={channel}>
      <Lift.Provider value={lifted}>
        <Changes.Provider value={changes}>{children}</Changes.Provider>
      </Lift.Provider>
    </Saved.Provider>
  );
}

/**
 * Changes with every save and every save taken back (K-1051). The "+" opens its sheets over the tab in view, which keeps
 * its focus, so a screen that reads only on focus would go on showing the day before the save; useReadOnFocus reads again
 * on this. A save published again for another Undo try counts too: one read more, nothing wrong.
 */
export function useSavedChanges(): number {
  return useContext(Changes);
}

/**
 * A setting was saved on a page of its own (the profile's answers, the foods): no banner and nothing to take back, but the
 * screens that read it read again (the same count `useSavedChanges` watches).
 */
export function useSavedSignal(): () => void {
  return useContext(Saved).changed;
}

/**
 * For a sheet that can change what the tabs show without saving a record (today's change, a swap, a declared state): as it
 * closes it says so, and the tabs read again (K-1065). A sheet closing over a tab does not give the tab its focus back, so
 * without this the tab would go on showing the day before the change. A sheet that changed nothing costs one read more.
 */
export function useChangesOnClose(): void {
  const { changed } = useContext(Saved);
  useEffect(() => changed, [changed]);
}

/**
 * For a screen with its own bottom dock and no tab bar (the call screen): says the dock's height (its onLayout), and the banner
 * stands above it, not on its buttons. Null (not measured yet) leaves the banner where it is; leaving the screen puts it back to
 * the dock of the screen under it, or the tab bar.
 */
export function useBannerLift(height: number | null): void {
  const { setLift } = useContext(Lift);
  const screen = useId();
  useEffect(() => {
    if (height !== null) setLift(screen, height);
  }, [height, screen, setLift]);
  useEffect(() => () => setLift(screen, null), [screen, setLift]);
}

/** The screen's way to say "this was saved, and this takes it back". */
export function useSaved(): (save: Save) => void {
  return useContext(Saved).publish;
}

/**
 * The banner of the last save, over the tab bar (K-1048: the tab bar's height and a small gap above the safe area; the "+" it
 * once cleared is gone, ADR-098 #2, K-1274), or over a screen's own dock (useBannerLift). Mounted once, at the root of the app, so it is the same on
 * every tab and after any sheet closes. Its time is the parameter `undo_banner_ms`; while it is up, Undo is there, and once
 * it is gone the save cannot be taken back from here.
 */
export function SavedBanner() {
  const { shown, publish, dismiss, changed } = useContext(Saved);
  const insets = useContext(SafeAreaInsetsContext);
  const { lift } = useContext(Lift);
  if (shown === null) return null;

  const undoCall = shown.undo;
  const undo = async () => {
    if (undoCall === undefined) return;
    let result: Undone;
    try {
      result = await undoCall();
    } catch {
      result = { done: false, message: t('undoBanner.failed'), again: true };
    }
    if (result.done) {
      changed();
      if (result.said !== undefined) announce(result.said);
      return;
    }
    announce(result.message);
    Alert.alert(result.message);
    // Not taken back, but still possible: the banner comes back, with a new time.
    if (result.again) publish({ lead: shown.lead, detail: shown.detail, undo: shown.undo });
  };

  return (
    <UndoBanner
      key={shown.id}
      lead={shown.lead}
      detail={shown.detail}
      onUndo={undoCall === undefined ? undefined : () => void undo()}
      onDismiss={() => dismiss(shown.id)}
      bottomOffset={(insets?.bottom ?? 0) + (lift === null ? tokens.size.tabBar : lift) + tokens.space.sm}
    />
  );
}
