/** Edit program's PDF or photo option (K-1283, ADR-099): once confirmed and kept, the new program opens in Train. */
import { router } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormScroll } from '@/components/FormScroll';
import { KeyboardFrame } from '@/components/KeyboardFrame';
import { ScreenTitle } from '@/components/ScreenTitle';
import { t } from '@/copy';
import { DocumentImport } from '@/import/DocumentImport';
import { useSaveOwnProgram } from '@/onboarding/useSendOwnProgram';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

export default function ProgramDocumentScreen() {
  const { color } = useTheme();
  const save = useSaveOwnProgram(() => router.dismissTo('/train'));
  return (
    <SafeAreaView edges={['bottom']} style={[styles.safe, { backgroundColor: color.background }]}>
      <Stack.Screen options={{ gestureEnabled: !save.saving, headerBackVisible: !save.saving }} />
      <DocumentImport mode="replace" save={save}>
        {(body, actions) => (
          <KeyboardFrame>
            <FormScroll contentContainerStyle={styles.body}>
              <ScreenTitle>{t('programDocument.title')}</ScreenTitle>
              {body}
            </FormScroll>
            <View style={styles.dock}>{actions}</View>
          </KeyboardFrame>
        )}
      </DocumentImport>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  dock: { paddingHorizontal: tokens.space.lg, paddingBottom: tokens.space.lg },
});
