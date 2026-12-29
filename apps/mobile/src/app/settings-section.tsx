import { Redirect, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OnPaper } from '@/components/ListGroup';
import { ScreenTitle } from '@/components/ScreenTitle';
import { isSection, sectionTitle } from '@/settings/sections';
import { SettingsSection } from '@/settings/SettingsSection';
import { useHealthConsent } from '@/settings/useHealthConsent';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/**
 * A chapter of Settings (K-1257, ADR-094 Ek 9): the page a row of the contents opens, named by the chapter in the serif title,
 * the chapter's groups under it, on the paper: no sand card, no system icon (ADR-094 Ek 9, K-1258). The way back is the system's, in the header, named "Settings"; a page opened from here names
 * this chapter on its way back (navigation/pushed.ts).
 */
export default function SettingsSectionScreen() {
  const { section } = useLocalSearchParams<{ section?: string }>();
  const { color } = useTheme();
  const granted = useHealthConsent();
  // A link to a chapter that is not one: Settings, as for a page that is not one (settings-detail), never a blank screen.
  if (!isSection(section)) return <Redirect href="/settings" />;
  return (
    <SafeAreaView testID="screen" style={[styles.safe, { backgroundColor: color.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.body}>
        <ScreenTitle>{sectionTitle(section)}</ScreenTitle>
        <OnPaper.Provider value>
          <SettingsSection section={section} granted={granted} />
        </OnPaper.Provider>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { paddingHorizontal: tokens.space.lg, paddingVertical: tokens.space.md, gap: tokens.space.xl },
});
