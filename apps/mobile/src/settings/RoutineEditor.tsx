import { DatePicker, Host } from "@expo/ui/swift-ui";
import { router } from "expo-router";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/Button";
import { Chip } from "@/components/Chip";
import { ProblemText } from "@/components/ProblemText";
import { TextField } from "@/components/TextField";
import { t } from "@/copy";
import { formatTime } from "@/copy/format";
import { notificationParams as P } from "@/notifications/params";
import type { Schedule, TrainingTimeSource } from "@/notifications/plan";
import { useAppServices } from "@/services/ServicesProvider";
import { useTheme } from "@/theme/theme";
import { tokens } from "@/theme/tokens";

import { useAction } from "./useAction";

/** The sentences offered to tap (copy `settings.reminders.cue.options.<id>`); the field below holds whichever is chosen or typed. */
const SUGGESTIONS = ["bagReady", "shortCounts", "planReady", "gearOn"] as const;

type Routine = {
  minute: number;
  source: TrainingTimeSource;
  days: Schedule["trainingDays"];
};

/** A minute of the day as a Date today, for the picker and for the phone's own way of writing the time. */
const dateAt = (minute: number) => {
  const today = new Date();
  return new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
    0,
    minute,
  );
};

/**
 * When the training reminder comes (ADR-120 #3-#4): the time and the days, where the time is from (learned, usual, or the user's own),
 * iOS's own time picker to set it, and, once set, the way back to the learned one. Nothing here leaves the phone.
 */
function RoutineTime() {
  const { reminders } = useAppServices();
  const { color } = useTheme();
  const { busy, problem, run } = useAction();
  const [routine, setRoutine] = useState<Routine | null>(null);
  const read = useCallback(
    () => reminders.routine().then(setRoutine, () => undefined),
    [reminders],
  );
  useEffect(() => void read(), [read]);
  if (routine === null) return null;
  const set = (minute: number | null) =>
    void run(
      async () => {
        await reminders.setTrainingTime(minute);
        await read();
      },
      {},
      "settings.reminders.failed",
    );
  const time = formatTime(dateAt(routine.minute));
  const days = routine.days
    .map((day) => t(`programEditor.weekdayShort.${day}`))
    .join(", ");
  const summary =
    days === ""
      ? t("settings.reminders.time.summaryNoDays", { time })
      : t("settings.reminders.time.summary", { time, days });
  const learn =
    routine.source === "yours" ? (
      <Button
        label={t("settings.reminders.time.learn")}
        variant="text"
        size="sm"
        disabled={busy}
        onPress={() => set(null)}
      />
    ) : null;
  return (
    <View style={styles.stack}>
      <Text style={[styles.summary, { color: color.text }]}>{summary}</Text>
      <Text style={[styles.note, { color: color.muted }]}>
        {t(`settings.reminders.time.source.${routine.source}`, {
          minutes: P.trainingLeadMinutes,
        })}
      </Text>
      <Host matchContents>
        <DatePicker
          title={t("settings.reminders.time.label")}
          selection={dateAt(routine.minute)}
          displayedComponents={["hourAndMinute"]}
          onDateChange={(date) => set(date.getHours() * 60 + date.getMinutes())}
        />
      </Host>
      {learn}
      {problem !== null && (
        <ProblemText style={[styles.note, { color: color.text }]}>
          {problem}
        </ProblemText>
      )}
    </View>
  );
}

/**
 * Settings › Your routine (K-410, ADR-036, I1 C3; chips, K-1062): the page behind the reminders row. One line on what the
 * words are for, a few sentences to tap, and the field they fill for anyone who would rather write their own. That sentence
 * is the training reminder's words; above it, when that reminder comes (RoutineTime, ADR-120 #4). Saved, the page closes; the row on Settings shows the sentence.
 */
export function RoutineEditor() {
  const { reminders } = useAppServices();
  const settings = useSyncExternalStore(reminders.subscribe, reminders.current);
  const { color } = useTheme();
  const { busy, problem, run } = useAction();
  const [cue, setCue] = useState(settings.cue);
  const saveCue = () =>
    void run(
      async () => {
        await reminders.setCue(cue);
        router.back();
      },
      {},
      "settings.reminders.failed",
    );
  const suggestions = SUGGESTIONS.map((id) => {
    const words = t(`settings.reminders.cue.options.${id}`);
    return (
      <Chip
        key={id}
        label={words}
        selected={cue.trim() === words}
        touch
        onPress={() => setCue(cue.trim() === words ? "" : words)}
      />
    );
  });
  return (
    <View style={styles.stack}>
      <RoutineTime />
      <Text style={[styles.note, { color: color.muted }]}>
        {t("settings.reminders.cue.hint")}
      </Text>
      <View style={styles.chips}>{suggestions}</View>
      <TextField
        label={t("settings.reminders.cue.label")}
        value={cue}
        onChangeText={setCue}
        maxLength={P.cueMaxChars}
      />
      <Button
        label={t("settings.reminders.cue.save")}
        accessibilityLabel={t("settings.reminders.cue.saveLabel")}
        disabled={busy || cue.trim() === settings.cue}
        onPress={saveCue}
      />
      {problem !== null && (
        <ProblemText style={[styles.note, { color: color.text }]}>
          {problem}
        </ProblemText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: tokens.space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: tokens.space.sm },
  note: { fontSize: tokens.type.bodySmall },
  summary: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
});
