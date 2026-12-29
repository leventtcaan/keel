import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { ProblemText } from '@/components/ProblemText';
import { TextField } from '@/components/TextField';
import { t } from '@/copy';
import { formatNumber } from '@/copy/format';
import { useAppServices } from '@/services/ServicesProvider';
import { useSavedSignal } from '@/saved/saved';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Schemas = components['schemas'];
type Daily = Schemas['DailyTargets'];
type What = 'calories' | 'protein' | 'steps';

const FIELD: Record<What, Schemas['TargetField']> = { calories: 'CALORIES', protein: 'PROTEIN', steps: 'STEPS' };
const BODY: Record<What, keyof Schemas['OwnTargetsEdit']> = { calories: 'targetKcal', protein: 'proteinG', steps: 'stepsPerDay' };
const WORDS: Record<What, string> = { calories: 'dailyTargets.kcal', protein: 'dailyTargets.grams', steps: 'dailyTargets.stepsValue' };
const ORDER: readonly What[] = ['calories', 'protein', 'steps'];

const said = (what: What, value: number) => t(WORDS[what], { value: formatNumber(value) });

/** A whole number typed, or null: the server checks the bounds (data/parameters/nutrition.yaml), the phone only that it is a number. */
const whole = (text: string): number | null => (/^\d{1,6}$/.test(text.trim()) ? Number(text.trim()) : null);

/**
 * Settings › You › Daily targets (ADR-110 #2-#4, K-1311), also opened from the Targets line on This week: calories, protein and
 * steps, each with the number in force, the engine's suggestion and "Yours" on the user's own. A row opens in place: the number
 * to type, Save, and Back to suggested on an own number. Calories under the engine's resting estimate (the floor its own calls
 * never go under) ask first, with both numbers; the user may keep theirs (ADR-110 #4). Before the first weigh-in (no number to start from) the
 * calories row says when it can be set. Every number is the server's (U1); the phone sends what was typed and shows the answer.
 * `open`: the row opened at once, its number ready to type (K-1412: the calorie target on the Food page and This week opens Calories).
 */
