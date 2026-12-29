import { router } from 'expo-router';

import { ListGroup, ListRow } from '@/components/ListGroup';
import { t } from '@/copy';

/** Opens the questions an account without its health answers was never asked (app/finish-profile.tsx): on Today and in Settings › You. */
export function FinishProfileRow() {
  return (
    <ListGroup testID="finish-profile">
      <ListRow label={t('finishProfile.row')} navigates onPress={() => router.push('/finish-profile')} />
    </ListGroup>
  );
}
