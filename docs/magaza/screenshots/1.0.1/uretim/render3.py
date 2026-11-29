"""Render the final bilingual App Store set and its two-row contact sheet."""

import json
import math
import re
import subprocess
import sys
from dataclasses import dataclass
from functools import lru_cache
from html import escape
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.dont_write_bytecode = True
from render2 import HERE, HEIGHT, WIDTH, crop, render_chrome


PAPER, INK, PETROL, CORAL, RULE = "#F7F5F0", "#24221F", "#1F6B73", "#CF6647", "#E4DED2"
LANGUAGES = ("en", "tr")
FULL = (0, 0, WIDTH, HEIGHT)
TITLE_X, TITLE_Y, TITLE_SIZE, TITLE_LEADING = 107, 167, 134, 134
NOTE_SIZE, NOTE_LEADING = 62, 62
FONTS = Path("/System/Library/Fonts")


@dataclass(frozen=True)
class Layout:
    box: tuple[int, int, int, int]
    card: tuple[int, int, int]
    tilt: float
    note_at: tuple[int, int]
    arrow: tuple[tuple[int, int], ...]
    screen: tuple[int, int] = (1260, 712)  # top, width
    note_lines: tuple[str, str] = ("", "")
    tr_box: tuple[int, int, int, int] | None = None


# Each box is measured in native screenshot coordinates. The food search results
# begin one row later in English because that screen also shows a chicken entry.
LAYOUTS = {
    "01-this-week.png": Layout(
        (76, 829, 1244, 1427), (116, 562, 1080), -1.2, (551, 1148),
        ((533, 1185), (478, 1215), (424, 1191), (422, 1123)),
    ),
    "02-call-detail.png": Layout(
        (37, 1180, 1283, 1456), (116, 665, 1088), 0.8, (170, 986),
        ((780, 1023), (847, 1029), (891, 983), (878, 917)),
    ),
    "04-set.png": Layout(
        (35, 501, 1290, 879), (113, 638, 1084), -1.1, (755, 1021),
        ((738, 1066), (669, 1092), (624, 1049), (648, 974)),
    ),
    "08b-progress-strength.png": Layout(
        (48, 184, 1270, 1346), (109, 548, 790), -0.8, (925, 872),
        ((1094, 1018), (1057, 1077), (986, 1087), (901, 1047)), (1330, 682),
        ("move by\nmove", "hareket\nhareket"),
    ),
    "06b-food-yesterday.png": Layout(
        (46, 610, 1273, 956), (113, 641, 1090), -0.8, (612, 1021),
        ((594, 1066), (532, 1092), (479, 1032), (501, 961)),
    ),
    "05-rest.png": Layout(
        (210, 548, 1110, 1525), (155, 548, 679), 0.7, (899, 896),
        ((1030, 1040), (1031, 1138), (950, 1190), (842, 1206)), (1330, 682),
        ("suggested\n2-3 min", "önerilen\n2-3 dk"),
    ),
    "07a-food-add.png": Layout(
        (50, 790, 1270, 1062), (113, 641, 1090), -0.8, (612, 1021),
        ((594, 1066), (532, 1092), (479, 1032), (501, 961)),
    ),
    "07-search.png": Layout(
        (48, 1062, 1272, 1604), (115, 588, 1084), -0.9, (736, 1101),
        ((718, 1151), (660, 1181), (608, 1145), (630, 1071)),
        tr_box=(48, 787, 1272, 1333),
    ),
}

# These two manifest notes refer to information the selected captures don't show.
VISIBLE_NOTES = {
    "04-set.png": ("first of three sets", "üç setin ilki"),
    "06b-food-yesterday.png": ("a goal for each macro", "her makronun hedefi"),
}


@dataclass(frozen=True)
class Frame:
    source: Path
    lang: str
    title: tuple[str, str]
    petrol: str
    pull: str
    note: str
    layout: Layout

    @property
    def box(self):
        return (self.layout.tr_box if self.lang == "tr" else None) or self.layout.box

    @property
    def title_parts(self):
        # Highlight the last whole match: the second "set" is the payoff in EN 03.
        pattern = re.compile(rf"(?<!\w){re.escape(self.petrol)}(?!\w)")
        matches = [(i, match.span()) for i, line in enumerate(self.title) for match in pattern.finditer(line)]
        if not matches:
            raise ValueError(f"Accent {self.petrol!r} not found in {self.title}")
        row, (start, end) = matches[-1]
        return [
            (line[:start], line[start:end], line[end:]) if i == row else (line, "", "")
            for i, line in enumerate(self.title)
        ]


