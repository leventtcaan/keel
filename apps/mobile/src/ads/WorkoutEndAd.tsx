/**
 * The app's one ad (K-1554, ADR-283): an inline banner at the very bottom of the screen after a finished workout, under its last
 * action and clear of it, for a person without a subscription. Never while a workout is open on this phone (a finish the server
 * refused is one); a subscription that cannot be read is no ad. The request is
 * non-personalised and carries nothing of the person or the workout: no keywords, no address, no id (V3). Above it, that it is an ad
 * and what Google may pick it by; below it, a way to report it (both App Review 2.5.18).
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { type PhoneServices, useAppServices } from '@/services/ServicesProvider';
import { hasStoreSubscription } from '@/subscription/status';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { load } from '@/today/today';
import { activeWorkout } from '@/train/workout';

import { type AdAnswer, type AdDoor, NO_AD, deviceAds } from './adDoor';
import { adParams } from './params';

const REQUEST = { requestNonPersonalizedAdsOnly: true } as const;
/** BannerAdSize.INLINE_ADAPTIVE_BANNER: the size Google makes for scrolling content. */
const SIZE = 'INLINE_ADAPTIVE_BANNER';

/** Whether an ad may be asked for at all; Google is not asked anything here. A closed door asks nobody, the server included. */
export async function mayHaveAd({ api, workoutRecords }: Pick<PhoneServices, 'api' | 'workoutRecords'>, ads: AdDoor = deviceAds): Promise<boolean> {
  if (!ads.open()) return false;
  if (activeWorkout(await workoutRecords(), Date.now()) !== null) return false;
  const read = await load(() => api.GET('/v1/subscription'));
  return read.state === 'ready' && !hasStoreSubscription(read.value);
}

export function WorkoutEndAd({ ads = deviceAds }: { ads?: AdDoor }) {
  const { api, workoutRecords, report } = useAppServices();
  const { color } = useTheme();
  const [answer, setAnswer] = useState<AdAnswer>(NO_AD);
  const [loaded, setLoaded] = useState(false);
  const [width, setWidth] = useState(0);

  const take = useCallback((next: AdAnswer) => {
    setAnswer(next);
    if (next.banner === null) setLoaded(false);
  }, []);
  // By name only: the SDK's message is not ours to show or log. Nothing is drawn.
  const failed = useCallback(() => {
    report({ name: 'AdUnavailable' });
    take(NO_AD);
  }, [report, take]);

  // Asked each time the screen comes into view: a subscription may have started since.
  useFocusEffect(
    useCallback(() => {
      if (!ads.open()) return;
      let here = true;
      const ask = async (): Promise<AdAnswer> => {
        if (!(await mayHaveAd({ api, workoutRecords }, ads)) || !here) return NO_AD;
        return ads.prepare(() => here);
      };
      ask().then(
        (next) => here && take(next),
        () => here && failed(),
      );
      return () => {
        here = false;
      };
    }, [ads, api, workoutRecords, take, failed]),
  );

  const { banner, choices } = answer;
  if (banner === null && !choices) return null;
  const shown = banner !== null && loaded;
  // Built outside the JSX children (the raw-text guard reads them).
  const reportIt = <Button label={t('ads.report')} variant="text" onPress={() => router.push('/feedback')} />;
  const changeChoice = <Button label={t('ads.choices')} variant="text" onPress={() => void ads.choose().then(take, failed)} />;
  return (
    <View testID="workout-end-ad" style={styles.slot} onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))}>
      {shown && (
        <View>
          <Text style={[styles.label, { color: color.textSecondary }]}>{t('ads.label')}</Text>
          <Text style={[styles.about, { color: color.muted }]}>{t('ads.about')}</Text>
        </View>
      )}
      {banner !== null && width > 0 && (
        <banner.Banner
          unitId={banner.unitId}
          size={SIZE}
          width={width}
          maxHeight={adParams.bannerMaxHeight}
          requestOptions={REQUEST}
          onAdLoaded={() => setLoaded(true)}
        />
      )}
      {shown && reportIt}
      {choices && changeChoice}
    </View>
  );
}

const styles = StyleSheet.create({
  // Well clear of the action above it, and its own two actions clear of it: an ad next to a button is tapped by accident.
  slot: { gap: tokens.space.lg, marginTop: tokens.space.xl * 2 },
  label: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.semibold },
  about: { fontSize: tokens.type.bodySmall },
});
