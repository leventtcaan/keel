import { useState } from 'react';
import { type AccessibilityActionEvent, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Text, TextInput, textScaleCap } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { useDoneBar } from '@/components/KeyboardDone';
import { t } from '@/copy';
import { formatDecimal } from '@/copy/format';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Props = {
  /** Already translated; what a screen reader calls the control ("Weight"). */
  label: string;
  /** Null: nothing is there yet (a first weigh-in has no last one to start from); the field is empty and the buttons wait for a number. */
  value: number | null;
  onChange: (value: number) => void;
  /** The field was cleared, or holds no number; only for a value that can be empty. */
  onEmpty?: () => void;
  /** One tap of - or +, and one swipe for VoiceOver. From a parameter at the call site, never typed in the screen. */
  step: number;
  min?: number;
  max?: number;
  /** After the number ("kg"), already translated. */
  unit?: string;
  /** How many decimals a value keeps; the step's own by default (2.5 → 1). A number typed past it is rounded to it. */
  decimals?: number;
  /** What the empty field says, already translated ("Pick"); "-" by default. */
  placeholder?: string;
  /**
   * For a screen that moves the number itself (a gym's loads are no fixed step apart, a first tap starts from a bar): given
   * the direction, what one tap does, or null where it would not move (the button is off). Replaces the plain step, the
   * buttons and VoiceOver's swipe alike; with it an empty value can be stepped from. `step` still sets the decimals and the keyboard.
   */
  steps?: (direction: 1 | -1) => (() => void) | null;
  /**
   * The tight box (prototype `.stp.c`, K-1048): the field's name sits inside it, over the number, and not on a line of its own
   * above, and the padding is the small one. Buttons keep their full size. For a screen with little height to spare (the
   * set card, with two steppers and the reps-left row above the dock of an iPhone SE).
   */
  compact?: boolean;
  /** Every shown value keeps all its decimals ("191.0", as the weigh-in's "Last" writes it) instead of dropping a trailing zero. */
  fixed?: boolean;
  /**
   * The tall box (ADR-094 Ek 2, the set screen's A · Focus): the number alone in the middle, big, and the minus and the plus
   * side by side under it, so two boxes fit side by side and no name sits on the number. The name is the screen reader's.
   */
  tall?: boolean;
};

const ACTIONS = [{ name: 'increment' }, { name: 'decrement' }];

function decimalsOf(step: number): number {
  const [, fraction = ''] = String(step).split('.');
  return fraction.length;
}

/** One number with a floating point error removed ("0.30000000000000004" → 0.3). */
function round(value: number, decimals: number): number {
  const scale = 10 ** decimals;
  return Math.round(value * scale) / scale;
}

/** "72.5" ("72,5" in Turkish), and "72" for a whole number: no trailing zero; with `fixed`, "72.0". parse() reads either mark back. */
function show(value: number, decimals: number, fixed = false): string {
  return formatDecimal(round(value, decimals), decimals, { fixed });
}

/**
 * The number's size and box for the text it holds: full size up to the usual length, then smaller in proportion (never below
 * the smallest), in a box as wide as all of it, so a long number ("191.46") is whole and never cut at the field's edge.
 */
export function fitValue(text: string, full: number = tokens.type.stepperValue): { fontSize: number; width: number } {
  const chars = Math.max(text.length, 1);
  const fontSize = Math.max(tokens.type.stepperValueMin, Math.floor((full * tokens.size.stepperFitChars) / Math.max(chars, tokens.size.stepperFitChars)));
  return { fontSize, width: Math.max(tokens.size.touch, Math.ceil(chars * fontSize * tokens.size.stepperCharEm)) };
}

/**
 * The tall box's number (ADR-094 Ek 2): it shares its line with the unit ("102.5 kg" in half a 375 pt phone), so its size is set as if the
 * unit's characters were the number's too, and its box is as wide as the number alone.
 */
function fitTall(text: string, unit: string | undefined): { fontSize: number; width: number } {
  const { fontSize } = fitValue(unit === undefined ? text : `${text} ${unit}`, tokens.type.setBoxValue);
  return { fontSize, width: Math.max(tokens.size.touch, Math.ceil(Math.max(text.length, 1) * fontSize * tokens.size.stepperCharEm)) };
}

