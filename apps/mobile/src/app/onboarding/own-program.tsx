import { type Href, router, useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

import { StyleSheet } from 'react-native';

import { OptionCard } from '@/components/OptionCard';
import { Text } from '@/components/Text';
import { t, tp } from '@/copy';
import { OwnLater } from '@/onboarding/first/OwnLater';
import { useDraft } from '@/onboarding/OnboardingContext';
import { StepFrame } from '@/onboarding/StepFrame';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/**
 * #ob-own (ADR-073 #1, ADR-072 #2): the program the user brings comes in from another app's export, read on this phone
 * into a draft they confirm (program-import), from a PDF or photo (program-document, K-1283), or typed in (program-type).
 * Once it is kept on the server, Continue goes on with it, and the page says it is kept (its days) and that bringing one
 * in again replaces it; until then the way on is bringing it in.
 */
export default function OwnProgramStep() {
  const { draft } = useDraft();
  const { color } = useTheme();
  // One screen per tap: a second tap before the import is up must not stack a second one.
  const opening = useRef(false);
  useFocusEffect(
    useCallback(() => {
      opening.current = false;
    }, []),
  );
  const open = (route: Href) => {
    if (opening.current) return;
    opening.current = true;
    router.push(route);
  };
  const kept =
    draft.ownProgram === null ? null : (
      <Text style={[styles.kept, { color: color.text, backgroundColor: color.surface }]}>
        {t('onboarding.own.kept', { days: tp('programEditor.days', draft.ownProgram.days.length) })}
      </Text>
    );
  return (
    <StepFrame step="ownProgram" title={t('onboarding.own.title')} why={t('onboarding.own.why')} chosen={draft.ownProgram === null} actions={draft.planFirst && draft.ownProgram === null ? <OwnLater /> : undefined}>
      {kept}
      <OptionCard
        title={t('onboarding.own.import.title')}
        icon="square.and.arrow.down"
        tag={t('onboarding.own.import.tag')}
        body={t('onboarding.own.import.body')}
        selected={false}
        onPress={() => open('/onboarding/program-import')}
      />
      <OptionCard
        title={t('onboarding.own.type.title')}
        icon="square.and.pencil"
        body={t('onboarding.own.type.body')}
        selected={false}
        onPress={() => open('/onboarding/program-type')}
      />
      <OptionCard
        title={t('onboarding.own.document.title')}
        icon="doc.text.viewfinder"
        selected={false}
        onPress={() => open('/onboarding/program-document')}
      />
    </StepFrame>
  );
}

const styles = StyleSheet.create({
  kept: { fontSize: tokens.type.bodySmall, padding: tokens.space.md, borderRadius: tokens.radius.button, overflow: 'hidden' },
});