def read_frames():
    manifest = json.loads((HERE / "frames.json").read_text(encoding="utf-8"))
    screens = {lang: [] for lang in LANGUAGES}
    for entry in manifest["frames"]:
        for index, lang in enumerate(LANGUAGES):
            copy = entry[lang]
            shot = copy.get("shot", entry["shot"])
            layout = LAYOUTS[shot]
            title = tuple(copy["title"])
            if len(title) != 2 or not title[0][0].isupper() or any(c.isupper() for c in "".join(title)[1:]):
                raise ValueError(f"Expected two lines in sentence case for {lang}/{shot}: {title}")
            note = VISIBLE_NOTES.get(shot, ("", ""))[index] or copy["note"]
            wrapped = layout.note_lines[index]
            if wrapped.replace("\n", " ") == note:
                note = wrapped
            source = HERE / "raw" / lang / shot
            with Image.open(source) as image:
                if image.size != (WIDTH, HEIGHT):
                    raise ValueError(f"Unexpected dimensions for {source}: {image.size}")
            screens[lang].append(Frame(source, lang, title, copy["petrol"], copy["pull"], note, layout))
    return screens


def arrowhead(arrow):
    _, _, (control_x, control_y), (x, y) = arrow
    distance = math.hypot(x - control_x, y - control_y)
    dx, dy = (x - control_x) / distance, (y - control_y) / distance
    return ((x - 31 * dx - 16 * dy, y - 31 * dy + 16 * dx),
            (x - 28 * dx + 18 * dy, y - 28 * dy - 18 * dx))


def ruling():
    return [(y, alpha) for y, alpha in zip(range(568, 2769, 100),
            (52, 100, 150, *([170] * 8), *range(160, 40, -10)))]


def document(frame):
    layout = frame.layout
    x, y, width = layout.card
    screen_top, screen_width = layout.screen
    title = "".join(
        f"<span>{escape(before)}<em>{escape(accent)}</em>{escape(after)}</span>"
        for before, accent, after in frame.title_parts
    )
    screen = crop(frame, FULL, ((WIDTH - screen_width) // 2, screen_top), screen_width, "screen", frame.source.stem)
    excerpt = crop(frame, frame.box, (x, y), width, "excerpt", frame.pull)
    note = "<br>".join(map(escape, frame.note.splitlines()))
    nx, ny = layout.note_at
    a, b, c, d = (f"{x} {y}" for x, y in layout.arrow)
    e, f = (f"{x:.2f} {y:.2f}" for x, y in arrowhead(layout.arrow))
    rules = "".join(f'<path d="M 0 {y} H {WIDTH}" opacity="{alpha / 255:.3f}"/>' for y, alpha in ruling())
    return f'''<!doctype html><html lang="{frame.lang}"><head><meta charset="utf-8">
    <style>
      * {{ box-sizing: border-box; }}
      html, body {{ margin: 0; width: {WIDTH}px; height: {HEIGHT}px; overflow: hidden; }}
      body {{ position: relative; color: {INK}; background: {PAPER}; }}
      h1 {{ position: absolute; left: {TITLE_X}px; top: {TITLE_Y}px; margin: 0;
            font: 600 {TITLE_SIZE}px/{TITLE_LEADING}px ui-serif, 'New York', Georgia, serif;
            letter-spacing: -.026em; }}
      h1 span {{ display: block; white-space: nowrap; }}
      em {{ color: {PETROL}; font-style: normal; }}
      .crop, .window, .crop img, svg {{ position: absolute; }}
      .window {{ inset: 0; overflow: hidden; border-radius: inherit; }}
      .crop img {{ display: block; height: auto; }}
      .screen {{ border-radius: 51px; box-shadow: 0 0 0 2px #32281616, 0 13px 36px #32281619; }}
      .excerpt {{ border-radius: 25px; transform: rotate({layout.tilt}deg);
                  box-shadow: 0 0 0 2px #32281623, 0 13px 18px #3228161a, 0 23px 36px #32281622; }}
      .note {{ position: absolute; left: {nx}px; top: {ny - 5}px; margin: 0; color: {CORAL};
               font: 700 {NOTE_SIZE}px/{NOTE_LEADING}px 'Bradley Hand', Noteworthy, 'Apple Chancery', cursive;
               transform: rotate(-3deg); }}
      svg {{ inset: 0; fill: none; }}
    </style></head><body>
      <svg width="{WIDTH}" height="{HEIGHT}" aria-hidden="true" stroke="{RULE}" stroke-width="2">
        {rules}<path d="M 65 569 V {HEIGHT}" opacity=".72"/>
      </svg>
      <h1>{title}</h1>{excerpt}{screen}
      <p class="note">{note}</p>
      <svg width="{WIDTH}" height="{HEIGHT}" aria-hidden="true"
           stroke="{CORAL}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M {a} C {b}, {c}, {d} M {e} L {d} L {f}"/>
      </svg>
    </body></html>'''


@lru_cache(maxsize=4)
def font(kind):
    if kind == "title":
        path = FONTS / "NewYork.ttf"
        if path.is_file():
            face = ImageFont.truetype(str(path), TITLE_SIZE)
            face.set_variation_by_axes([TITLE_SIZE, 600, 0])
            return face
        return ImageFont.truetype(str(FONTS / "Supplemental" / "Georgia Bold.ttf"), TITLE_SIZE)
    path = FONTS / "Supplemental" / "Bradley Hand Bold.ttf"
    return ImageFont.truetype(str(path if path.is_file() else FONTS / "Noteworthy.ttc"), NOTE_SIZE)


@lru_cache(maxsize=16)
def rounded_mask(width, height, radius):
    mask = Image.new("L", (2 * width, 2 * height))
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, 2 * width - 1, 2 * height - 1), 2 * radius, fill=255)
    return mask.resize((width, height), Image.Resampling.LANCZOS)


