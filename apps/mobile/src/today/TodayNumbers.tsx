import { Text } from "@/components/Text";
import { formatNumber } from "@/copy/format";
import { router } from "expo-router";
import type { SFSymbol } from "expo-symbols";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Icon } from "@/components/Icon";
import { ProgressBar } from "@/components/ProgressBar";
import { TrendLine } from "@/components/TrendLine";
import { t } from "@/copy";
import { useTheme } from "@/theme/theme";
import { tokens } from "@/theme/tokens";
import { type UnitSystem, formatWeight } from "@/units/units";
import type { WalkRead } from "@/walks/read";
import { walkLabel, walkLine } from "@/walks/words";

import type { WeightNumber } from "./numbers";

const num = (n: number) => formatNumber(n);

type TileProps = {
  id: string;
  icon: SFSymbol;
  /** What the number is, beside its glyph ("Protein", "Steps"): a glyph alone does not say it (ADR-111 Ek 1 #3). */
  name?: string;
  value: string;
  note?: string | null;
  badge?: SFSymbol;
  /** How far the day came against its target, 0…1, as a thin coral bar (ADR-094 §3); none for the weight. */
  share?: { value: number; label: string } | null;
  label: string;
  hint: string;
  onPress: () => void;
};

/**
 * One number of today: its glyph, the number, its bar or (the weight only) the change under it. It sits on the strip's
 * sand ground with no tile of its own (ADR-094 §3: no white box in a group). The whole number is the way to its place.
 */
