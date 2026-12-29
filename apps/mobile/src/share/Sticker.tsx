import { forwardRef } from 'react';
import { Image, type ImageSourcePropType, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { t } from '@/copy';
import { type Palette, palettes, tokens } from '@/theme/tokens';

import { CARD, FRAME, layout } from './layout';
import { shareParams } from './params';
import type { Sticker, WeekCell } from './stickers';

/**
 * What a card is drawn with (ADR-288): the dark palette, or the light one on the light ground; never the phone's theme, since
 * it is an image that leaves the phone.
 */
const inkOn = (backdrop: Backdrop | undefined): Palette => (backdrop?.kind === 'light' ? palettes.light : palettes.dark);
/** The app's mark (its icon), beside its name at the card's head; Metro needs a static require for an asset. */
const MARK: ImageSourcePropType = require('../../assets/images/icon.png');

/** What the card sits on, drawn into the same image: the user's photo, a plain dark or light ground, or nothing at all (clear: the words alone, for the user's own picture elsewhere). None: the card alone. */
export type Backdrop = { kind: 'dark' | 'light' | 'clear' } | { kind: 'photo'; uri: string };

type Props = {
  sticker: Sticker;
  width: number;
  backdrop?: Backdrop;
  testID?: string;
};

/**
 * One sticker (K-975; Demir, ADR-288, K-1590): the app's mark and name, the kicker, the condensed title, the record's set as the one big
 * number, the numbers in one row, the weeks as cells, and where the app is (K-1544). Drawn as views in the app's own face
 * (SF Condensed), which an SVG cannot draw, and turned into the PNG on the phone by react-native-view-shot through the ref.
 * Every measure is in image units (layout.ts, 1080 wide) times `width` over that, so the view is `width` points wide and
 * its capture that times the screen's scale, which the screen picks to come out at share.json's width. With a backdrop
 * the image is the card itself, edge to edge and at least 4:5, on a dark or a light ground (ADR-076 Ek 3); on the user's own photo it is the
 * Story size (9:16, ADR-076 #8) with the card low in it; clear or without, the words alone, as tall as they are, on nothing. Nothing is drawn by a server and no body or figure goes in
 * (U12); the photo is the user's file, read here and nowhere else (V1).
 */
export const StickerImage = forwardRef<View, Props>(function StickerImage({ sticker, width, backdrop, testID }, ref) {
  const u = scaled(width);
  const sizes = layout(sticker);
  const ink = inkOn(backdrop);
  const pieces = [t('app.name'), sticker.kicker, sticker.title, ...sticker.stats.map((s) => `${s.value} ${s.label}`), ...(sticker.mark ? [sticker.mark.text] : []), ...sticker.lines, t('share.sticker.find')];
  // Built before the JSX: a literal inside a JSX child is read as text by the copy guard (copy-literals.test.ts).
  const clear = backdrop?.kind === 'clear';
  const plain = backdrop?.kind === 'dark' || backdrop?.kind === 'light';
  const frame =
    backdrop === undefined || clear
      ? { width, paddingHorizontal: u(FRAME.side) }
      : plain
        ? { width, minHeight: (width * shareParams.cardHeight) / shareParams.storyWidth, backgroundColor: ink.surface, paddingHorizontal: u(FRAME.side), paddingVertical: u(FRAME.side) }
        : { ...styles.story, backgroundColor: ink.background, width, height: (width * shareParams.storyHeight) / shareParams.storyWidth, paddingHorizontal: u(FRAME.side), paddingBottom: u(FRAME.foot) };
  // The card as the whole image: its name at the top, what it says at the foot, the room between them.
  const room = plain ? <View style={styles.grow} /> : null;
  const ground = clear ? null : { backgroundColor: ink.surface };
  const rule = <View style={[styles.rule, { backgroundColor: clear ? ink.text : ink.line }]} />;
  const photo = backdrop?.kind === 'photo' ? <Image source={{ uri: backdrop.uri }} resizeMode="cover" accessible={false} style={StyleSheet.absoluteFill} /> : null;
  const main = { color: ink.text };
  // On nothing, every word in the full ink: a muted one is lost on whatever picture it lands on.
  const quiet = { color: clear ? ink.text : ink.muted };
  const kicker = { color: ink.progressText, fontWeight: tokens.weight.semibold };
  const { mark } = sticker;
  const markLabel = mark?.kind === 'record' ? kicker : quiet;
  return (
    <View
      ref={ref}
      testID={testID}
      collapsable={false}
      style={frame}
      accessible
      accessibilityRole="image"
      // What is on it, read out: the user checks what an image says before it leaves the phone.
      accessibilityLabel={[t('share.spoken'), ...pieces].join('. ')}>
      {photo}
      {/* The card's words are set at their image size whatever the phone's text size: the image is the same for whoever sees it. */}
      <View testID="card" style={[ground, plain && styles.grow, { borderRadius: u(CARD.radius), padding: u(CARD.padding), gap: u(CARD.gap) }]}>
        {/* The app's name first (ADR-286, K-1590): whoever sees the image knows what made it. */}
        <View style={[styles.sign, { gap: u(CARD.statGap) }]}>
          <Image testID="app-mark" source={MARK} accessible={false} style={{ width: u(CARD.mark), height: u(CARD.mark), borderRadius: u(CARD.markRadius) }} />
          <Text allowFontScaling={false} style={[tokens.face.display, main, { fontSize: u(tokens.type.shareSign) }]}>
            {t('app.name')}
          </Text>
        </View>
        {room}
        <View style={{ gap: u(CARD.cellGap) }}>
          <Text allowFontScaling={false} style={[body(u, tokens.type.shareKicker), kicker]}>
            {sticker.kicker}
          </Text>
          <Text allowFontScaling={false} style={[tokens.face.display, main, line(u, sizes.title)]}>
            {sticker.title}
          </Text>
        </View>
        {mark !== undefined && (
          // The record (or the baseline): its label, the move, and the set as the card's one big number.
          <View>
            <Text allowFontScaling={false} style={[body(u, tokens.type.shareKicker), markLabel]}>
              {mark.label}
            </Text>
            <Text allowFontScaling={false} style={[tokens.face.display, main, line(u, sizes.mark)]}>
              {mark.move}
            </Text>
            {/* One line: a long set ("102.5 kg × 10") is drawn smaller, not broken before its reps. */}
            <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={[tokens.face.display, main, styles.number, line(u, sizes.set)]}>
              {mark.set}
            </Text>
          </View>
        )}
        {mark !== undefined && sticker.stats.length > 0 && rule}
        {sticker.stats.length > 0 && (
          <View style={[styles.row, { gap: u(sizes.gap) }]}>
            {sticker.stats.map((stat) => (
              <View key={stat.label} style={{ width: u(sizes.column) }}>
                <Text allowFontScaling={false} style={[tokens.face.displaySemiBold, main, styles.number, line(u, sizes.value)]}>
                  {stat.value}
                </Text>
                <Text allowFontScaling={false} style={[body(u, tokens.type.shareLabel), quiet]}>
                  {stat.label}
                </Text>
              </View>
            ))}
          </View>
        )}
        {sticker.lines.length > 0 && (
          <View>
            {sticker.lines.map((words) => (
              <Text key={words} allowFontScaling={false} style={[body(u, tokens.type.shareLine), main]}>
                {words}
              </Text>
            ))}
          </View>
        )}
        {sticker.weeks.length > 0 && (
          <View style={[styles.row, { gap: u(CARD.cellGap) }]}>
            {sticker.weeks.map((state, i) => (
              <View key={i} testID="week" style={[{ width: u(sizes.cell), height: u(sizes.cell), borderRadius: u(CARD.cellRadius) }, weekLook(state, ink)]} />
            ))}
          </View>
        )}
        {/* Where the app is (K-1544): someone who sees the image in a Story can find it. */}
        <Text allowFontScaling={false} style={[body(u, tokens.type.shareLabel), quiet]}>
          {t('share.sticker.find')}
        </Text>
      </View>
    </View>
  );
});

type Scale = (units: number) => number;

/** Image units (1080 wide) to points, for an image `width` points wide. */
const scaled =
  (width: number): Scale =>
  (units) =>
    (units * width) / shareParams.storyWidth;

/** A body text's size and its line. */
const body = (u: Scale, size: number) => ({ fontSize: u(size), lineHeight: u(size * 1.25) });

/** A title's or a number's size and its line, tight as the condensed face allows. */
const line = (u: Scale, size: number) => ({ fontSize: u(size), lineHeight: u(size * 1.1) });

/** A week on the sticker: on track filled, a lone off week (SPARE) soft with a ring, a missed one plain, a paused one empty (U7: none is a mark of blame). */
function weekLook(state: WeekCell, ink: Palette): object {
  if (state === 'ON_TRACK') return { backgroundColor: ink.accent };
  if (state === 'SPARE') return { backgroundColor: ink.accentSoft, borderColor: ink.accent, borderWidth: tokens.border.ring };
  if (state === 'MISSED') return { backgroundColor: ink.weekMissed };
  return { borderColor: ink.muted, borderWidth: tokens.border.ring };
}

const styles = StyleSheet.create({
  story: { overflow: 'hidden', justifyContent: 'flex-end' },
  grow: { flexGrow: 1 },
  row: { flexDirection: 'row' },
  number: { fontVariant: ['tabular-nums'] },
  rule: { height: StyleSheet.hairlineWidth },
  sign: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' },
});
