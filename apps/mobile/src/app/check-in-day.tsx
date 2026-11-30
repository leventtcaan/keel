import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';

import { t } from '@/copy';
import { CheckInEditor } from '@/settings/ProfileEditors';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/**
 * Settings › Your week › Check-in day as a short sheet (ADR-111 Ek 1 #4): a page with only the days and Save left most of the screen
 * empty. The title, the week's seven days in one row, what the chosen day means, and Save (on once the day is another one).
 */
export default function CheckInDaySheet() {
  const { color } = useTheme();
  return (
    <View testID="check-in-day-sheet" style={[styles.sheet, { backgroundColor: color.background }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {t('settings.profile.checkIn')}
      </Text>
      <CheckInEditor />
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { padding: tokens.space.lg, gap: tokens.space.md },
  title: { ...tokens.face.display, fontSize: tokens.type.groupTitle },
});
