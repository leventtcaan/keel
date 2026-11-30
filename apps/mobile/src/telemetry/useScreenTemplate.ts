import { useSegments } from 'expo-router';
import { useEffect } from 'react';

import { screenTemplate } from './clean';
import { telemetryParams } from './params';
import { setOpenScreen } from './track';

/** Keeps the open route's template (never its parameters) for an error report. Called once, in the root layout. */
export function useScreenTemplate(): void {
  const template = screenTemplate(useSegments(), telemetryParams.screenMaxChars) ?? null;
  useEffect(() => {
    setOpenScreen(template);
  }, [template]);
}
