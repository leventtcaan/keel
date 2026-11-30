/**
 * The widget's port (K-1391, ADR-191): it writes two timeline entries (now, and the next midnight's), writes the same words once, and a
 * build without the native module does nothing and never throws (K-1026). The layout is read on first use, so each test loads afresh.
 */
import { t } from '@/copy';
import { palettes } from '@/theme/tokens';
import { emptySnapshot, nextDay, type WidgetSnapshot } from '@/widgets/snapshot';

const snapshot = (): WidgetSnapshot => {
  const empty = emptySnapshot('2026-12-01');
  return { ...empty, food: { lead: 'Food left', kcal: '1,250 kcal', protein: '65 g protein' } };
};

function load(options: { missing?: boolean } = {}) {
  const updateTimeline = jest.fn();
  const layoutLoaded = jest.fn();
  jest.doMock('@/widgets/nativeWidgets', () => ({ hasNativeWidgets: () => options.missing !== true }));
  jest.doMock('@/widgets/todayWidget', () => {
    layoutLoaded();
    if (options.missing === true) throw new Error("Cannot find native module 'ExpoWidgets'");
    return { todayWidget: { updateTimeline } };
  });
  let port!: typeof import('@/widgets/homeWidgets');
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    port = require('@/widgets/homeWidgets') as typeof import('@/widgets/homeWidgets');
  });
  return { port, updateTimeline, layoutLoaded };
}

afterEach(() => jest.resetModules());

test('two entries: now, and from the next midnight the next day’s words; the frame’s words and the theme’s colours with them', () => {
  const { port, updateTimeline } = load();
  const now = new Date(2026, 11, 1, 18, 30);
  port.homeWidgets.show(snapshot(), now);
  const [entries] = updateTimeline.mock.calls[0];
  expect(entries).toHaveLength(2);
  expect(entries[0].date).toEqual(now);
  expect(entries[0].props.food).toEqual(snapshot().food);
  expect(entries[1].date).toEqual(new Date(2026, 11, 2));
  expect(entries[1].props.lines).toEqual(nextDay(snapshot(), '2026-12-02').lines);
  expect(entries[1].props.food).toBeNull();
  expect(entries[0].props.heading.call).toBe(t('widget.heading.call'));
  expect(entries[0].props.light.ground).toBe(palettes.light.background);
  expect(entries[0].props.dark.action).toBe(palettes.dark.accent);
});

test('the same words twice are written once; a change is written', () => {
  const { port, updateTimeline } = load();
  port.homeWidgets.show(snapshot());
  port.homeWidgets.show(snapshot());
  expect(updateTimeline).toHaveBeenCalledTimes(1);
  port.homeWidgets.show({ ...snapshot(), food: null });
  expect(updateTimeline).toHaveBeenCalledTimes(2);
});

test('a refusal is tried again at the next read; a build without the module never throws', () => {
  const { port, updateTimeline } = load();
  updateTimeline.mockImplementationOnce(() => {
    throw new Error('UpdatedTimelineWithoutLayout');
  });
  expect(() => port.homeWidgets.show(snapshot())).not.toThrow();
  port.homeWidgets.show(snapshot());
  expect(updateTimeline).toHaveBeenCalledTimes(2);
  const missing = load({ missing: true });
  expect(() => missing.port.homeWidgets.show(snapshot())).not.toThrow();
  expect(() => missing.port.homeWidgets.clear()).not.toThrow();
  // Without the native half the heavy layout file is never loaded at all (an older build, Expo Go, the tests).
  expect(missing.layoutLoaded).not.toHaveBeenCalled();
});

test('signed out, the widget is given the empty week', () => {
  const { port, updateTimeline } = load();
  port.homeWidgets.clear(new Date(2026, 11, 1, 9));
  expect(updateTimeline.mock.calls[0][0][0].props.lines.train).toBe(t('widget.empty'));
});
