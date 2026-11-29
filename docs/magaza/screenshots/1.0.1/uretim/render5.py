"""Render the seven App Store panels in each locale with Pillow."""

import sys
from dataclasses import dataclass

from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.dont_write_bytecode = True

from render2 import HERE, HEIGHT, WIDTH
from render3 import CORAL, FONTS, INK, PAPER, PETROL, font, rounded_mask
from render4 import LABEL, LOCALES, TITLES, draw_note


PHONE_WIDTH = round(WIDTH * 0.80)
BEZEL = 21
SCREEN_WIDTH = PHONE_WIDTH - 2 * BEZEL
STATUS_END = 174
RESAMPLE = Image.Resampling.LANCZOS


@dataclass(frozen=True)
class Capture:
    name: str
    end: int
    begin: int = STATUS_END
    coach_limit: int | None = None
    # Extra height goes primarily into the source's existing gaps between rows.
    row_anchors: tuple[tuple[int, int], ...] = ()


@dataclass(frozen=True)
class Lift:
    box: tuple[int, int, int, int] | None
    x: int
    y: int
    width: int
    tilt: float
    source: str | None = None


@dataclass(frozen=True)
class Panel:
    capture: Capture
    phone_x: int
    lift: Lift


def panels(locale):
    tr = locale == "tr"
    meal = "04-search.png" if tr else "04-meal-sheet.png"
    best_set = {"en-us": 1432, "en-gb": 1464, "tr": 916}[locale]
    return (
        Panel(Capture("01-call-detail.png", 2297, coach_limit=2305, row_anchors=(
            (209, 54), (302, 140), (351, 214), (425, 281), (503, 382),
            (793, 663), (875, 791), (1265, 1163), (1292, 1214), (2077, 1745),
            (2110, 1805), (2175, 1869), (2239, 2100), (2290, 2150),
        )), 143, Lift(None, 203, 1875, 1040, 1.75)),
        Panel(Capture("02a-set-before.png", 2799), 100,
              Lift((50, 1738, 1150, 1972), 267, 1992, 1014, 2.0, "02b-set-after.png")),
        Panel(Capture("03-food.png", 1377, coach_limit=1385, row_anchors=(
            (235, 120), (371, 247), (382, 408), (559, 597), (637, 794), (707, 865),
            (786, 1170), (1145, 1515), (1155, 1694), (1211, 1748),
            (1229, 1824), (1291, 1884), (1338, 2115),
        )), 137, Lift((76, 794, 1248, 1154), 58, 1814, 1044, -1.55)),
        Panel(Capture(meal, 2805 if tr else 2475), 153,
              Lift((48, 1256, 1272, 1817), 228, 1475, 1023, 1.7) if tr else
              Lift((48, 782, 1272, 1064), 228, 1215, 1023, 1.7)),
        Panel(Capture("05-nochange.png", 1332, coach_limit=1335, row_anchors=(
            (200, 83), (272, 153), (354, 311), (417, 372), (500, 590), (1103, 1107),
            (1128, 1473), (1195, 1538), (1253, 1868), (1313, 1927),
        )), 183, Lift((38, 500, 1282, 1103), 51, 1209, 1045, -1.7)),
        Panel(Capture("06-progress-strength.png", 2808,
                      begin={"en-us": 233, "en-gb": 258, "tr": 322}[locale]), 145,
              Lift((49, best_set - 185, 1271, best_set + 863),
                   221, {"en-us": 1504, "en-gb": 1520, "tr": 993}[locale], 1024, 1.75)),
        Panel(Capture("07-this-week.png", 1741, coach_limit=1745, row_anchors=(
            (222, 88), (393, 273), (414, 347), (520, 451), (548, 489), (640, 575),
            (706, 637), (752, 716), (825, 851), (849, 890), (958, 988),
            (975, 1026), (1042, 1095), (1080, 1145), (1155, 1212), (1170, 1242),
            (1200, 1350), (1425, 1545), (1439, 1765), (1545, 1867), (1563, 1894), (1675, 2010),
        )), 152, Lift((72, 1202, 1248, 1425), 237, 1976, 1025, 1.55)),
    )


def shot(locale, name):
    with Image.open(HERE / "raw" / locale / name) as source:
        if source.size != (WIDTH, HEIGHT):
            raise ValueError(f"Unexpected screenshot dimensions for {locale}/{name}: {source.size}")
        return source.convert("RGB")