/**
 * The fitted box, at least as wide as the number grown by iOS's text size, up to the ceiling the number's own size has (components/Text):
 * the fit is worked out in points at the number's size, and a larger text in that box showed "160" as "1" (K-1341).
 */
function grown(fit: { fontSize: number; width: number }, fontScale: number): { fontSize: number; width: number; minWidth: number } {
  return { ...fit, minWidth: Math.ceil(fit.width * Math.max(1, Math.min(fontScale, textScaleCap(fit.fontSize)))) };
}

/** What was typed as a number, a comma or a dot for the decimal; null when it is no number yet ("", "-", "1,2,3"). */
function parse(text: string): number | null {
  const typed = text.trim().replace(',', '.');
  if (!/^\d*\.?\d*$/.test(typed) || !/\d/.test(typed)) return null;
  return Number(typed);
}

/**
 * − value + as one component (ADR-070 Ek 2 #5): the value is a field one taps and types into (decimal keyboard, a comma or
 * a dot), the buttons step it. One adjustable control for VoiceOver: swipe up or down to step.
 */
export function Stepper({ label, value, onChange, onEmpty, step, min = Number.NEGATIVE_INFINITY, max = Number.POSITIVE_INFINITY, unit, decimals, placeholder = '-', steps, compact = false, fixed = false, tall = false }: Props) {
  const { color } = useTheme();
  const { fontScale } = useWindowDimensions();
  // Its pad has no Return key: the Done bar over the keyboard closes it (K-1065).
  const { id: doneId, bar } = useDoneBar(true);
  const places = decimals ?? decimalsOf(step);
  // What is on the screen while the field is being typed in: "5" on its way to "55" is not yet below the minimum. It holds
  // the value the typing gave the screen: when the value is another one by now (a step, a suggestion taken, the screen
  // set it), the draft is old and the value is shown, so a tap on + with the keyboard up is seen.
  const [draft, setDraft] = useState<{ text: string; value: number | null } | null>(null);
  const clamp = (n: number) => Math.min(max, Math.max(min, round(n, places)));
  const stepTo = (direction: 1 | -1): (() => void) | null => {
    if (steps !== undefined) return steps(direction);
    if (value === null) return null;
    const next = clamp(value + direction * step);
    return next === value ? null : () => onChange(next);
  };
  // A step while the field is being typed in: the number stepped to is shown, not what was typed (the keyboard stays up over a press).
  const stepBy = (direction: 1 | -1) => {
    setDraft(null);
    stepTo(direction)?.();
  };
  const typed = (text: string) => {
    const number = parse(text);
    if (number !== null) {
      const heard = clamp(number);
      setDraft({ text, value: heard });
      onChange(heard);
    } else {
      // Nothing to hear yet; a screen told of empty fields takes the number away, else the old value stays.
      setDraft({ text, value: onEmpty === undefined ? value : null });
      onEmpty?.();
    }
  };
  const adjusted = ({ nativeEvent: { actionName } }: AccessibilityActionEvent) => {
    if (actionName === 'increment') stepBy(1);
    else if (actionName === 'decrement') stepBy(-1);
  };
  const shown = value === null ? '' : show(value, places, fixed);
  const typing = draft !== null && draft.value === value;
  // The width is fitted to what the field shows: with no number that is the placeholder ("Pick"), or it is cut ("Picl").
  const sized = (typing ? draft.text : shown) || placeholder;
  const field = (
    <View style={styles.value}>
      <TextInput
        accessibilityLabel={label}
        // One adjustable control: a swipe up or down steps it, a double tap types (VoiceOver).
        accessibilityRole="adjustable"
        accessibilityValue={{ text: unit === undefined ? shown : `${shown} ${unit}` }}
        accessibilityActions={ACTIONS}
        onAccessibilityAction={adjusted}
        value={typing ? draft.text : shown}
        onChangeText={typed}
        onFocus={() => setDraft({ text: shown, value })}
        onBlur={() => setDraft(null)}
        onSubmitEditing={() => setDraft(null)}
        placeholder={placeholder}
        placeholderTextColor={color.muted}
        keyboardType={places > 0 ? 'decimal-pad' : 'number-pad'}
        inputAccessoryViewID={doneId}
        selectTextOnFocus
        style={[
          styles.input,
          compact && styles.inputCompact,
          tall && styles.inputTall,
          grown(tall ? fitTall(sized, unit) : fitValue(sized), fontScale),
          { color: color.text, borderBottomColor: color.edge },
        ]}
      />
      {unit !== undefined && <Text style={[styles.unit, { color: color.muted }]}>{unit}</Text>}
      {bar}
    </View>
  );
  // Compact: its name over the number, inside the box. The input says its name to a screen reader, so the caption is not read again.
  const middle = compact ? (
    <View style={styles.middle}>
      <Text accessibilityElementsHidden importantForAccessibility="no" style={[styles.caption, { color: color.muted }]}>
        {label}
      </Text>
      {field}
    </View>
  ) : (
    field
  );
  if (tall)
    return (
      <View testID="stepper-box" style={[styles.tall, { backgroundColor: color.surface }]}>
        <View style={styles.tallValue}>{field}</View>
        <View style={[styles.tallButtons, { borderTopColor: color.line }]}>
          <StepButton direction={-1} label={t('stepper.decrease', { label })} disabled={stepTo(-1) === null} onPress={() => stepBy(-1)} wide />
          <View style={[styles.divider, { backgroundColor: color.line }]} />
          <StepButton direction={1} label={t('stepper.increase', { label })} disabled={stepTo(1) === null} onPress={() => stepBy(1)} wide />
        </View>
      </View>
    );
  return (
    <View testID="stepper-box" style={[styles.box, compact && styles.boxCompact, { backgroundColor: color.surface }]}>
      <StepButton direction={-1} label={t('stepper.decrease', { label })} disabled={stepTo(-1) === null} onPress={() => stepBy(-1)} />
      {middle}
      <StepButton direction={1} label={t('stepper.increase', { label })} disabled={stepTo(1) === null} onPress={() => stepBy(1)} />
    </View>
  );
}