def paste_card(canvas, source, box, placement, radius, tilt, shadow):
    x, y, width = placement
    pixels = source.crop(box)
    height = round(width * pixels.height / pixels.width)
    pixels = pixels.resize((width, height), Image.Resampling.LANCZOS)
    mask = rounded_mask(width, height, radius)
    edge = 2
    surface = Image.new("RGBA", (width + 2 * edge, height + 2 * edge), RULE)
    surface.putalpha(rounded_mask(*surface.size, radius + edge))
    surface.paste(pixels, (edge, edge), mask)
    if tilt:
        surface = surface.rotate(-tilt, resample=Image.Resampling.BICUBIC, expand=True)
    left = x - (surface.width - width) // 2
    top = y - (surface.height - height) // 2
    opacity, blur, drop = shadow
    pad = blur * 3
    shadow_mask = Image.new("L", (surface.width + 2 * pad, surface.height + 2 * pad))
    shadow_mask.paste(surface.getchannel("A"), (pad, pad))
    shadow_mask = shadow_mask.filter(ImageFilter.GaussianBlur(blur)).point(lambda alpha: alpha * opacity // 255)
    canvas.paste("#322816", (left - pad, top - pad + drop, left - pad + shadow_mask.width,
                             top - pad + drop + shadow_mask.height), shadow_mask)
    canvas.paste(surface, (left, top), surface)


def draw_title(canvas, frame):
    draw = ImageDraw.Draw(canvas)
    text_font = font("title")
    tracking = -0.026 * TITLE_SIZE
    for row, parts in enumerate(frame.title_parts):
        baseline = TITLE_Y + 113 + row * TITLE_LEADING
        x = TITLE_X
        line = "".join(parts)
        colors = [INK] * len(parts[0]) + [PETROL] * len(parts[1]) + [INK] * len(parts[2])
        for i, (char, color) in enumerate(zip(line, colors)):
            draw.text((round(x), baseline), char, font=text_font, fill=color, anchor="ls")
            pair = line[i:i + 2]
            advance = text_font.getlength(pair) - text_font.getlength(pair[1:])
            x += advance + tracking
        if x > WIDTH - 75:
            raise ValueError(f"Heading exceeds the margin for {frame.lang}/{frame.source.name}")


def draw_annotation(canvas, frame):
    text_font = font("note")
    lines = frame.note.splitlines()
    width = math.ceil(max(text_font.getlength(line) for line in lines))
    text = Image.new("RGBA", (width + 28, len(lines) * NOTE_LEADING + 30))
    pen = ImageDraw.Draw(text)
    for row, line in enumerate(lines):
        pen.text((12, 10 + row * NOTE_LEADING), line, font=text_font, fill=CORAL, anchor="lt")
    tilted = text.rotate(3, resample=Image.Resampling.BICUBIC, expand=True)
    x, y = frame.layout.note_at
    canvas.paste(tilted, (x - 12 - (tilted.width - text.width) // 2,
                         y - 10 - (tilted.height - text.height) // 2), tilted)

    arrow = frame.layout.arrow
    curve = []
    for index in range(41):
        t = index / 40
        weights = ((1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3)
        curve.append(tuple(sum(weight * axis for weight, axis in zip(weights, axes)) for axes in zip(*arrow)))
    head_left, head_right = arrowhead(arrow)
    paths = (curve, [head_left, arrow[-1], head_right])
    # Draw the strokes at 2× so the handwritten curves retain smooth edges.
    marks = Image.new("RGBA", (WIDTH * 2, HEIGHT * 2))
    pen = ImageDraw.Draw(marks)
    for path in paths:
        points = [(round(x * 2), round(y * 2)) for x, y in path]
        pen.line(points, fill=CORAL, width=11, joint="curve")
        for x, y in (points[0], points[-1]):
            pen.ellipse((x - 5, y - 5, x + 5, y + 5), fill=CORAL)
    marks = marks.resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
    canvas.paste(marks, (0, 0), marks)


def render_local(frame, target):
    canvas = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
    ruled = Image.new("RGBA", canvas.size)
    pen = ImageDraw.Draw(ruled)
    for y, alpha in ruling():
        pen.line((0, y, WIDTH, y), fill=RULE + f"{alpha:02x}", width=2)
    pen.line((65, 569, 65, HEIGHT), fill=RULE + "B8", width=2)
    canvas.paste(ruled, (0, 0), ruled)

    top, width = frame.layout.screen
    with Image.open(frame.source) as source:
        paste_card(canvas, source, frame.box, frame.layout.card, 25, frame.layout.tilt, (50, 24, 19))
        # Keep the complete screen clear of the excerpt's shadow.
        paste_card(canvas, source, FULL, ((WIDTH - width) // 2, top, width), 51, 0, (27, 24, 13))
    draw_title(canvas, frame)
    draw_annotation(canvas, frame)
    canvas.save(target, optimize=True)


def overview(screens, target):
    thumb_width = 196
    thumb_height = round(HEIGHT * thumb_width / WIDTH)
    margin, gutter, row_gap, label_width = 22, 12, 20, 39
    columns = len(screens[LANGUAGES[0]])
    size = (2 * margin + label_width + columns * thumb_width + (columns - 1) * gutter,
            2 * margin + len(LANGUAGES) * thumb_height + row_gap)
    sheet = Image.new("RGB", size, "#ECE7DD")
    pen = ImageDraw.Draw(sheet)
    label = ImageFont.truetype(str(FONTS / "Supplemental" / "Georgia Bold.ttf"), 18)
    for row, lang in enumerate(LANGUAGES):
        y = margin + row * (thumb_height + row_gap)
        pen.text((margin, y + 5), lang.upper(), font=label, fill=INK)
        for column, path in enumerate(screens[lang]):
            x = margin + label_width + column * (thumb_width + gutter)
            with Image.open(path) as image:
                thumb = image.convert("RGB").resize((thumb_width, thumb_height), Image.Resampling.LANCZOS)
            sheet.paste(thumb, (x, y))
    sheet.save(target, quality=93, subsampling=0, optimize=True)


def main(chrome_available=True):
    frames = read_frames()
    with TemporaryDirectory(prefix=".render3-", dir=HERE) as temp:
        scratch = Path(temp)
        outputs = {lang: [] for lang in LANGUAGES}
        for lang, localized in frames.items():
            for number, frame in enumerate(localized, 1):
                stem = f"{lang}-{number:02}"
                target = scratch / f"{stem}.png"
                if chrome_available:
                    page = scratch / f"{stem}.html"
                    page.write_text(document(frame), encoding="utf-8")
                    try:
                        render_chrome(page, target, scratch)
                    except (OSError, RuntimeError, subprocess.TimeoutExpired) as error:
                        print(f"{error}\nRendering the entire set locally with Pillow.", file=sys.stderr)
                        chrome_available = False
                        for previous_lang, previous in outputs.items():
                            for prior_frame, prior_path in zip(frames[previous_lang], previous):
                                render_local(prior_frame, prior_path)
                if not chrome_available:
                    render_local(frame, target)
                outputs[lang].append(target)
        preview = scratch / "onizleme.jpg"
        overview(outputs, preview)
        for lang, paths in outputs.items():
            folder = HERE / "out" / lang
            folder.mkdir(parents=True, exist_ok=True)
            for number, path in enumerate(paths, 1):
                target = folder / f"{number:02}.png"
                path.replace(target)
                print(target.relative_to(HERE))
        preview.replace(HERE / preview.name)
        print(preview.name)


if __name__ == "__main__":
    main()