def heading(canvas, group, index):
    first, second, accent = TITLES[group][index]
    size = 142
    while True:
        face = font("title").font_variant(size=size)
        if (FONTS / "NewYork.ttf").is_file():
            face.set_variation_by_axes([size, 630, 0])
        tracking = -2.7
        if max(face.getlength(line) + tracking * (len(line) - 1) for line in (first, second)) <= 1146:
            break
        size -= 2

    draw = ImageDraw.Draw(canvas)
    x0 = 98
    if index == 0:
        label_face = ImageFont.truetype(str(FONTS / "HelveticaNeue.ttc"), 48, index=1)
        draw.text((x0 + 3, 120), LABEL[group], font=label_face, fill=PETROL, anchor="ls")
    accent_row = 1 if accent in second else 0
    for row, line in enumerate((first, second)):
        x = x0
        baseline = (273 if index == 0 else 226) + row * 138
        start = line.rfind(accent) if row == accent_row else -1
        for column, char in enumerate(line):
            color = PETROL if start >= 0 and start <= column < start + len(accent) else INK
            draw.text((round(x), baseline), char, font=face, fill=color, anchor="ls")
            pair = line[column:column + 2]
            x += face.getlength(pair) - face.getlength(pair[1:]) + tracking


def paper():
    canvas = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
    pen = ImageDraw.Draw(canvas)
    for y in range(510, HEIGHT, 102):
        pen.line((0, y, WIDTH, y), fill="#EFEBE3", width=2)
    pen.line((70, 483, 70, HEIGHT), fill="#EDE1D8", width=2)
    return canvas


def shadow(canvas, mask, at, blur, opacity, drop, color):
    x, y = at
    pad = blur * 3
    field = Image.new("L", (mask.width + 2 * pad, mask.height + 2 * pad))
    field.paste(mask, (pad, pad))
    field = field.filter(ImageFilter.GaussianBlur(blur))
    field = field.point(lambda a: round(a * opacity))
    left, top = x - pad, y - pad + drop
    canvas.paste(color, (left, top, left + field.width, top + field.height), field)


def screen_pixels(source, capture, height):
    if capture.coach_limit is not None:
        assert capture.end < capture.coach_limit
    bar_height = round(STATUS_END * SCREEN_WIDTH / WIDTH)
    display = Image.new("RGB", (SCREEN_WIDTH, height))
    header = source.crop((0, 0, WIDTH, STATUS_END))
    display.paste(header.resize((SCREEN_WIDTH, bar_height), RESAMPLE), (0, 0))
    rows = ((capture.begin, 0), *capture.row_anchors, (capture.end, height - bar_height))
    for (start, top), (end, bottom) in zip(rows, rows[1:]):
        assert end > start and bottom > top
        body = source.crop((0, start, WIDTH, end))
        display.paste(body.resize((SCREEN_WIDTH, bottom - top), RESAMPLE), (0, bar_height + top))
    return display


def phone(canvas, source, panel, y):
    x = panel.phone_x
    # Place the lower corners off-canvas so the enclosure bleeds at the bottom.
    height = HEIGHT - y + 144
    outer = rounded_mask(PHONE_WIDTH, height, 104)
    shadow(canvas, outer, (x, y), 24, .21, 18, "#40352D")
    side = ImageDraw.Draw(canvas)
    for left, top, right, bottom in (
        (x - 6, y + 298, x + 6, y + 356),
        (x - 6, y + 407, x + 6, y + 511),
        (x - 6, y + 548, x + 6, y + 652),
        (x + PHONE_WIDTH - 6, y + 438, x + PHONE_WIDTH + 6, y + 598),
    ):
        side.rounded_rectangle((left, top, right, bottom), 5, fill="#605C55")

    shell = Image.new("RGB", (PHONE_WIDTH, height), "#454440")
    rim = rounded_mask(PHONE_WIDTH - 4, height - 4, 102)
    shell.paste("#807970", (2, 2, PHONE_WIDTH - 2, height - 2), rim)
    rim = rounded_mask(PHONE_WIDTH - 10, height - 10, 99)
    shell.paste("#252523", (5, 5, PHONE_WIDTH - 5, height - 5), rim)
    glass = Image.new("RGB", (SCREEN_WIDTH, height - 2 * BEZEL))
    glass.paste(screen_pixels(source, panel.capture, HEIGHT - y - BEZEL), (0, 0))
    shell.paste(glass, (BEZEL, BEZEL), rounded_mask(*glass.size, 83))
    canvas.paste(shell, (x, y), outer)


