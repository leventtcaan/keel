import {
  AppleAuthenticationButton,
  AppleAuthenticationButtonStyle,
  AppleAuthenticationButtonType,
} from 'expo-apple-authentication';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';

import { ProblemText } from '@/components/ProblemText';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useAppServices } from '@/services/ServicesProvider';
import type { StepOutcome } from '@/telemetry/telemetry';
import { countStep } from '@/telemetry/track';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import type { SignInResult } from './appleSignIn';

/** How an attempt ended, as the count before sign-in names it (ADR-280 #3): a closed word, never Apple's or the server's text. */
function outcomeOf(result: SignInResult): StepOutcome {
  if (result.kind === 'signedIn') return 'SUCCESS';
  if (result.kind === 'canceled') return 'CANCELLED';
  if (result.reason === 'NO_ANSWER') return 'OFFLINE';
  return result.reason === 'LIMITED' ? 'RATE_LIMITED' : 'FAILED';
}

function message(result: SignInResult | null): string | null {
  if (result === null || result.kind !== 'failed') return null; // closing the Apple sheet is not an error
  return t(result.reason === 'NO_ANSWER' ? 'signIn.offline' : 'signIn.failed');
}

/**
 * Sign in with Apple, the only way in (ADR-011): the button, and what is said when it did not go through. Where it leads is the
 * root layout's: once signed in, its guards change the screen. `saves`: it saves what is on the screen ("Continue with Apple").
 */
export function SignInButton({ saves = false }: { saves?: boolean }) {
  const { signInWithApple, appleAvailable } = useAppServices();
  const { scheme, color } = useTheme();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [result, setResult] = useState<SignInResult | null>(null);
  // A ref, not state: two taps in the same moment both see state from before either ran, a ref they share.
  const busy = useRef(false);

  useEffect(() => {
    let live = true;
    appleAvailable()
      .then((yes) => live && setAvailable(yes))
      .catch(() => live && setAvailable(false));
    return () => {
      live = false;
    };
  }, [appleAvailable]);

  async function signIn() {
    if (busy.current) return;
    busy.current = true;
    setResult(null);
    countStep('SIGN_IN_STARTED');
    try {
      const done = await signInWithApple();
      countStep('SIGN_IN_FINISHED', outcomeOf(done));
      setResult(done);
    } finally {
      busy.current = false;
    }
  }

  const note = message(result);
  // Apple's rule: a black button on a light screen, a white one on a dark screen.
  const appleStyle = scheme === 'dark' ? AppleAuthenticationButtonStyle.WHITE : AppleAuthenticationButtonStyle.BLACK;
  return (
    <>
      {note !== null && <ProblemText occurrence={result} style={[styles.text, { color: color.text }]}>{note}</ProblemText>}
      {available === false && <Text style={[styles.text, { color: color.text }]}>{t('signIn.unavailable')}</Text>}
      {available === true && (
        <AppleAuthenticationButton
          buttonType={saves ? AppleAuthenticationButtonType.CONTINUE : AppleAuthenticationButtonType.SIGN_IN}
          buttonStyle={appleStyle}
          cornerRadius={tokens.radius.button}
          style={styles.button}
          onPress={signIn}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: tokens.type.body },
  button: { height: tokens.size.primaryButton, width: '100%' },
});
