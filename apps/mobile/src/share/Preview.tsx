import { type Ref } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';

import { palettes, tokens } from '@/theme/tokens';

import { shareParams } from './params';
import { type Backdrop, StickerImage } from './Sticker';
import type { Sticker } from './stickers';

/** The points an image is drawn at so its pixels come out at share.json's width on this screen's scale. */
export const drawnWidth = () => shareParams.storyWidth / PixelRatio.get();

type Props = { sticker: Sticker; backdrop: Backdrop; width: number; imageRef?: Ref<View> };

/**
 * What the share will be, 9:16 (ADR-076 #8), `width` points wide. The image is the real one, drawn at the size whose
 * pixels come out at share.json's width on this screen's scale and shown smaller, so the preview is the PNG.
 */
export function Preview({ sticker, backdrop, width, imageRef }: Props) {
  const drawn = drawnWidth();
  const scale = width / drawn;
  const frame = (width * shareParams.storyHeight) / shareParams.storyWidth;
  // A clear card is as tall as its words: it stands at the frame's foot, where the others' cards stand, on a middle grey that shows its edge.
  const clear = backdrop.kind === 'clear';
  const place = clear ? ({ bottom: 0, transformOrigin: 'bottom left' } as const) : ({ top: 0, transformOrigin: 'top left' } as const);
  return (
    <View style={[styles.frame, { width, height: frame, backgroundColor: clear ? palettes.dark.line : palettes.dark.background }]}>
      <View style={{ position: 'absolute', left: 0, width: drawn, transform: [{ scale }], ...place }}>
        <StickerImage ref={imageRef} sticker={sticker} width={drawn} backdrop={backdrop} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // An edge, so a light image is told from a light page and a dark one from a dark page.
  frame: { alignSelf: 'center', overflow: 'hidden', borderRadius: tokens.radius.card, borderWidth: StyleSheet.hairlineWidth, borderColor: palettes.light.edge },
});
