/**
 * Settings › Reminders (K-410, K-1043): one switch for the three kinds, a one-line footer naming them (the full paragraph is on
 * the routine page, in front of the user's own sentence); on and off; iOS Settings when iOS says no; and the routine row that
 * opens the page for the sentence, the training reminder's words.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { t } from '@/copy';
import { formatTime } from '@/copy/format';
import { notificationParams as P } from '@/notifications/params';
import type { NotificationPermission, ReminderSettings } from '@/notifications/reminders';
import { RemindersSection } from '@/settings/RemindersSection';
import { RoutineEditor } from '@/settings/RoutineEditor';
import { ThemeProvider } from '@/theme/theme';

import trCopy from '../../../../data/copy/tr.json';

let mockSettings: ReminderSettings = { enabled: false, cue: '' };
let mockPermission: NotificationPermission = { granted: false, canAskAgain: true };
let mockRoutine: { minute: number; source: 'yours' | 'learned' | 'usual'; days: string[] } = { minute: 7 * 60 + 10, source: 'learned', days: ['MONDAY', 'THURSDAY'] };
// iOS's own time picker (SwiftUI, @expo/ui): a stand-in that shows the time it holds and lets a test pick one.
jest.mock('@expo/ui/swift-ui', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    Host: ({ children }: { children: unknown }) => children,
    DatePicker: ({ selection, onDateChange, title }: { selection: Date; onDateChange: (d: Date) => void; title: string }) => (
      <Pressable accessibilityLabel={title} onPress={() => onDateChange(new Date(2026, 0, 1, 19, 15))}>
        <Text>{`${selection.getHours()}:${selection.getMinutes()}`}</Text>
      </Pressable>
    ),
  };
});
let mockWalks: { id: string; name: string; km: number }[] = [];
const mockListeners = new Set<() => void>();
const mockChange = (next: Partial<ReminderSettings>) => {
  mockSettings = { ...mockSettings, ...next };
  mockListeners.forEach((listener) => listener());
};
const mockServices = {
  reminders: {
    current: () => mockSettings,
    subscribe: (listener: () => void) => {
      mockListeners.add(listener);
      return () => mockListeners.delete(listener);
    },
    permission: jest.fn(async () => mockPermission),
    turnOn: jest.fn(async (): Promise<NotificationPermission> => {
      if (mockPermission.canAskAgain) mockPermission = { granted: true, canAskAgain: false };
      if (mockPermission.granted) mockChange({ enabled: true });
      return mockPermission;
    }),
    turnOff: jest.fn(async () => mockChange({ enabled: false })),
    setCue: jest.fn(async (text: string) => mockChange({ cue: text.trim() })),
    routine: jest.fn(async () => mockRoutine),
    showOnLockScreen: jest.fn(async (): Promise<NotificationPermission> => {
      mockPermission = { granted: true, canAskAgain: false };
      return mockPermission;
    }),
    setTrainingTime: jest.fn(async (minute: number | null) => {
      mockRoutine = minute === null ? { ...mockRoutine, minute: 7 * 60 + 10, source: 'learned' } : { ...mockRoutine, minute, source: 'yours' };
    }),
  },
  walks: { current: () => mockWalks, subscribe: () => () => {} },
  report: jest.fn(),
};
const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args), back: () => mockBack() } }));
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));
// The app coming back to the front (AppState), captured so a test can send it — as after a trip to iOS Settings.
let mockForeground: (state: string) => void = () => {};
jest.mock('react-native/Libraries/AppState/AppState', () => ({
  __esModule: true,
  default: {
    addEventListener: (_type: string, listener: (state: string) => void) => {
      mockForeground = listener;
      return { remove: () => {} };
    },
    currentState: 'active',
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockSettings = { enabled: false, cue: '' };
  mockPermission = { granted: false, canAskAgain: true };
  mockRoutine = { minute: 7 * 60 + 10, source: 'learned', days: ['MONDAY', 'THURSDAY'] };
  mockWalks = [];
  mockListeners.clear();
});

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <RemindersSection />
    </ThemeProvider>,
  );
  await act(async () => {});
}
const press = async (name: string) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await act(async () => {});
};
const reminders = () => screen.getByRole('switch', { name: t('settings.reminders.title') });
const flip = async (to: boolean) => {
  await fireEvent(reminders(), 'valueChange', to);
  await act(async () => {});
};

test('off: the switch is off and one line says what turning it on brings; turning it on asks iOS and shows it on, the kinds named', async () => {
  await show();
  expect(reminders()).toHaveProp('value', false);
  // Off, one line says what turning it on brings (ADR-094 Ek 9, K-1258); on, the line names the kinds.
  expect(screen.getByText(t('settings.reminders.offLine'))).toBeTruthy();
  // The paragraph is on the routine page, not under the switch.
  await flip(true);
  expect(mockServices.reminders.turnOn).toHaveBeenCalledTimes(1);
  expect(reminders()).toHaveProp('value', true);
  expect(screen.getByText(t('settings.reminders.kinds'))).toBeTruthy();
});

test('Your routine is a row that opens the routine page, showing the sentence on its right', async () => {
  mockSettings = { enabled: true, cue: 'Lunch break' };
  mockPermission = { granted: true, canAskAgain: false };
  await show();
  await press(`${t('settings.reminders.routine')}, Lunch break`);
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings-detail', params: { part: 'routine' } });
});

test('iOS said no for good: the footer says so with the way to iOS Settings, and the switch stays off', async () => {
  mockServices.reminders.turnOn.mockImplementationOnce(async () => (mockPermission = { granted: false, canAskAgain: false }));
  const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  await show();
  await flip(true);
  expect(screen.getByText(t('settings.reminders.blocked'))).toBeTruthy();
  expect(reminders()).toHaveProp('value', false);
  await press(t('settings.reminders.openSettings'));
  expect(open).toHaveBeenCalledTimes(1);
});

test('already refused when the screen opens: the way to iOS Settings, in place of the kinds line', async () => {
  mockPermission = { granted: false, canAskAgain: false };
  await show();
  expect(screen.getByRole('button', { name: t('settings.reminders.openSettings') })).toBeTruthy();
  expect(screen.queryByText(t('settings.reminders.kinds'))).toBeNull();
});

test('on, but turned off in iOS Settings since: it says so, and the switch is not on', async () => {
  mockSettings = { enabled: true, cue: '' };
  mockPermission = { granted: false, canAskAgain: false };
  await show();
  expect(screen.getByText(t('settings.reminders.blocked'))).toBeTruthy();
  expect(reminders()).toHaveProp('value', false);
});

test('turning off goes through the service', async () => {
  mockSettings = { enabled: true, cue: '' };
  mockPermission = { granted: true, canAskAgain: false };
  await show();
  expect(reminders()).toHaveProp('value', true);
  await flip(false);
  expect(mockServices.reminders.turnOff).toHaveBeenCalledTimes(1);
  expect(reminders()).toHaveProp('value', false);
});

test('only the check-in morning on (from the plan, K-967): said, and all three a tap away', async () => {
  mockSettings = { enabled: true, cue: '', only: 'check_in' };
  mockPermission = { granted: true, canAskAgain: false };
  await show();
  expect(screen.getByText(t('settings.reminders.onlyCheckIn'))).toBeOnTheScreen();
  await press(t('settings.reminders.turnOnAll'));
  expect(mockServices.reminders.turnOn).toHaveBeenCalledWith();
});

test('the check-in morning alone, but no calls (no health data consent, K-992): not shown as on; all three a tap away', async () => {
  mockSettings = { enabled: true, cue: '', only: 'check_in', noCalls: true };
  mockPermission = { granted: true, canAskAgain: false };
  await show();
  expect(screen.getByText(t('settings.reminders.noCalls'))).toBeOnTheScreen();
  expect(reminders()).toHaveProp('value', false);
  expect(screen.queryByText(t('settings.reminders.onlyCheckIn'))).toBeNull();
  await press(t('settings.reminders.turnOnAll'));
  expect(mockServices.reminders.turnOn).toHaveBeenCalledWith();
});

test('a failure is worded, and reported by name only', async () => {
  mockServices.reminders.turnOn.mockRejectedValueOnce(Object.assign(new Error('the sheet failed'), { name: 'PermissionFailed' }));
  await show();
  await flip(true);
  expect(screen.getByText(t('settings.reminders.failed'))).toBeTruthy();
  expect(mockServices.report).toHaveBeenCalledWith({ name: 'PermissionFailed' });
});

test('back from iOS Settings: the permission is read again — blocked becomes off, "On" becomes blocked', async () => {
  mockPermission = { granted: false, canAskAgain: false };
  await show();
  expect(screen.getByText(t('settings.reminders.blocked'))).toBeTruthy();
  mockPermission = { granted: true, canAskAgain: false };
  await act(async () => mockForeground('active'));
  expect(screen.queryByText(t('settings.reminders.blocked'))).toBeNull();
  await flip(true);
  expect(reminders()).toHaveProp('value', true);
  mockPermission = { granted: false, canAskAgain: false };
  await act(async () => mockForeground('background'));
  expect(reminders()).toHaveProp('value', true); // only coming to the front reads it
  await act(async () => mockForeground('active'));
  expect(reminders()).toHaveProp('value', false);
  expect(screen.getByText(t('settings.reminders.blocked'))).toBeTruthy();
});

test('delivered quietly (provisional, ADR-120 #7): on, said to be quiet, and the lock screen a tap away', async () => {
  mockSettings = { enabled: true, cue: '' };
  mockPermission = { granted: true, canAskAgain: true, provisional: true };
  await show();
  expect(reminders()).toHaveProp('value', true);
  expect(screen.getByText(t('settings.reminders.quiet'))).toBeTruthy();
  await press(t('settings.reminders.showOnLockScreen'));
  expect(mockServices.reminders.showOnLockScreen).toHaveBeenCalledTimes(1);
  expect(screen.getByText(t('settings.reminders.kinds'))).toBeTruthy();
});

test('an older answer does not overwrite a newer one', async () => {
  let answerFirst: (p: NotificationPermission) => void = () => {};
  mockServices.reminders.permission.mockImplementationOnce(() => new Promise((resolve) => (answerFirst = resolve)));
  mockPermission = { granted: false, canAskAgain: false };
  await show();
  await act(async () => mockForeground('active')); // the second read answers at once: blocked
  await act(async () => answerFirst({ granted: true, canAskAgain: false })); // the first, older, answers late
  expect(screen.getByText(t('settings.reminders.blocked'))).toBeTruthy();
});

describe('the routine page (RoutineEditor)', () => {
  async function showPage() {
    await render(
      <ThemeProvider scheme="light">
        <RoutineEditor />
      </ThemeProvider>,
    );
    await act(async () => {});
  }

  test('one line on what the words are for, then sentences to tap that fill the field (K-1062)', async () => {
    await showPage();
    expect(screen.getByText(t('settings.reminders.cue.hint'))).toBeTruthy();
    const options = ['bagReady', 'shortCounts', 'planReady', 'gearOn'].map((id) => t(`settings.reminders.cue.options.${id}`));
    for (const words of options) expect(screen.getByRole('button', { name: words })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: options[2] }));
    expect(screen.getByLabelText(t('settings.reminders.cue.label')).props.value).toBe(options[2]);
    await press(t('settings.reminders.cue.saveLabel'));
    expect(mockServices.reminders.setCue).toHaveBeenCalledWith(options[2]);
  });

  test('no sentence to tap names a time of day: the training reminder rings at the training time, never at the chip\'s (#906)', async () => {
    await showPage();
    const timeWords = /morning|lunch|noon|evening|night|work|sabah|öğle|akşam|gece|iş/i;
    for (const id of ['bagReady', 'shortCounts', 'planReady', 'gearOn'] as const) {
      expect(screen.getByRole('button', { name: t(`settings.reminders.cue.options.${id}`) })).toBeTruthy();
      expect(t(`settings.reminders.cue.options.${id}`)).not.toMatch(timeWords);
      expect(trCopy.settings.reminders.cue.options[id]).not.toMatch(timeWords);
    }
  });

  test('when the training reminder comes: the time and the days, and where the time is from (ADR-120 #4)', async () => {
    await showPage();
    const time = formatTime(new Date(2026, 0, 1, 7, 10));
    expect(screen.getByText(t('settings.reminders.time.summary', { time, days: 'Mon, Thu' }))).toBeTruthy();
    expect(screen.getByText(t('settings.reminders.time.source.learned', { minutes: P.trainingLeadMinutes }))).toBeTruthy();
    expect(screen.queryByRole('button', { name: t('settings.reminders.time.learn') })).toBeNull();
  });

  test('a time picked is the user\'s own; then the way back to the learned one is offered', async () => {
    await showPage();
    await fireEvent.press(screen.getByLabelText(t('settings.reminders.time.label')));
    expect(mockServices.reminders.setTrainingTime).toHaveBeenCalledWith(19 * 60 + 15);
    await act(async () => {});
    expect(screen.getByText(t('settings.reminders.time.source.yours', { minutes: P.trainingLeadMinutes }))).toBeTruthy();
    // The time the user set is said as it is, not as "around" it.
    expect(screen.getByText(t('settings.reminders.time.summaryYours', { time: formatTime(new Date(2026, 0, 1, 19, 15)), days: 'Mon, Thu' }))).toBeTruthy();
    await press(t('settings.reminders.time.learn'));
    expect(mockServices.reminders.setTrainingTime).toHaveBeenLastCalledWith(null);
  });

  test('nothing learned yet: said so, with the usual time', async () => {
    mockRoutine = { minute: 18 * 60, source: 'usual', days: ['MONDAY'] };
    await showPage();
    expect(screen.getByText(t('settings.reminders.time.source.usual', { minutes: P.trainingLeadMinutes }))).toBeTruthy();
  });

  test('tapping the chosen sentence again clears it', async () => {
    mockSettings = { enabled: true, cue: t('settings.reminders.cue.options.planReady') };
    await showPage();
    const chip = screen.getByRole('button', { name: t('settings.reminders.cue.options.planReady') });
    expect(chip.props.accessibilityState.selected).toBe(true);
    await fireEvent.press(chip);
    expect(screen.getByLabelText(t('settings.reminders.cue.label')).props.value).toBe('');
  });

  test('the sentence: shown as kept, saved when changed, and only then; saved, the page closes', async () => {
    mockSettings = { enabled: true, cue: 'Lunch break' };
    mockPermission = { granted: true, canAskAgain: false };
    await showPage();
    const field = screen.getByLabelText(t('settings.reminders.cue.label'));
    expect(field.props.value).toBe('Lunch break');
    expect(field.props.maxLength).toBe(P.cueMaxChars);
    const save = () => screen.getByRole('button', { name: t('settings.reminders.cue.saveLabel') });
    expect(save().props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(field, 'After work, straight to the gym');
    expect(save().props.accessibilityState.disabled).toBe(false);
    await press(t('settings.reminders.cue.saveLabel'));
    expect(mockServices.reminders.setCue).toHaveBeenCalledWith('After work, straight to the gym');
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  test('a sentence that could not be kept says so and the page stays', async () => {
    mockServices.reminders.setCue.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'DiskFull' }));
    await showPage();
    await fireEvent.changeText(screen.getByLabelText(t('settings.reminders.cue.label')), 'Early');
    await press(t('settings.reminders.cue.saveLabel'));
    expect(screen.getByText(t('settings.reminders.failed'))).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
  });
});

// The fourth kind (ADR-090 #2, K-1063).
describe('the meal reminder, the fourth kind', () => {
  const meals = () => screen.getByRole('switch', { name: t('settings.reminders.meals') });

  test('the list says the kinds in one line (the weigh-in morning too, ADR-120 #5), and the meal reminder has its own row', async () => {
    // On: the line names the kinds and the meal row is there (off, neither is; ADR-094 Ek 9, K-1258).
    mockSettings = { enabled: true, cue: '' };
    mockPermission = { granted: true, canAskAgain: false };
    await show();
    expect(screen.getByText(t('settings.reminders.kinds'))).toBeTruthy();
    expect(t('settings.reminders.kinds')).toMatch(/meals/);
    expect(t('settings.reminders.kinds')).toMatch(/weigh-in/);
    expect(meals()).toBeTruthy();
  });

  test('with reminders off there is no meal row to switch; it waits for the rest (ADR-094 Ek 9, K-1258)', async () => {
    await show();
    expect(screen.queryByRole('switch', { name: t('settings.reminders.meals') })).toBeNull();
  });

  test('with reminders on it is on with them, and off on its own it leaves the other kinds alone', async () => {
    mockSettings = { enabled: true, cue: '' };
    mockPermission = { granted: true, canAskAgain: false };
    const setMeals = jest.fn(async (on: boolean) => mockChange(on ? { mealsOff: undefined } : { mealsOff: true }));
    (mockServices.reminders as unknown as { setMeals: typeof setMeals }).setMeals = setMeals;
    await show();
    expect(meals()).toHaveProp('value', true);
    await act(async () => fireEvent(meals(), 'valueChange', false));
    expect(setMeals).toHaveBeenCalledWith(false);
    expect(meals()).toHaveProp('value', false);
    expect(reminders()).toHaveProp('value', true);
  });

  test('the photo morning: no switch while reminders are off', async () => {
    await show();
    expect(screen.queryByRole('switch', { name: t('settings.reminders.photos') })).toBeNull();
  });

  test('the photo morning (ADR-220 #3): its own switch while reminders are on, off on its own leaves the rest', async () => {
    mockSettings = { enabled: true, cue: '' };
    mockPermission = { granted: true, canAskAgain: false };
    const setPhotos = jest.fn(async (on: boolean) => mockChange(on ? { photosOff: undefined } : { photosOff: true }));
    (mockServices.reminders as unknown as { setPhotos: typeof setPhotos }).setPhotos = setPhotos;
    await show();
    const photos = () => screen.getByRole('switch', { name: t('settings.reminders.photos') });
    expect(photos()).toHaveProp('value', true);
    await act(async () => fireEvent(photos(), 'valueChange', false));
    expect(setPhotos).toHaveBeenCalledWith(false);
    expect(photos()).toHaveProp('value', false);
    expect(reminders()).toHaveProp('value', true);
  });

  test('the check-in morning on alone: no photo switch, since it would not ring; "Turn on all of them" is the step', async () => {
    mockSettings = { enabled: true, cue: '', only: 'check_in' };
    mockPermission = { granted: true, canAskAgain: false };
    await show();
    expect(screen.queryByRole('switch', { name: t('settings.reminders.photos') })).toBeNull();
    expect(screen.getByRole('button', { name: t('settings.reminders.turnOnAll') })).toBeTruthy();
  });

  test('the photo gap (ADR-220 #2): a row, on or off, saying the gap and opening its page', async () => {
    await show();
    const row = screen.getByRole('button', { name: `${t('settings.photos.title')}, ${t('photos.every', { weeks: 4 })}` });
    await fireEvent.press(row);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings-detail', params: { part: 'photos' } });
  });

  test('a gap chosen is the one the row says', async () => {
    mockSettings = { enabled: false, cue: '', photoWeeks: 2 };
    await show();
    expect(screen.getByRole('button', { name: `${t('settings.photos.title')}, ${t('photos.every', { weeks: 2 })}` })).toBeOnTheScreen();
  });

  test('"Turn on all of them" when the check-in morning was on alone', async () => {
    mockSettings = { enabled: true, cue: '', only: 'check_in' };
    mockPermission = { granted: true, canAskAgain: false };
    await show();
    expect(screen.getByRole('button', { name: t('settings.reminders.turnOnAll') })).toBeTruthy();
    expect(t('settings.reminders.turnOnAll')).toBe('Turn on all of them');
  });
});

// The walk page was the only way to My walks; it is gone (ADR-286 #4), the walks a person typed are not (K-1591).
describe('My walks, under the evening walk switch', () => {
  const walksRow = () => screen.queryByRole('button', { name: new RegExp(`^${t('settings.walks.title')}`) });
  const allowed = { granted: true, canAskAgain: false };

  test('with the evening walk idea on: a row that opens them', async () => {
    mockSettings = { enabled: true, cue: '', walkOn: true };
    mockPermission = allowed;
    await show();
    await press(`${t('settings.walks.title')}, ${t('settings.walks.none')}`);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings-detail', params: { part: 'walks' } });
  });

  test('with it off and none kept: no row, as nothing uses them', async () => {
    mockSettings = { enabled: true, cue: '' };
    mockPermission = allowed;
    await show();
    expect(walksRow()).toBeNull();
  });

  test('walks kept stay in reach, to see and remove, even with every reminder off', async () => {
    mockWalks = [{ id: '1', name: 'Gym', km: 1.8 }];
    await show();
    expect(screen.getByRole('button', { name: `${t('settings.walks.title')}, ${t('settings.walks.count', { count: 1 })}` })).toBeOnTheScreen();
  });
});
