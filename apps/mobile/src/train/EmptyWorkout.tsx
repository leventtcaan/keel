import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { t } from '@/copy';

/**
 * A workout without a program (ADR-286): the first set in the first minute, its moves added as they are done. With a workout under way
 * on this phone it is that one's way back: one workout at a time. `main`: the first button of its card, for
 * someone who said they only want to log.
 */
export function EmptyWorkout({ underWay, main = false }: { underWay: boolean; main?: boolean }) {
  return underWay ? (
    <Button label={t('workout.empty.goOn')} onPress={() => router.push('/workout')} />
  ) : (
    <Button label={t('workout.empty.start')} variant={main ? 'primary' : 'secondary'} onPress={() => router.push({ pathname: '/workout', params: { empty: '1' } })} />
  );
}
