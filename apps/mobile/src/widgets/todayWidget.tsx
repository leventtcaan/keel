/**
 * The "This week" widget (K-1391, ADR-191): one widget, every size. The home screen's small and medium, the lock screen's rectangular,
 * inline and round. This file imports the native packages at its top, so only `homeWidgets.ts` reads it, lazily and inside a try
 * (K-1026). The layout is one of `expo-widgets`' own: Babel turns it into a string the widget extension runs, so it can use nothing
 * from this file but the swift-ui names (globals in the extension), its props and its environment. Words and colours come in as
 * props (K2).
 *
 * The notebook (ADR-094): the paper, or the dark ground, the session's name in the serif, the call's label in petrol (the decision),
 * the food left in the rounded figures. Tinted and on the lock screen iOS draws it in one colour: the layout keeps its hierarchy by
 * weight and size alone. The lock screen sides get no food (the snapshot does not carry it there, V3).
 */
import { AccessoryWidgetBackground, HStack, Link, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import { containerBackground, font, foregroundStyle, frame, lineLimit, privacySensitive, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget } from 'expo-widgets';

import type { LiveColors } from '@/train/liveSession';

import type { WidgetFood, WidgetLines } from './snapshot';

export type TodayWidgetProps = {
  lines: WidgetLines;
  food: WidgetFood | null;
  heading: { train: string; food: string; call: string; weighIns: string };
  links: { today: string; call: string; weighIn: string };
  light: LiveColors;
  dark: LiveColors;
};

export const todayWidget = createWidget<TodayWidgetProps>('KeelToday', (props, environment) => {
  'widget';
  const c = environment.colorScheme === 'dark' ? props.dark : props.light;
  const { lines, food, heading, links } = props;
  const family = environment.widgetFamily;
  const label = (text: string) => <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(c.muted), lineLimit(1)]}>{text}</Text>;
  const train = (size: number, limit: number) => (
    <VStack alignment="leading" spacing={1}>
      <Text modifiers={[font({ size, weight: 'semibold', design: 'serif' }), foregroundStyle(c.ink), lineLimit(limit)]}>{lines.train}</Text>
      {lines.trainSub === null ? null : <Text modifiers={[font({ size: 12 }), foregroundStyle(c.muted), lineLimit(1)]}>{lines.trainSub}</Text>}
    </VStack>
  );
  const foodBlock =
    food === null ? null : (
      <VStack alignment="leading" spacing={1} modifiers={[privacySensitive()]}>
        {label(food.lead)}
        {food.kcal === null ? null : (
          <Text modifiers={[font({ size: 20, weight: 'semibold', design: 'rounded' }), foregroundStyle(c.ink), lineLimit(1)]}>{food.kcal}</Text>
        )}
        <Text modifiers={[font({ size: 12, design: 'rounded' }), foregroundStyle(c.muted), lineLimit(1)]}>{food.protein}</Text>
      </VStack>
    );
  const ground = containerBackground(c.ground, 'widget');
  // Built outside the JSX children (the raw-text guard reads them).
  const weighInsBlock =
    lines.weighIns === null ? null : (
      <VStack alignment="leading" spacing={1}>
        {label(heading.weighIns)}
        <Text modifiers={[font({ size: 20, weight: 'semibold', design: 'rounded' }), foregroundStyle(lines.weighInsReached ? c.action : c.ink)]}>{lines.weighIns}</Text>
      </VStack>
    );

  if (family === 'accessoryInline') {
    return <Text modifiers={[widgetURL(links.call)]}>{lines.inline}</Text>;
  }
  if (family === 'accessoryCircular') {
    return (
      <ZStack modifiers={[widgetURL(links.weighIn)]}>
        <AccessoryWidgetBackground />
        <VStack spacing={0}>
          <Text modifiers={[font({ size: 16, weight: 'semibold', design: 'rounded' }), lineLimit(1)]}>{lines.weighInsShort ?? ''}</Text>
          <Text modifiers={[font({ size: 9, weight: 'medium' }), lineLimit(1), frame({ maxWidth: 46 })]}>{heading.weighIns}</Text>
        </VStack>
      </ZStack>
    );
  }
  if (family === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[frame({ maxWidth: 1000, alignment: 'topLeading' }), widgetURL(links.call)]}>
        <Text modifiers={[font({ size: 15, weight: 'bold', design: 'serif' }), lineLimit(1)]}>{lines.call}</Text>
        {lines.callNext === null ? null : <Text modifiers={[font({ size: 12 }), lineLimit(1)]}>{lines.callNext}</Text>}
        <Text modifiers={[font({ size: 12, weight: 'medium' }), lineLimit(1)]}>{lines.lockFoot}</Text>
      </VStack>
    );
  }
  if (family === 'systemMedium') {
    return (
      <HStack alignment="top" spacing={14} modifiers={[ground, widgetURL(links.today)]}>
        <VStack alignment="leading" spacing={6} modifiers={[frame({ maxWidth: 1000, maxHeight: 1000, alignment: 'topLeading' })]}>
          {label(heading.train)}
          {train(17, 2)}
          <Spacer />
          {foodBlock}
        </VStack>
        <Link destination={links.call}>
          <VStack alignment="leading" spacing={6} modifiers={[frame({ maxWidth: 1000, maxHeight: 1000, alignment: 'topLeading' })]}>
            {label(heading.call)}
            <Text modifiers={[font({ size: 17, weight: 'semibold', design: 'serif' }), foregroundStyle(c.action), lineLimit(2)]}>{lines.call}</Text>
            {lines.callNext === null ? null : <Text modifiers={[font({ size: 12 }), foregroundStyle(c.muted), lineLimit(1)]}>{lines.callNext}</Text>}
            <Spacer />
            {weighInsBlock}
          </VStack>
        </Link>
      </HStack>
    );
  }
  // systemSmall: today's training and the food left; the call is the medium's and the lock screen's.
  return (
    <VStack alignment="leading" spacing={6} modifiers={[ground, frame({ maxWidth: 1000, maxHeight: 1000, alignment: 'topLeading' }), widgetURL(links.today)]}>
      {label(heading.train)}
      {train(16, 2)}
      <Spacer />
      {foodBlock ?? <Text modifiers={[font({ size: 13, weight: 'semibold', design: 'serif' }), foregroundStyle(c.action), lineLimit(2)]}>{lines.call}</Text>}
    </VStack>
  );
});