function Tile({
  id,
  icon,
  name,
  value,
  note = null,
  badge,
  share = null,
  label,
  hint,
  onPress,
}: TileProps) {
  const { color } = useTheme();
  const noteText =
    note === null ? null : (
      <Text style={[styles.note, { color: color.textSecondary }]}>{note}</Text>
    );
  // Built outside the JSX children (the raw-text guard reads them).
  const mark =
    badge === undefined ? null : (
      <Icon
        name={badge}
        size="small"
        tone="muted"
        testID={`number-${id}-badge`}
      />
    );
  const nameText =
    name === undefined ? null : (
      <Text style={[styles.name, { color: color.textSecondary }]}>{name}</Text>
    );
  const bar =
    share === null ? null : (
      <ProgressBar value={share.value} label={share.label} />
    );
  const head = (
    <View style={styles.head}>
      <View style={styles.named}>
        <Icon name={icon} size="small" tone="muted" />
        {nameText}
      </View>
      {mark}
    </View>
  );
  return (
    <Pressable
      testID={`number-${id}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && styles.dim]}
    >
      {head}
      <Text style={[styles.value, { color: color.text }]}>{value}</Text>
      {bar}
      {noteText}
    </Pressable>
  );
}

type Props = {
  protein: { eaten: number; target: number } | null;
  steps: { steps: number | null; target: number } | null;
  weight: WeightNumber | null;
  /** The steps left as a walk the user knows (K-1216): one line under the numbers. */
  walk?: WalkRead | null;
  units: UnitSystem;
  /** Right under the tiles while the steps say "Not counted": the way to count them (ADR-271). */
  stepsCall?: ReactNode;
};

/**
 * The numbers under the food row (K-1206): protein against its target, today's steps against theirs, the weight's trend. Each is
 * drawn only when its part was read; a number that is not there is said as such (steps nowhere measured: the goal alone, marked with the
 * target glyph and spoken as a goal, never drawn as a count; the walk page on a tap), never a zero. Nothing is worked out here (U1): the figures are `numbers.ts`'s.
 */
export function TodayNumbers({
  protein,
  steps,
  weight,
  walk = null,
  units,
  stepsCall = null,
}: Props) {
  const { color } = useTheme();
  const tiles = [];
  if (protein !== null) {
    const [eaten, target] = [num(protein.eaten), num(protein.target)];
    tiles.push(
      <Tile
        key="protein"
        id="protein"
        icon="p.circle"
        name={t("thisWeek.numbers.proteinName")}
        value={t("thisWeek.numbers.protein", { eaten, target })}
        label={t("progress.targets.label.protein", { eaten, target })}
        share={
          protein.target > 0
            ? {
                value: protein.eaten / protein.target,
                label: t("progress.targets.label.protein", { eaten, target }),
              }
            : null
        }
        hint={t("progress.targets.hint.meal")}
        onPress={() => router.navigate("/food")}
      />,
    );
  }
  if (steps !== null) {
    const target = num(steps.target);
    if (steps.steps === null) {
      tiles.push(
        <Tile
          key="steps"
          id="steps"
          icon="figure.walk"
          name={t("thisWeek.numbers.stepsName")}
          value={t("thisWeek.numbers.stepsNone", { target })}
          note={t("thisWeek.numbers.stepsNoneNote")}
          label={t("progress.targets.label.stepsOff", { target })}
          hint={t("thisWeek.numbers.stepsHint")}
          onPress={() => router.push("/walk")}
        />,
      );
    } else {
      const count = num(steps.steps);
      tiles.push(
        <Tile
          key="steps"
          id="steps"
          icon="figure.walk"
          name={t("thisWeek.numbers.stepsName")}
          value={t("thisWeek.numbers.steps", { steps: count, target })}
          label={t("progress.targets.label.steps", { steps: count, target })}
          share={
            steps.target > 0
              ? {
                  value: steps.steps / steps.target,
                  label: t("progress.targets.label.steps", {
                    steps: count,
                    target,
                  }),
                }
              : null
          }
          hint={t("thisWeek.numbers.stepsHint")}
          onPress={() => router.push("/walk")}
        />,
      );
    }
  }
  if (weight?.kind === "waiting") {
    tiles.push(
      <Tile
        key="weight"
        id="weight"
        icon="scalemass"
        name={t("thisWeek.numbers.weighInsName")}
        value={t("thisWeek.numbers.weighIns", {
          count: weight.count,
          min: weight.min,
        })}
        label={t("progress.weight.spoken", {
          count: weight.count,
          min: weight.min,
        })}
        hint={t("thisWeek.numbers.weightWaitingHint")}
        onPress={() => router.push("/weigh-in")}
      />,
    );
  }
  // The weight's trend has a line of its own under the day's numbers (9c-3, prototype gorsel-yon/y5-e1): the kilos in the
  // serif voice, the change under them, the shape of the trend beside them. The whole line opens Progress.
  let weightLine = null;
  if (weight?.kind === "trend") {
    const shown = formatWeight(weight.kg, units);
    const { change } = weight;
    const label =
      change === null
        ? t("thisWeek.numbers.weightLabel", { weight: shown })
        : t("thisWeek.numbers.weightLabelChange", {
            weight: shown,
            change: t(
              `thisWeek.numbers.spoken${change.direction === "down" ? "Down" : change.direction === "up" ? "Up" : "Steady"}`,
              { size: change.size, span: change.span },
            ),
          });
    const noteText =
      change === null ? null : (
        <Text style={[styles.note, { color: color.textSecondary }]}>
          {t(
            `thisWeek.numbers.change${change.direction === "down" ? "Down" : change.direction === "up" ? "Up" : "Steady"}`,
            { size: change.size, span: change.span },
          )}
        </Text>
      );
    weightLine = (
      <Pressable
        testID="number-weight"
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={t("thisWeek.numbers.weightHint")}
        onPress={() => router.navigate("/progress")}
        // Set apart from the numbers above it by a hairline; first in its card (no numbers above), no line.
        style={({ pressed }) => [
          styles.weight,
          tiles.length > 0 || (walk !== null && steps?.steps != null)
            ? {
                borderTopWidth: tokens.border.hairline,
                borderTopColor: color.line,
              }
            : null,
          pressed && styles.dim,
        ]}
      >
        <View style={styles.weightWords}>
          <Text style={[styles.kilos, { color: color.text }]}>{shown}</Text>
          {noteText}
        </View>
        <TrendLine points={weight.points} />
      </Pressable>
    );
  }
  if (tiles.length === 0 && weightLine === null) return null;
  const row =
    tiles.length === 0 ? null : <View style={styles.row}>{tiles}</View>;
  // The steps left as a walk (K-1216), under the numbers (first screen, budget 74, K-1216): an offer in one line, never a debt (U7). A text
  // button in the accent (ADR-094 §3) that opens Today's walk (K-1251, Ek 6), where the map and which walk covers it are.
  const walkText =
    walk === null || steps?.steps == null ? null : (
      <Pressable
        testID="walk-line"
        accessibilityRole="button"
        accessibilityLabel={walkLabel(walk.remaining, walk.suggestion)}
        accessibilityHint={t("walks.today.hint")}
        onPress={() => router.push("/walk")}
      >
        <Text style={[styles.walk, { color: color.accent }]}>
          {walkLine(walk.remaining, walk.suggestion)}
        </Text>
      </Pressable>
    );
  return (
    <View style={styles.stack}>
      {row}
      {steps !== null && steps.steps === null ? stepsCall : null}
      {walkText}
      {weightLine}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: tokens.space.sm },
  row: { flexDirection: "row", gap: tokens.space.sm },
  walk: {
    fontSize: tokens.type.label,
    fontWeight: tokens.weight.semibold,
    fontVariant: ["tabular-nums"],
  },
  tile: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
    minHeight: tokens.size.touch,
    paddingVertical: tokens.space.xs,
    gap: tokens.space.xs,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  named: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.space.xs,
    flexShrink: 1,
  },
  name: {
    fontSize: tokens.type.label,
    fontWeight: tokens.weight.semibold,
    flexShrink: 1,
  },
  value: {
    ...tokens.face.displayBold,
    fontSize: tokens.type.body,
    fontVariant: ["tabular-nums"],
  },
  note: {
    fontSize: tokens.type.label,
    fontWeight: tokens.weight.semibold,
    fontVariant: ["tabular-nums"],
  },
  weight: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: tokens.space.md,
    minHeight: tokens.size.touch,
    paddingTop: tokens.space.sm,
  },
  weightWords: { flexShrink: 1, gap: tokens.space.xs },
  kilos: {
    ...tokens.face.display,
    fontSize: tokens.type.heading,
    fontVariant: ["tabular-nums"],
  },
  dim: { opacity: tokens.opacity.dim },
});
