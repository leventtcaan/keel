/**
 * The session as a Live Activity (K-1390, ADR-190): what the lock screen and the Dynamic Island draw. This file imports the native
 * packages at its top, so only `liveSession.ts` reads it, lazily and inside a try: a build without the module never loads it
 * (K-1026). The layout function is one of `expo-widgets`' own: Babel turns it into a string that the widget extension runs, so it
 * can use nothing from this file but the swift-ui names (the extension has them as globals), its props and its environment.
 * Every word and colour comes in as props from the copy file and the theme (K2).
 *
 * The lock screen is the notebook (ADR-094): the paper (or the dark ground) with the move in the serif, which set in the ink,
 * petrol for the set to do and coral for the rest's clock (coral is "where you are", the clock in the app is coral too). The
 * Dynamic Island is always black, so it takes the dark side's colours. Out of date (killed, the rest long over), it says so
 * instead of a clock it can no longer vouch for.
 */
import { Button, HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { activityBackgroundTint, buttonStyle, controlSize, font, foregroundStyle, frame, lineLimit, monospacedDigit, padding, tint } from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity } from 'expo-widgets';

import type { SessionLiveProps } from './liveSession';

export const sessionActivity = createLiveActivity<SessionLiveProps>('KeelSession', (props, environment) => {
  'widget';
  const side = environment.colorScheme === 'dark' ? props.dark : props.light;
  const island = props.dark;
  const stale = environment.isStale === true;
  const resting = props.phase === 'rest' && !stale;
  const cardio = props.phase === 'cardio' && !stale;
  const range = { lower: new Date(props.since), upper: new Date(props.endsAt) };
  const clock = (size: number, color: string, width?: number) => (
    <Text
      timerInterval={range}
      countsDown
      modifiers={[font({ size, weight: 'semibold', design: 'rounded' }), monospacedDigit(), foregroundStyle(color), ...(width ? [frame({ width })] : [])]}
    />
  );
  // The cardio's clock counts up from its start (K-1442).
  const up = (size: number, color: string, width?: number) => (
    <Text
      timerInterval={range}
      countsDown={false}
      modifiers={[font({ size, weight: 'semibold', design: 'rounded' }), monospacedDigit(), foregroundStyle(color), ...(width ? [frame({ width })] : [])]}
    />
  );
  const count = (size: number, color: string) => (
    <Text modifiers={[font({ size, weight: 'semibold', design: 'rounded' }), monospacedDigit(), foregroundStyle(color)]}>{props.count}</Text>
  );
  const lines = (colors: typeof side) => (
    <VStack alignment="leading" spacing={2}>
      <Text modifiers={[font({ size: 17, weight: 'semibold', design: 'serif' }), foregroundStyle(colors.ink), lineLimit(1)]}>{props.move}</Text>
      <Text modifiers={[font({ size: 14 }), foregroundStyle(colors.muted), lineLimit(1)]}>{stale ? props.stale : props.detail}</Text>
    </VStack>
  );
  const then =
    props.then === '' ? null : <Text modifiers={[font({ size: 13 }), foregroundStyle(side.muted), lineLimit(1)]}>{props.then}</Text>;
  // The move's name, short, where the island has room for a word (its leading side while a set is to do).
  const name = (color: string) => (
    <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(color), lineLimit(1), frame({ maxWidth: 72 })]}>{props.move}</Text>
  );
  const trailing = (size: number, colors: typeof side, width?: number) =>
    resting ? clock(size, colors.progress, width) : cardio ? up(size, colors.progress, width) : props.count === '' ? name(colors.action) : count(size, colors.action);
  // The session run from the lock screen (K-1441, ADR-241): one wide button for the set, two for the rest. Each press runs in the
  // app's process (`LiveActivityIntent`), which does what the screen's own button does. Not drawn once out of date or paused.
  const buttons = (colors: typeof side) => {
    if (stale || !props.interactive) return null;
    if (resting && props.canRest)
      return (
        <HStack spacing={8}>
          <Button target="skip" label={props.skipWord} modifiers={[buttonStyle('borderedProminent'), controlSize('large'), tint(colors.action), frame({ maxWidth: 400 })]} />
          <Button target="more" label={props.moreWord} modifiers={[buttonStyle('bordered'), controlSize('large'), tint(colors.action)]} />
        </HStack>
      );
    if (cardio)
      return <Button target="done" label={props.logWord} modifiers={[buttonStyle('borderedProminent'), controlSize('large'), tint(colors.action), frame({ maxWidth: 400 })]} />;
    if (props.phase === 'set' && props.canDone)
      return <Button target={`done:${props.doneKey}`} label={props.doneWord} modifiers={[buttonStyle('borderedProminent'), controlSize('large'), tint(colors.action), frame({ maxWidth: 400 })]} />;
    return null;
  };
  const islandBottom = (
    <VStack alignment="leading" spacing={6}>
      {props.then === '' ? null : <Text modifiers={[font({ size: 13 }), foregroundStyle(island.muted), lineLimit(1)]}>{props.then}</Text>}
      {buttons(island)}
    </VStack>
  );
  return {
    banner: (
      <VStack alignment="leading" spacing={6} modifiers={[padding({ all: 16 }), activityBackgroundTint(side.ground)]}>
        <HStack spacing={12}>
          {lines(side)}
          <Spacer />
          {trailing(34, side)}
        </HStack>
        {then}
        {buttons(side)}
      </VStack>
    ),
    compactLeading: resting ? (
      <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(island.progress)]}>{props.restWord}</Text>
    ) : (
      name(island.ink)
    ),
    compactTrailing: trailing(14, island, 48),
    minimal: resting ? clock(11, island.progress, 36) : cardio ? up(11, island.progress, 36) : count(11, island.action),
    expandedLeading: <VStack modifiers={[padding({ leading: 4 })]}>{lines(island)}</VStack>,
    expandedTrailing: trailing(26, island, 80),
    expandedBottom: islandBottom,
  };
});
