/**
 * Design tokens: "Demir" (ADR-288, replaces ADR-094): a flat page, square blocks, large condensed system numbers, orange for
 * the action and progress, green for done. The only file in the app allowed to hold colour values, font names and type
 * sizes; tokens.test.ts enforces it. Each colour keeps one role in every screen, sheet and pop-up. The person picks Light,
 * Dark or System in Settings, System until they do. Reference: prototip/gorsel-yon/demir/. Contrast of every pair is held in
 * contrast.test.ts (text 4.5:1, marks 3:1).
 */
const light = {
  /** The page: flat, nothing drawn on it. */
  background: '#E9EAEB',
  /** A card and an exercise block: told from the page by its colour, no border, no shadow. */
  surface: '#FFFFFF',
  /** A field, a secondary button and a cell on a surface. */
  raise: '#EEEFF0',
  /** The quiet divider. */
  line: '#D3D5D8',
  /** What shows a control or its state: a field, an unselected chip, the empty box of a set still to do. 3:1 on the page, a surface and a field (WCAG 1.4.11). */
  edge: '#7D8086',
  /** Words and numbers; the cells of the set to do now are its inverse. */
  text: '#0D0D0E',
  textSecondary: '#33363A',
  /** Secondary words, the previous set. */
  muted: '#55585D',
  /** The empty part of a bar. */
  track: '#DCDEE0',
  /** A missed week, drawn plainly: neutral, never a warning (U7). */
  weekMissed: '#7D8086',
  /** Orange as words and marks: links, text buttons, a selection, a chart's line. */
  accent: '#AD3A05',
  onAccent: '#FFFFFF',
  /** A selected option's ground; the target band under a chart. */
  accentSoft: '#FBE3D8',
  /** Between accentSoft and accent: the muscle map's area partly filled (ADR-078 #4). */
  accentMid: '#E88A5E',
  /** The muscle map's body on a card, and a planned muscle on it (ADR-160 #5). */
  mapBody: '#D3D5D8',
  mapPlanned: '#F6C3AA',
  /** The primary button, the + and the tick of the set to do now. Light is a shade deeper than dark so the button stands 3:1 off the page. */
  cta: '#E9510F',
  /** Words on the orange fill: near black, never white (white is under 4.5:1). */
  onCta: '#160700',
  /** A bar's fill, today, "you are here". Never a warning. */
  progress: '#D94C0C',
  /** Progress as a short label. */
  progressText: '#AD3A05',
  /** Green says done, and only that: a set done, its words, its tick's box and the tick on it. */
  done: '#D3F0DF',
  onDone: '#0A4A2A',
  doneMark: '#0F7A44',
  onDoneMark: '#FFFFFF',
  /** A weight that goes up: the arrow and its number. */
  up: '#0B6B3B',
  /** Groups of ADR-094 not yet redrawn: the field's ground, a card's own, and a soft orange for what the engine proposes. */
  tintTime: '#EEEFF0',
  tintDay: '#FFFFFF',
  tintSuggest: '#FBE9E0',
  /** The decision sits on the page (no inverted block), so these are the page's own. */
  accentInk: '#AD3A05',
  onAccentInk: '#FFFFFF',
  /** Real warnings only: a destructive action, a safety hold; always with a word or an icon. */
  warn: '#B3261E',
  onWarn: '#FFFFFF',
  decisionBackground: '#E9EAEB',
  decisionText: '#0D0D0E',
  decisionTextSecondary: '#33363A',
  decisionMuted: '#55585D',
  decisionLine: '#D3D5D8',
  decisionEdge: '#7D8086',
  /** The three macros, each always beside its letter or name. Until Food is redrawn (K-1587). */
  macroProtein: '#AD3A05',
  macroCarbs: '#1F6B73',
  macroFat: '#5B4FC4',
  /** The floating "+"'s shadow, the one control that sits over the content (K-1050). */
  shadow: '#0D0D0E',
} as const;