def decision_excerpt(source, width):
    # This callout uses the actual decision and its first reason. The complete
    # run of source rows, including the intervening tag, remains in the phone.
    body = Image.new("RGB", (width, 548), source.getpixel((12, 1305)))
    parts = (
        ((42, 1305, 565, 1414), 28, 26, 1.12),
        ((44, 1467, 245, 1558), 28, 161, 1.24),
        ((779, 1467, 1273, 1558), 305, 149, 1.42),
        ((42, 1815, 355, 1904), 28, 283, 1.08),
        ((43, 1924, 1280, 2075), 28, 384, (width - 56) / 1237),
    )
    for box, x, y, scale in parts:
        fragment = source.crop(box)
        size = (round(fragment.width * scale), round(fragment.height * scale))
        body.paste(fragment.resize(size, RESAMPLE), (x, y))
    return body


def lifted_card(canvas, body, lift, dark):
    edge = 3
    surface = Image.new("RGBA", (body.width + 2 * edge, body.height + 2 * edge),
                        "#57514B" if dark else "#D9D1C3")
    surface.putalpha(rounded_mask(*surface.size, 33))
    surface.paste(body, (edge, edge), rounded_mask(*body.size, 30))
    surface = surface.rotate(-lift.tilt, resample=Image.Resampling.BICUBIC, expand=True)
    x = lift.x - (surface.width - body.width) // 2
    y = lift.y - (surface.height - body.height) // 2
    alpha = surface.getchannel("A")
    shadow(canvas, alpha, (x, y), 7, .13, 7, "#392B21")
    shadow(canvas, alpha, (x, y), 23, .22, 20, "#392B21")
    canvas.paste(surface, (x, y), alpha)


def annotation(canvas, group, index, lift):
    if index == 5:
        label = "hareket hareket" if group == "tr" else "move by move"
        x, y = (653, lift.y - 160) if group == "tr" else (691, lift.y - 166)
        arrow = ((x + 132, y + 65), (x + 141, lift.y - 25),
                 (x - 21, lift.y - 48), (x - 39, lift.y + 20))
    else:
        label = "kaç tartı daha gerekli" if group == "tr" else "how many weigh-ins\nit still needs"
        x, y = 553, lift.y + 237
        arrow = ((x + 445, y + 49), (x + 508, y + 35),
                 (x + 487, y - 15), (x + 466, lift.y + 145))
    draw_note(canvas, label, (x, y), arrow)


def render(locale, index):
    panel = panels(locale)[index]
    group = "tr" if locale == "tr" else "en"
    source = shot(locale, panel.capture.name)
    focus = shot(locale, panel.lift.source) if panel.lift.source else source
    canvas = paper()
    heading(canvas, group, index)
    phone(canvas, source, panel, 515 if index == 0 else 469)
    if panel.lift.box is None:
        excerpt = decision_excerpt(focus, panel.lift.width)
    else:
        excerpt = focus.crop(panel.lift.box)
        height = round(excerpt.height * panel.lift.width / excerpt.width)
        excerpt = excerpt.resize((panel.lift.width, height), RESAMPLE)
    lifted_card(canvas, excerpt, panel.lift, dark=index == 1)
    if index in (5, 6):
        annotation(canvas, group, index, panel.lift)
    return canvas


def overview():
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
            with Image.open(HERE / "out5" / locale / f"{column + 1:02}.png") as result:
                sheet.paste(result.resize((width, height), RESAMPLE), (x, y))
    sheet.save(HERE / "onizleme5.jpg", quality=94, subsampling=0, optimize=True)


def main():
    for locale in LOCALES:
        folder = HERE / "out5" / locale
        folder.mkdir(parents=True, exist_ok=True)
        for index in range(7):
            path = folder / f"{index + 1:02}.png"
            render(locale, index).save(path, optimize=True)
            print(path.relative_to(HERE), flush=True)
    overview()


if __name__ == "__main__":
    main()
