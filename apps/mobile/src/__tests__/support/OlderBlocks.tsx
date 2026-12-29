import { router } from 'expo-router';
import { View } from 'react-native';

import { CoachRow } from '@/today/CoachRow';
import { useCoachOffered } from '@/coach/useCoachOffered';
import { t } from '@/copy';
import { useUnits } from '@/services/ServicesProvider';
import { ActionTile } from '@/today/ActionTile';
import { Hero } from '@/today/Hero';
import { weightNumber } from '@/today/numbers';
import { PromptCard } from '@/today/PromptCard';
import { StateCard } from '@/today/StateCard';
import { StepsCall } from '@/today/StepsCall';
import { TodayBlock } from '@/today/TodayBlock';
import { useToday } from '@/today/useToday';
import { heroOf, loggedDays, stripDays, trainedDays, weekHead, weekMonday } from '@/today/week';
import { WeekStrip } from '@/today/WeekStrip';
import { heroHasWeighIn } from '@/today/weighInWeek';
import { todayFor } from '@/train/week';

/**
 * The blocks that left Today with K-1586, each given what the server sent, as the page gave it to them. For their own tests
 * (today-older-blocks.test.tsx), which hold until K-1591 takes the blocks out of the code. No order or place is claimed here.
 */
export function OlderBlocks() {
  const { day, data, reload } = useToday();
  const coachOffered = useCoachOffered(data !== null);
  const units = useUnits();
  if (data === null) return null;
  const program = data.cardProgram?.program ?? null;
  const today = todayFor(program, data.cardProgram?.kept === true, data.readAt ?? new Date());
  const monday = data.monday ?? weekMonday(data.consistency, data.program, day);
  const sessions = data.program.state === 'ready' ? (data.program.value.week ?? []) : [];
  const hero = heroOf(data);
  const waiting = weightNumber(data.weight, units);
  const weighedToday = loggedDays(data.week?.weighIns).includes(today);
  const inHero = hero.kind === 'firstWeek' || (hero.kind === 'call' && hero.weighInWeek !== undefined);
  const call =
    hero.kind === 'paused' || hero.kind === 'none' ? null : (
      <Hero hero={hero} today={today} weighIns={waiting?.kind === 'waiting' ? waiting : null} weighedToday={weighedToday} onChanged={reload} />
    );
  const coach = !coachOffered ? null : hero.kind === 'call' ? <CoachRow decisionId={hero.decision.id} /> : hero.kind === 'locked' ? <CoachRow /> : null;
  const question = data.prompts?.state === 'ready' ? <PromptCard read={data.prompts} /> : null;
  const weighIn = heroHasWeighIn(hero, today, weighedToday) ? null : (
    <ActionTile testID="week-action-weigh-in" icon="scalemass" label={t('thisWeek.foot.weighIn')} onPress={() => router.push('/weigh-in')} />
  );
  const state = hero.kind === 'monday' ? null : <StateCard state={data.state} onChanged={reload} />;
  const stateInForce = data.state?.state === 'ready';
  return (
    <>
      <WeekStrip
        head={weekHead(data.consistency, data.firstWeeks)}
        days={stripDays(monday, today, sessions, trainedDays(data.week?.workouts), loggedDays(data.week?.weighIns))}
        onDay={() => undefined}
      />
      {stateInForce ? state : null}
      {call}
      {coach}
      <TodayBlock
        budget={data.budget}
        targets={data.targets}
        starting={data.starting}
        stepsToday={data.stepsToday}
        weight={data.weight}
        walk={data.walk}
        units={units}
        weighInsInHero={inHero}
        stepsCall={<StepsCall key={data.readAt?.getTime() ?? 0} onCounted={reload} />}
      />
      {question}
      <View testID="week-foot">
        {weighIn}
        {stateInForce ? null : state}
      </View>
    </>
  );
}
