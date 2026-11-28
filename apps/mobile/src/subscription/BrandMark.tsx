/**
 * The app icon, small (paywall header): the warm notebook's "n." on paper (ADR-097), drawn from the approved icon's own shapes
 * (docs/magaza/icon/v2-defter/icon.svg, 1024 units): a petrol serif n and a coral dot. Always these colours, in dark mode too: it is
 * the icon, not a themed control; a hairline keeps the paper tile apart from a paper page. Decorative: the name beside it is what a
 * screen reader says.
 */
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { palettes, tokens } from '@/theme/tokens';

const ICON = 1024;
const N = 'M240 712 V680 L266 676 Q287 673 287 648 V427 Q287 403 263 399 L240 395 V363 L383 314 H402 V380 C440 337 487 312 542 312 C625 312 671 362 671 447 V648 Q671 673 694 676 L717 680 V712 H510 V680 L532 676 Q555 673 555 648 V453 C555 400 533 373 493 373 C457 373 425 390 402 420 V648 Q402 673 425 676 L447 680 V712 Z';

export function BrandMark() {
  const icon = palettes.light;
  return (
    <View testID="brand-mark" accessible={false} style={[styles.tile, { borderColor: icon.line }]}>
      <Svg width={tokens.size.brandMark} height={tokens.size.brandMark} viewBox={`0 0 ${ICON} ${ICON}`} accessible={false}>
        <Rect width={ICON} height={ICON} fill={icon.background} />
        <Path d={N} fill={icon.accent} />
        <Circle cx={779} cy={664} r={48} fill={icon.progress} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { width: tokens.size.brandMark, height: tokens.size.brandMark, borderRadius: tokens.radius.chip, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
});