/** `wide`: a half of the tall box's foot, flat on the box (no raised square), as tall as a touch target. */
function StepButton({ direction, label, disabled, onPress, wide = false }: { direction: 1 | -1; label: string; disabled: boolean; onPress: () => void; wide?: boolean }) {
  const { color } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [wide ? styles.wideButton : [styles.button, { backgroundColor: color.raise }], (pressed || disabled) && styles.dim]}>
      <Icon name={direction === 1 ? 'plus' : 'minus'} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm,
    padding: tokens.space.sm,
    borderRadius: tokens.radius.card,
  },
  // The tight box: the small padding and gap; the buttons are the same, so a thumb finds them where it did.
  boxCompact: { padding: tokens.space.xs, gap: tokens.space.xs },
  middle: { flex: 1, minWidth: 0, alignItems: 'center' },
  caption: { fontSize: tokens.type.label, fontWeight: tokens.weight.semibold },
  button: {
    width: tokens.size.stepperButton,
    height: tokens.size.stepperButton,
    borderRadius: tokens.radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tall: { flex: 1, borderRadius: tokens.radius.card, overflow: 'hidden' },
  // The value takes the height the row gives (two boxes side by side are one height), so both boxes' buttons are on one line.
  tallValue: { flex: 1, paddingHorizontal: tokens.space.sm, paddingVertical: tokens.space.lg, alignItems: 'center', justifyContent: 'center' },
  tallButtons: { flexDirection: 'row', borderTopWidth: tokens.border.hairline },
  wideButton: { flex: 1, minHeight: tokens.size.stepperButton, alignItems: 'center', justifyContent: 'center' },
  divider: { width: tokens.border.hairline },
  dim: { opacity: tokens.opacity.dim },
  value: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: tokens.space.sm },
  // The dotted line under the number says "type here" (prototype `.stp .sv b`).
  input: {
    ...tokens.face.display,
    fontSize: tokens.type.stepperValue,
    // Figures of one width (ADR-094 §2): the box sized for the number fits every digit, a 5 as well as a 1 (K-1281).
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    minWidth: tokens.size.touch,
    paddingVertical: tokens.space.xs,
    borderBottomWidth: tokens.border.outline,
    borderStyle: 'dotted',
  },
  // The number's line is its size and its air above and below goes, so the caption and the number are as tall as a button.
  inputCompact: { lineHeight: tokens.type.stepperValue, paddingVertical: 0 },
  // The set box's number is a number (ADR-094 §2: rounded), not the serif.
  inputTall: { ...tokens.face.displayBold },
  unit: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.semibold },
});