const dark: Record<keyof typeof light, string> = {
  background: '#0A0A0B',
  surface: '#18191B',
  raise: '#26282B',
  line: '#303236',
  edge: '#75797F',
  text: '#F7F7F5',
  textSecondary: '#D5D7DA',
  muted: '#A5A8AD',
  track: '#33363A',
  weekMissed: '#75797F',
  accent: '#FF8A55',
  onAccent: '#160700',
  accentSoft: '#3A1E10',
  accentMid: '#B0532A',
  mapBody: '#3A3D42',
  mapPlanned: '#683A26',
  cta: '#FF6B2C',
  onCta: '#160700',
  progress: '#FF6B2C',
  progressText: '#FF8A55',
  done: '#143823',
  onDone: '#C4F5D9',
  doneMark: '#38C878',
  onDoneMark: '#03200F',
  up: '#5DDC93',
  tintTime: '#26282B',
  tintDay: '#18191B',
  tintSuggest: '#2E1A10',
  accentInk: '#FF8A55',
  onAccentInk: '#160700',
  warn: '#FF8A80',
  onWarn: '#17191B',
  decisionBackground: '#0A0A0B',
  decisionText: '#F7F7F5',
  decisionTextSecondary: '#D5D7DA',
  decisionMuted: '#A5A8AD',
  decisionLine: '#303236',
  decisionEdge: '#75797F',
  macroProtein: '#FF8A55',
  macroCarbs: '#5FB3BB',
  macroFat: '#A89BFF',
  shadow: '#000000',
};

export const palettes = { light, dark } as const;
export type ColorScheme = keyof typeof palettes;
export type Palette = Record<keyof typeof light, string>;