export function DailyTargetsEditor({ open: first }: { open?: What } = {}) {
  const { api } = useAppServices();
  const { color } = useTheme();
  const changed = useSavedSignal();
  const [daily, setDaily] = useState<Daily | null>(null);
  const [unread, setUnread] = useState(false);
  const [open, setOpen] = useState<What | null>(null);
  const [text, setText] = useState('');
  const [asking, setAsking] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void api.GET('/v1/targets/daily').then(({ data, response }) => {
      if (!live) return;
      if (response.status === 200 && data !== undefined) {
        setDaily(data);
        const target = first === undefined ? undefined : data[first];
        if (first !== undefined && target !== undefined) {
          setOpen(first);
          setText(String(target.value));
        }
      } else setUnread(true);
    });
    return () => {
      live = false;
    };
  }, [api, first]);

  const answered = useCallback(
    (data: Daily | undefined, status: number) => {
      if (status === 200 && data !== undefined) {
        setDaily(data);
        setOpen(null);
        setProblem(null);
        changed();
      } else setProblem(t('dailyTargets.failed'));
    },
    [changed],
  );

  // A request that throws (no connection) is said as a failure, and the buttons come back: never a busy page that says nothing.
  const sendSafely = async (request: () => Promise<{ data?: Daily; response: Response }>) => {
    setBusy(true);
    try {
      const { data, response } = await request();
      answered(data, response.status);
    } catch {
      setProblem(t('dailyTargets.failed'));
    } finally {
      setBusy(false);
    }
  };
  const send = (what: What, value: number) => {
    setAsking(null);
    return sendSafely(() => api.PUT('/v1/targets', { body: { [BODY[what]]: value } }));
  };
  const back = (what: What) => sendSafely(() => api.DELETE('/v1/targets/own/{field}', { params: { path: { field: FIELD[what] } } }));
  const save = (what: What) => {
    const value = whole(text);
    if (value === null) return;
    // The number as it was: nothing to save, and the suggestion does not become the person's own by a tap on Save.
    if (value === daily?.[what]?.value) {
      setOpen(null);
      setProblem(null);
      return;
    }
    // Under the resting estimate: the user's to keep, said first (ADR-110 #4).
    if (what === 'calories' && daily?.bmrKcal !== undefined && value < daily.bmrKcal) setAsking(value);
    else void send(what, value);
  };

  if (unread) return <Text style={[styles.note, { color: color.muted }]}>{t('dailyTargets.unread')}</Text>;
  if (daily === null) return null;

  return (
    <View style={styles.stack}>
      <Text style={[styles.note, { color: color.textSecondary }]}>{t('dailyTargets.intro')}</Text>
      {ORDER.map((what, index) => {
        const target = daily[what];
        const label = t(`dailyTargets.${what}`);
        const divider = index > 0 ? { borderTopWidth: tokens.border.hairline, borderColor: color.line } : null;
        if (target === undefined) {
          return (
            <View key={what} style={[styles.row, divider]}>
              <Text style={[styles.label, { color: color.text }]}>{label}</Text>
              <Text style={[styles.small, { color: color.muted }]}>{t('dailyTargets.caloriesLater')}</Text>
            </View>
          );
        }
        const value = said(what, target.value);
        const expanded = open === what;
        return (
          <View key={what} style={divider}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${label}, ${value}${target.own ? `, ${t('dailyTargets.yours')}` : ''}`}
              accessibilityState={{ expanded }}
              onPress={() => {
                setOpen(expanded ? null : what);
                setText(String(target.value));
                setAsking(null);
                setProblem(null);
              }}
              style={({ pressed }) => [styles.row, pressed && styles.dim]}>
              <View style={styles.grow}>
                <Text style={[styles.label, { color: color.text }]}>{label}</Text>
                {target.own && <Text style={[styles.small, { color: color.muted }]}>{t('dailyTargets.suggested', { value: said(what, target.suggested) })}</Text>}
              </View>
              {target.own && (
                <View style={[styles.yours, { backgroundColor: color.accentSoft }]}>
                  <Text style={[styles.tag, { color: color.accent }]}>{t('dailyTargets.yours')}</Text>
                </View>
              )}
              <Text style={[styles.value, { color: color.text }]}>{value}</Text>
              <Icon name={expanded ? 'chevron.up' : 'chevron.down'} size="small" tone="muted" />
            </Pressable>
            {expanded && (
              <RowEditor
                what={what}
                label={label}
                own={target.own}
                text={text}
                onText={setText}
                asking={asking}
                bmrKcal={daily.bmrKcal}
                busy={busy}
                problem={problem}
                onSave={() => save(what)}
                onKeep={(value) => void send(what, value)}
                onBack={() => void back(what)}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}

type EditorProps = {
  what: What;
  label: string;
  own: boolean;
  text: string;
  onText: (text: string) => void;
  asking: number | null;
  bmrKcal: number | undefined;
  busy: boolean;
  problem: string | null;
  onSave: () => void;
  onKeep: (value: number) => void;
  onBack: () => void;
};

/** A row opened: the number to type, Save (or, under the resting estimate, the two numbers to choose from), Back to suggested on an own number. */
function RowEditor({ what, label, own, text, onText, asking, bmrKcal, busy, problem, onSave, onKeep, onBack }: EditorProps) {
  const { color } = useTheme();
  // Built outside the JSX (the raw-text guard reads what is inside it).
  const note = what === 'calories' ? <Text style={[styles.small, { color: color.textSecondary }]}>{t('dailyTargets.caloriesNote')}</Text> : null;
  const choice =
    asking !== null && bmrKcal !== undefined ? (
      <View style={styles.stack}>
        <Text style={[styles.small, { color: color.text }]}>{t('dailyTargets.underRest', { value: formatNumber(asking), rest: formatNumber(bmrKcal) })}</Text>
        <View style={styles.choices}>
          <Button label={t('dailyTargets.keepOwn', { value: formatNumber(asking) })} variant="secondary" disabled={busy} onPress={() => onKeep(asking)} />
          <Button label={t('dailyTargets.useRest', { value: formatNumber(bmrKcal) })} disabled={busy} onPress={() => onKeep(bmrKcal)} />
        </View>
      </View>
    ) : (
      <Button label={t('dailyTargets.save')} disabled={busy || whole(text) === null} onPress={onSave} />
    );
  const back = own ? <Button label={t('dailyTargets.back')} accessibilityLabel={t('dailyTargets.backLabel', { what: label })} variant="text" disabled={busy} onPress={onBack} /> : null;
  return (
    <View style={styles.editor}>
      {note}
      <TextField label={t('dailyTargets.inputLabel', { what: label })} value={text} onChangeText={onText} keyboardType="number-pad" maxLength={6} />
      {choice}
      {back}
      {problem !== null && <ProblemText style={[styles.small, { color: color.text }]}>{problem}</ProblemText>}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: tokens.space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: tokens.size.row + tokens.space.md, paddingVertical: tokens.space.sm },
  grow: { flex: 1 },
  dim: { opacity: tokens.opacity.dim },
  label: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  value: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold, fontVariant: ['tabular-nums'] },
  small: { fontSize: tokens.type.bodySmall },
  note: { fontSize: tokens.type.body },
  tag: { fontSize: tokens.type.label, fontWeight: tokens.weight.semibold },
  yours: { borderRadius: tokens.radius.button, paddingHorizontal: tokens.space.sm, paddingVertical: tokens.space.xs },
  editor: { gap: tokens.space.sm, paddingBottom: tokens.space.md },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
});
