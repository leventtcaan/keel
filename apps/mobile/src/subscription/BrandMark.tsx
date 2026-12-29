/**
 * The app icon, small (paywall header): the condensed "n." on orange (ADR-288 §4), drawn from the approved icon's own shape
 * (docs/magaza/icon/v3-demir/icon.svg, 1024 units). Always these colours, in dark mode too: it is the icon, not a themed control.
 * Decorative: the name beside it is what a screen reader says.
 */
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { palettes, tokens } from '@/theme/tokens';

const ICON = 1024;
const MARK = 'M222 778 V246 H356 V300 C388 262 434 240 490 240 C606 240 660 312 660 432 V778 H522 V446 C522 388 498 358 450 358 C394 358 360 396 360 456 V778 Z M700 642 H836 V778 H700 Z';

export function BrandMark() {
  return (
    <View testID="brand-mark" accessible={false} style={styles.tile}>
      <Svg width={tokens.size.brandMark} height={tokens.size.brandMark} viewBox={`0 0 ${ICON} ${ICON}`} accessible={false}>
        <Rect width={ICON} height={ICON} fill={palettes.dark.cta} />
        <Path d={MARK} fill={palettes.light.text} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { width: tokens.size.brandMark, height: tokens.size.brandMark, borderRadius: tokens.radius.chip, overflow: 'hidden' },
});
