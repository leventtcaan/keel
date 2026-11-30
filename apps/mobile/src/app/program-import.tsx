/** Edit program's Strong or Hevy option (ADR-150 #5): the same import as onboarding's; once confirmed and kept, the new program opens in Train. */
import { router } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormScroll } from '@/components/FormScroll';
import { ScreenTitle } from '@/components/ScreenTitle';
import { t } from '@/copy';
import { ProgramImport } from '@/import/ProgramImport';
import { useSaveOwnProgram } from '@/onboarding/useSendOwnProgram';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

export default function ProgramImportScreen() {
  const { color } = useTheme();
  const save = useSaveOwnProgram(() => router.dismissTo('/train'));
  return (
    <SafeAreaView edges={['bottom']} style={[styles.safe, { backgroundColor: color.background }]}>
      <Stack.Screen options={{ gestureEnabled: !save.saving, headerBackVisible: !save.saving }} />
      <ProgramImport mode="replace" save={save}>
        {(body, actions) => (
          <>
            <FormScroll contentContainerStyle={styles.body}>
              <ScreenTitle>{t('onboarding.programImport.title')}</ScreenTitle>
              {body}
            </FormScroll>
            {actions !== null && <View style={styles.dock}>{actions}</View>}
          </>
        )}
      </ProgramImport>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  dock: { paddingHorizontal: tokens.space.lg, paddingBottom: tokens.space.lg },
});
