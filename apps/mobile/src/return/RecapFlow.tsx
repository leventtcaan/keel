import { type ReactNode, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { ProblemText } from '@/components/ProblemText';
import { ScreenTitle } from '@/components/ScreenTitle';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { amountLine } from '@/food/amountText';
import { useAppServices } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { weekdayDate } from '@/today/today';

import {
  FOOD_CHOICES,
  type Picks,
  type RecapBlock,
  type RecapPage,
  type RecapPlan,
  STEP_CHOICES,
  USUAL_CHOICES,
  answerOf,
  answerRecap,
  blockKey,
  blockLabel,
  pagesOf,
  sessionCounts,
  toggled,
} from './recap';

type Props = {
  plan: RecapPlan;
  /** The recap is over: kept (or nothing said), and whether the person wants to weigh in next. */
  onDone: (weighIn: boolean) => void;
  /** "Start from today": out, nothing sent. */
  onLeave: () => void;
};

const nameOf = (error: unknown) => (error instanceof Error ? error.name : 'Unknown');

/**
 * "How did the days go?" (K-1502, ADR-278 #1, #3, #5): an opening that can be left at once, then one page per question the server
 * asks, each block of the gap a row of chips. Nothing is chosen to begin with (U9); a chip tapped again is taken back; every page
 * goes on with nothing chosen; the reason is under each question. "Start from today" is on every page and sends nothing. The food
 * page shows a day the person logged, by its meals, never a number (ADR-250); no food is called good or bad.
 */
export function RecapFlow({ plan, onDone, onLeave }: Props) {
  const { api, report } = useAppServices();
  const { color } = useTheme();
  const pages = pagesOf(plan);
  const [page, setPage] = useState(-1);
  const [picks, setPicks] = useState<Picks>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const sending = useRef(false);

  async function finish(weighIn: boolean) {
    if (sending.current) return;
    const answer = answerOf(plan, picks);
    if (answer === null) return onDone(weighIn);
    sending.current = true;
    setBusy(true);
    setProblem(null);
    try {
      await answerRecap(api, answer);
      onDone(weighIn);
    } catch (error) {
      report({ name: nameOf(error) });
      setProblem(nameOf(error) === 'NoConnection' ? 'return.noConnection' : 'return.refused');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const leave = <Button label={t('return.recap.today')} variant="secondary" onPress={onLeave} disabled={busy} />;
  const muted = [styles.text, { color: color.textSecondary }];

  if (page === -1) {
    const days = plan.unloggedDays;
    return (
      <Frame footer={<><Button label={t('return.recap.add')} onPress={() => setPage(0)} />{leave}</>}>
        <ScreenTitle>{t('return.recap.title')}</ScreenTitle>
        <Text style={[styles.text, { color: color.text }]}>{t(days === 1 ? 'return.recap.away.one' : 'return.recap.away.other', { days })}</Text>
        <Text style={muted}>{t('return.recap.why')}</Text>
      </Frame>
    );
  }

  const current: RecapPage = pages[page];
  const last = page === pages.length - 1;
  const onward = last ? () => void finish(false) : () => setPage(page + 1);
  const said = (block: RecapBlock) => picks[blockKey(block)] ?? {};
  const problemLine = problem === null ? null : <ProblemText style={[styles.text, { color: color.text }]}>{t(problem)}</ProblemText>;

  if (current === 'weighIn') {
    return (
      <Frame
        footer={
          <>
            <Button label={t('return.recap.weighIn.yes')} onPress={() => void finish(true)} disabled={busy} />
            <Button label={t('return.recap.weighIn.no')} variant="secondary" onPress={() => void finish(false)} disabled={busy} />
          </>
        }>
        <ScreenTitle>{t('return.recap.weighIn.title')}</ScreenTitle>
        <Text style={muted}>{t('return.recap.weighIn.why')}</Text>
        {problemLine}
      </Frame>
    );
  }

  const rows = (blocks: RecapBlock[], chips: (block: RecapBlock) => { label: string; selected: boolean; onPress: () => void }[]) =>
    blocks.map((block) => (
      <View key={blockKey(block)} style={styles.block}>
        <Text style={[styles.label, { color: color.text }]}>{blockLabel(block)}</Text>
        <View style={styles.chips}>
          {chips(block).map((chip) => (
            <Chip key={chip.label} label={chip.label} selected={chip.selected} onPress={chip.onPress} disabled={busy} />
          ))}
        </View>
      </View>
    ));

  let title = '';
  let lead: string | null = null;
  let body = null;
  let why = '';
  if (current === 'food') {
    title = t('return.recap.food.title');
    lead = plan.anchor === undefined ? t('return.recap.food.plain') : t('return.recap.food.anchor', { date: weekdayDate(plan.anchor.day) });
    why = t('return.recap.food.why');
    const meals = (plan.anchor?.meals ?? []).map((meal) => (
      <Text key={meal.slot + meal.items.map((item) => item.name).join()} style={muted}>
        {t('return.recap.food.meal', {
          slot: t(`food.slot.${meal.slot}`),
          items: meal.items.map((item) => amountLine(item.name, item.amount)).join(t('return.recap.food.join')),
        })}
      </Text>
    ));
    body = (
      <>
        {meals}
        {rows(plan.blocks, (block) =>
          FOOD_CHOICES.map((choice) => ({
            label: t(`return.recap.food.choice.${choice}`),
            selected: said(block).food === choice,
            onPress: () => setPicks((now) => toggled(now, block, 'food', choice)),
          })),
        )}
      </>
    );
  } else if (current === 'steps') {
    title = t('return.recap.steps.title');
    why = t('return.recap.steps.why');
    body = rows(plan.blocks.filter((block) => block.asksSteps), (block) =>
      STEP_CHOICES.map((choice) => ({
        label: t(`return.recap.steps.choice.${choice}`),
        selected: said(block).steps === choice,
        onPress: () => setPicks((now) => toggled(now, block, 'steps', choice)),
      })),
    );
  } else if (current === 'training') {
    const count = plan.sessionsPerWeek ?? 0;
    title = t('return.recap.training.title');
    lead = t(count === 1 ? 'return.recap.training.plan.one' : 'return.recap.training.plan.other', { count });
    why = t('return.recap.training.why');
    body = rows(plan.blocks, (block) => [
      ...sessionCounts(block).map((sessions) => ({
        label: String(sessions),
        selected: said(block).sessions === sessions,
        onPress: () => setPicks((now) => toggled(now, block, 'sessions', sessions)),
      })),
      {
        label: t('return.recap.notSure'),
        selected: said(block).sessions === 'NOT_SURE',
        onPress: () => setPicks((now) => toggled(now, block, 'sessions', 'NOT_SURE')),
      },
    ]);
  } else {
    title = t('return.recap.usual.title');
    lead = t('return.recap.usual.hint');
    why = t('return.recap.usual.why');
    body = rows(plan.blocks, (block) =>
      USUAL_CHOICES.map((choice) => ({
        label: t(`return.recap.usual.choice.${choice}`),
        selected: said(block).usualPlan === choice,
        onPress: () => setPicks((now) => toggled(now, block, 'usualPlan', choice)),
      })),
    );
  }

  return (
    <Frame footer={<><Button label={t(last ? 'return.recap.done' : 'return.recap.next')} onPress={onward} disabled={busy} />{leave}</>}>
      <ScreenTitle>{title}</ScreenTitle>
      {lead === null ? null : <Text style={[styles.text, { color: color.text }]}>{lead}</Text>}
      {body}
      <Text style={muted}>{why}</Text>
      {problemLine}
    </Frame>
  );
}

function Frame({ children, footer }: { children: ReactNode; footer: ReactNode }) {
  return (
    <>
      <ScrollView testID="recap" contentContainerStyle={styles.body}>
        {children}
      </ScrollView>
      <View style={styles.footer}>{footer}</View>
    </>
  );
}

const styles = StyleSheet.create({
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  text: { fontSize: tokens.type.body },
  label: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.semibold },
  block: { gap: tokens.space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  footer: { paddingHorizontal: tokens.space.lg, paddingBottom: tokens.space.lg, gap: tokens.space.sm },
});