export const tokens = {
  /** ADR-288 §3: cards and buttons 6, a cell or a small box 3 to 4, a sheet 10; only the "+" is round. */
  radius: {
    card: 6,
    button: 6,
    /** A choice the person picks: onboarding answers, option cards. */
    option: 6,
    chip: 4,
    check: 4,
    cell: 3,
    sheet: 10,
    track: 2,
  },
  space: {
    xs: 4,
    sm: 8,
    md: 14,
    lg: 18,
    xl: 28,
  },
  /**
   * ADR-288 §2: headings and numbers in the condensed system face, the rest in the system font so Dynamic Type works. React
   * Native 0.86.3 gives the condensed trait to the family name SystemCondensed (RCTFontUtils.mm, checked 2026-12-29), so there
   * is nothing to load.
   */
  font: {
    display: 'SystemCondensed',
    displayBold: 'SystemCondensed',
    displaySemiBold: 'SystemCondensed',
    /** Body text set back to the system font inside a heading or number (a unit after a value). */
    text: 'system-ui',
  },
  /**
   * How far iOS's text size (Dynamic Type) may take a text (`components/Text.tsx`): every reading text up to `maxMultiplier` times
   * its size (Apple's Larger Text asks at least 200 %), so the largest accessibility sizes (AX5, about 3.1 times) no longer burst
   * a screen; a text of `largestPt` or more (the rest clock, a display number) is already large and keeps its size.
   * `lineRatio`: a line's height to its text size, for a box that must hold a grown line (a wheel's row).
   */
  textScale: { maxMultiplier: 2, largestPt: 44, lineRatio: 1.25 },
  /**
   * From this text size on (iOS's fontScale; Larger Text starts past 1.35) a row of side-by-side texts is laid out one under the other
   * (K-1341): three macros, a meal's name beside its calories and buttons, a food's name beside its calories.
   */
  stackFromScale: 1.6,
  type: {
    screenTitle: 42,
    decisionTitle: 30,
    /** This week's call as the screen's hero (ADR-111 #1): the title that names the app's one decision. */
    decisionHero: 36,
    heading: 29,
    /** A group's title on a Settings page (ADR-094 Ek 9): the serif voice, under the page's own title. */
    groupTitle: 25,
    number: 26,
    /** The paywall's headline and the example call's number (prototype paywall-v2 `h1`, `.hnums b`), and the number it replaces (`.hnums s`). */
    display: 44,
    displaySmall: 24,
    /** The number on an onboarding day box (prototype `.numtile b`). */
    tile: 56,
    /** The photo timer's countdown over the viewfinder (prototype `.cnt`), in the display face. */
    countdown: 140,
    /** The cardio step's running clock, the one big thing on its page, and the rest's in its bar at the foot (ADR-288 §3). */
    restClock: 96,
    restBarClock: 52,
    button: 16,
    buttonSmall: 14,
    /** The stepper's value, in the display face (prototype `.stp .sv b`). */
    stepperValue: 36,
    /** The set box's number (ADR-094 Ek 2, A · Focus): read from a bench, so bigger than a form's stepper. */
    setBoxValue: 52,
    /** The set table's weight and reps (ADR-288 §3), the weight when it is long ("102.5"), and the previous set beside them. */
    setNumber: 36,
    setNumberLong: 28,
    previousSet: 23,
    /** The calories left on Food, the page's one big number (ADR-288 §2). */
    dayNumber: 62,
    /** The smallest a long stepper number is set (191.46 lb, a number past the usual length): shrinks to here, never below. */
    stepperValueMin: 22,
    /** ADR-070 #5, kept by ADR-094. */
    body: 17,
    bodySmall: 15,
    label: 13,
    /** Nothing below 11 pt (ADR-016, kept by ADR-070). */
    min: 11,
    /**
     * The share card's text, in its image units (1080 wide, K-975; the paper card, ADR-094 Ek 2 › Uygulama #10): an image,
     * scaled to the screen to preview and kept at full size in the PNG, large enough to read in a feed; a long text steps
     * down from these (layout.ts). The record's line is `shareMark`, the word mark under it `shareSign`.
     */
    shareKicker: 40,
    shareTitle: 132,
    shareValue: 110,
    shareLabel: 36,
    shareLine: 48,
    shareMark: 56,
    shareSign: 48,
  },
  weight: {
    regular: '400',
    semibold: '600',
    bold: '700',
    /** Headings and numbers in the condensed face. */
    heavy: '800',
    /** The heaviest system weight (UIFontWeightBlack); FitText sizes a label's box with a hidden copy in it (K-910). */
    black: '900',
  },
  /**
   * A face is a family with its weight (ADR-288 §2). Components spread a face (`...tokens.face.display`) instead of naming a
   * family, so no screen is left at a regular weight.
   */
  face: {
    display: { fontFamily: 'SystemCondensed', fontWeight: '800' },
    displayBold: { fontFamily: 'SystemCondensed', fontWeight: '800' },
    displaySemiBold: { fontFamily: 'SystemCondensed', fontWeight: '700' },
    /** What another person left (the wall, ADR-282), and only that: iOS's own hand (Bradley Hand), so a line never reads as the app speaking. */
    hand: { fontFamily: 'BradleyHandITCTT-Bold' },
  },
  border: {
    hairline: 1,
    outline: 1.5,
    /** A chosen day of the week's row (WeekdayRow): a ring that reads at a glance, with its dot. */
    selected: 2,
    /** The line under the chosen word of a choice on the paper (ADR-094 Ek 9). */
    underline: 2,
    /** The chosen recommended answer's accent ring (prototype `.opt.hero[aria-pressed]`). */
    ring: 3,
    /** The shutter's ring (prototype `.sh`). */
    shutter: 4,
    /** The photo guide's outline (prototype `.sil`). */
    silhouette: 2.2,
  },
  size: {
    track: 6,
    /** A full-width control such as the Sign in with Apple button; above Apple's 44 pt minimum. */
    control: 50,
    /** Apple's minimum touch target (ADR-070 #6). */
    touch: 44,
    /** A tick box beside a line (K-1440: "Form wasn't clean"). */
    check: 24,
    /** The screen's one primary button: 52 pt tall (ADR-288 §3). */
    primaryButton: 52,
    /** A field for a few sentences (Send feedback, ADR-230 #5): about five lines of body text before it grows. */
    note: 132,
    /** A grouped list's row (ADR-070 Ek 2 #2, prototype `.row`): taller than size.touch, so a row is never a squeeze. */
    row: 52,
    /** The stepper's - and + (prototype `.stp .sb2`). */
    stepperButton: 48,
    /** A photo day in the comparison's strip of every day (K-1261): wide enough to tell the pose, five or so in a row. */
    photoThumb: 64,
    /** The set table (ADR-288 §3): a row's height, the gap between its cells, the set's own cell (with a side: wider) and the tick's. */
    setRow: 54,
    setGap: 3,
    setNumberCell: 36,
    setNumberCellSided: 48,
    setTick: 56,
    /** How many characters of a set's weight fit at full size in the table's box on the smallest phone; more, and it steps down. */
    setNumberFitChars: 4,
    /** The text size (iOS's multiplier) past which a set takes two lines: the numbers under the set. */
    setStackedFrom: 1.35,
    /** The rest bar's clock, at least this wide: under it the buttons wrap. */
    restClockMin: 88,
    /** A key of the workout's number pad. */
    padKey: 48,
    /** How many characters of the stepper's number fit at full size; more, and the number is set smaller (see `fitValue`). */
    stepperFitChars: 5,
    /**
     * A display-face character is this many times its font size wide, at most (the box the number is given). The figures are
     * tabular (Stepper), and 0.62 cut the last of three wide digits in the rounded face ("395 lb" read "39", K-1281).
     */
    stepperCharEm: 0.7,
    /** The undo banner's least height (prototype `.bnr`). */
    banner: 52,
    /** The progress photo intro's drawing of the two outlines (K-1055). */
    introArt: 200,
    /** The iOS tab bar above the home indicator, which the banner at the root of the app sits over (prototype `.bnr.up`). */
    tabBar: 49,
    /** Progress (ADR-078, prototype `.tgt`): a target box's least height; a weigh-in dot; a legend swatch. */
    targetBox: 104,
    dot: 14,
    /** The share screen's page dots under the cards (one per card, the one shown filled). */
    pageDot: 8,
    swatch: 10,
    /** An onboarding answer's or point's icon tile (prototype `.opt .oi`, `.bullets .bi`). */
    optionIcon: 40,
    /** The paywall (ADR-072 Ek 3, prototype paywall-v2): the app icon in its header, a value's icon tile, a timeline's dot, a plan's radio. */
    brandMark: 30,
    timelineDot: 16,
    planRadio: 24,
    /** The progress photo's camera (K-1055, prototype yeniden-yapim §10): the shutter. */
    shutter: 78,
    /** The paywall hero's own weight line (ADR-094 Ek 8 #2): wider than This week's, the call's one picture. */
    heroTrendWidth: 170,
    heroTrendHeight: 56,
    /** The paywall's benefit tick (ADR-094 Ek 8 #5): a petrol check, no tile. */
    valueTick: 18,
    /** The weight's small trend line on This week (9c-3): its box, and the latest point's dot. */
    trendWidth: 120,
    /** A lift's small line in Progress's list (K-1589): narrow, so the name beside it keeps its line. */
    liftTrendWidth: 48,
    trendHeight: 36,
    trendDot: 6,
    /** The call screen's chart of the weeks the call read (9c-4a): full width, this tall. */
    callChartHeight: 72,
  },
  /** SF Symbols (ADR-070 Ek 2 #3): one weight, two sizes. */
  icon: {
    small: 20,
    regular: 24,
    weight: 'bold',
  },
  /** What floats over the content (the "+", K-1050): a soft drop under it. */
  float: { offsetY: 4, blur: 12, opacity: 0.24 },
  opacity: {
    /** Pressed and disabled controls. */
    dim: 0.5,
    /** The dark panel behind a sticker's words, so they read on any photo (K-975). */
    scrim: 0.45,
    /** The photo guide's outline while the phone is not straight, over the live picture (K-1055): present, not shouting. */
    silhouette: 0.55,
    /** The first-use guide's dim over the screen (K-1065): the part it points at stays clear. */
    guideDim: 0.62,
  },
  /** The app's few movements of its own, each skipped under Reduce Motion (K-807). */
  motion: {
    /** The call's reveal on its screen (ADR-077 #3, prototype `.block.reveal`): rising into place, in milliseconds. */
    revealMs: 450,
    /** How far below its place the call starts. */
    revealRise: 24,
    /** The undo banner coming in (UndoBanner), in milliseconds. */
    bannerMs: 200,
    /** Progress follows its data (K-1065): a bar filling, a number counting up, the muscle map taking its colour, in milliseconds. */
    fillMs: 600,
    countMs: 700,
    mapMs: 500,
    /** A nod at a line of the wall (K-1551): the card dips and comes back, each way, in milliseconds. */
    nodMs: 130,
    /** The first-use guide moving from one step to the next, in milliseconds. */
    guideMs: 260,
    /** The guide waits for a part to stop moving (a screen sliding away over it) before it points at it: the gap between two reads, and how many at most. */
    guideSettleMs: 80,
    guideSettleTries: 12,
  },
} as const;

export type Tokens = typeof tokens;
