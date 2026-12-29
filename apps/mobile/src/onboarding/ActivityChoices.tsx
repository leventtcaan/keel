import type { SFSymbol } from 'expo-symbols';

import type { components } from '@/api/schema';
import { OptionCard } from '@/components/OptionCard';
import { t } from '@/copy';

type Level = components['schemas']['ActivityLevel'];

// The four NASEM 2023 levels (H6 A3-c), each a day people recognise (ADR-027 #6), in the prototype's few words. It only
// sets the starting calories; the weight trend corrects them (NASEM's own step 2, K-114).
const LEVELS: Level[] = ['INACTIVE', 'LOW_ACTIVE', 'ACTIVE', 'VERY_ACTIVE'];
// The prototype's icon for each: a chair, a walker, someone standing, a hammer (ADR-070 Ek 2 #3).
const ICONS: Record<Level, SFSymbol> = {
  INACTIVE: 'chair',
  LOW_ACTIVE: 'figure.walk',
  ACTIVE: 'figure.stand',
  VERY_ACTIVE: 'hammer',
};

/** The day's activity as four answers: onboarding's, and app/finish-profile.tsx's. */
export function ActivityChoices({ selected, onChoose }: { selected: Level | null; onChoose: (level: Level) => void }) {
  return LEVELS.map((level) => (
    <OptionCard key={level} title={t(`onboarding.activity.${level}`)} icon={ICONS[level]} selected={selected === level} onPress={() => onChoose(level)} />
  ));
}
