"""Render the seven App Store panels in each locale from the final 1.0.1 layout (7th round).

The phone, paper, heading, shadow and note helpers are render6's. What changed: the raw screens were captured again from
the app as it is now (the This week hero card, one weigh-in gate, the labelled meal card, the shared type scale), so the
lifted boxes are measured again, and every lift is one contiguous crop of its raw screen under one scale. Frame 1 no
longer assembles its callout from separately scaled fragments: it lifts the What changes and Why rows as they stand.
The phone glass is always one proportional resize of the raw screen from its top (render6.screen_pixels).
"""

import sys
from dataclasses import dataclass, replace

from PIL import Image, ImageDraw, ImageFont

sys.dont_write_bytecode = True

from render2 import HEIGHT, HERE, WIDTH
from render3 import FONTS, INK
from render4 import LOCALES
from render6 import BEZEL, RESAMPLE, SCREEN_WIDTH, annotation, heading, lifted_card, paper, phone, shot

OUT = "out7"


@dataclass(frozen=True)
class Lift:
    box: tuple[int, int, int, int] | None
    x: int
    y: int | None  # None: centred on the same rows of the phone (no second copy of them on the glass)
    width: int
    tilt: float
    source: str | None = None


@dataclass(frozen=True)
class Panel:
    capture: str
    phone_x: int
    lift: Lift
    screen_offset: int = 0


LIFT_WIDTH = 1100  # wider than the glass (1014): the lift overhangs both edges, so no sliver of the rows under it shows


def over(phone_x, box, shift, tilt):
    # A lift over its own rows: centred on the glass, pushed `shift` px to one side, its y from the rows (aligned_y).
    x = phone_x + BEZEL + SCREEN_WIDTH // 2 - LIFT_WIDTH // 2 + shift
    return Lift(box, x, None, LIFT_WIDTH, tilt)


def panels(locale):
    tr = locale == "tr"
    meal = "04-search.png" if tr else "04-meal-sheet.png"
    # Frame 1: What changes through the second Why row, lifted over the same rows of the phone. The en-GB and Turkish
    # screens were scrolled to the end (the first Why row wraps there), so "Ask about this call" clears the buttons.
    call_box = (30, 1290, 1290, 2130) if locale == "en-us" else (30, 1180, 1290, 2090)
    # Frame 6: the strength card from its heading to the chart's dates; the Progress tab sat a little lower per run.
    strength_top = {"en-us": 783, "en-gb": 760, "tr": 892}[locale]  # the Strength / best set row (Progress after #976)
    return (
        Panel("01-call-detail.png", 143, over(143, call_box, 30, 1.75)),
        Panel("02a-set-before.png", 100,
              Lift((50, 1735, 1270, 1975), 267, 1992, 1014, 2.0, "02b-set-after.png")),
        Panel("03-food.png", 137, over(137, (50, 790, 1270, 1340), -30, -1.55)),
        Panel(meal, 153,
              over(153, (48, 1262, 1272, 1805), 30, 1.7) if tr else
              over(153, (48, 790, 1272, 1064), 30, 1.7)),
        Panel("05-nochange.png", 183, over(183, (38, 480, 1282, 1335), -30, -1.7),
              screen_offset=-10),  # Keep the back chevron inside the viewport.
        Panel("06-progress-strength.png", 145,
              over(145, (49, strength_top, 1271, strength_top + 1150), 30, 1.75)),
        Panel("07-this-week.png", 152, Lift(None, 0, 0, 0, 0.0)),
    )


def aligned_y(box, lift_height, phone_y):
    # The glass shows the raw screen from its top under one scale (render6.screen_pixels): the box's rows sit at
    # phone_y + BEZEL + row * scale. The lift is centred on them, so it covers its own rows instead of repeating them.
    scale = max(SCREEN_WIDTH / WIDTH, (HEIGHT - phone_y - BEZEL) / HEIGHT)
    top = phone_y + BEZEL + box[1] * scale
    return round(top + (box[3] - box[1]) * scale / 2 - lift_height / 2)


def render(locale, index):
    panel = panels(locale)[index]
    group = "tr" if locale == "tr" else "en"
    source = shot(locale, panel.capture)
    canvas = paper()
    heading(canvas, group, index)
    phone_y = 515 if index == 0 else 469
    phone(canvas, source, panel, phone_y)
    if panel.lift.box is None:
        return canvas  # Frame 7: the week, its call and its weigh-in gate read on the phone itself; a lift would repeat them.
    focus = shot(locale, panel.lift.source) if panel.lift.source else source
    excerpt = focus.crop(panel.lift.box)
    height = round(excerpt.height * panel.lift.width / excerpt.width)
    excerpt = excerpt.resize((panel.lift.width, height), RESAMPLE)
    lift = panel.lift
    if lift.y is None:
        lift = replace(lift, y=aligned_y(lift.box, height, phone_y))
    lifted_card(canvas, excerpt, lift, dark=index == 1)
    if index == 5:
        annotation(canvas, group, index, lift)
    return canvas


def overview(target):
    width = 230
    height = round(HEIGHT * width / WIDTH)
    margin, gutter, row_gap, labels = 22, 12, 22, 70
    sheet = Image.new(
        "RGB",
        (2 * margin + labels + 7 * width + 6 * gutter, 2 * margin + 3 * height + 2 * row_gap),
        "#E8E2D8",
    )
    pen = ImageDraw.Draw(sheet)
    face = ImageFont.truetype(str(FONTS / "HelveticaNeue.ttc"), 19, index=1)
    for row, locale in enumerate(LOCALES):
        y = margin + row * (height + row_gap)
        pen.text((margin, y + 8), locale, font=face, fill=INK)
        for column in range(7):
            x = margin + labels + column * (width + gutter)
            with Image.open(HERE / OUT / locale / f"{column + 1:02}.png") as result:
                sheet.paste(result.resize((width, height), RESAMPLE), (x, y))
    sheet.save(target, quality=94, subsampling=0, optimize=True)


def main():
    for locale in LOCALES:
        folder = HERE / OUT / locale
        folder.mkdir(parents=True, exist_ok=True)
        for index in range(7):
            path = folder / f"{index + 1:02}.png"
            image = render(locale, index)
            if image.size != (WIDTH, HEIGHT):
                raise ValueError(f"{path}: {image.size}")
            image.save(path, optimize=True)
            print(path.relative_to(HERE), flush=True)
    overview(HERE / "onizleme7.jpg")


if __name__ == "__main__":
    main()
