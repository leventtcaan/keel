import { router } from 'expo-router';

import { ListGroup, ListRow } from '@/components/ListGroup';
import { t } from '@/copy';

import { useGuide } from './GuideProvider';

/**
 * Settings › How it works (K-1065): one row that shows the first-use guide again. Settings is a screen over the tabs, so the way
 * to the guide is back to This week, which opens it as it comes into view.
 */
export function GuideRow() {
  const guide = useGuide();
  const show = () => {
    guide.request();
    router.dismissTo('/');
  };
  return <ListRow icon="questionmark.circle" label={t('settings.guide.row')} navigates onPress={show} />;
}

/** The row in a group of its own. Settings › About draws it in one group with Rate the app (K-1363). */
export function GuideGroup() {
  return (
    <ListGroup testID="group-guide">
      <GuideRow />
    </ListGroup>
  );
}
