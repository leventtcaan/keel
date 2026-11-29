"""Round 4 App Store set: 80% phone bleeding off the bottom, one lifted part, 7 frames x 3 locales.

The coach entry never shows: each phone's visible rows end above it (asserted below).
Raw screens are only cropped and scaled, never altered.
"""
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

sys.dont_write_bytecode = True
from render2 import HERE, HEIGHT, WIDTH
from render3 import (CORAL, FONTS, INK, PAPER, PETROL, TITLE_LEADING, TITLE_SIZE, TITLE_X, TITLE_Y,
                     arrowhead, font, paste_card, ruling, RULE)

LOCALES = ("en-us", "en-gb", "tr")
PHONE_W = round(WIDTH * 0.8)          # 1056
PHONE_X = (WIDTH - PHONE_W) // 2
SCALE = PHONE_W / WIDTH
NOTE = 60

TITLES = {
    "en": [("Not more data.", "A weekly decision.", "decision"), ("Your next set,", "already decided", "decided"),
           ("Today's food,", "in one glance", "glance"), ("Log a meal", "in one tap", "tap"),
           ("Sometimes the plan", "stays as it is", "stays"), ("Watch every lift", "climb", "climb"),
           ("One call a week,", "from what you log", "call")],
    "tr": [("Daha çok veri değil.", "Haftalık bir karar.", "karar"), ("Sıradaki setin", "çoktan belli", "belli"),
           ("Bugünün yemeği,", "tek bakışta", "bakışta"), ("Türk yemekleri,", "ev ölçüleri", "ev ölçüleri"),
           ("Bazen plan", "olduğu gibi kalır", "kalır"), ("Her hareketin", "yükselişini gör", "yükselişini"),
           ("Haftada bir karar,", "kaydettiklerinden", "karar")],
}
LABEL = {"en": "Next Call · training & nutrition", "tr": "Next Call · antrenman ve beslenme"}

# per frame: shot (phone), coach cut row (native; None = no coach on that screen), phone top, lift box, lift placement
# lift placement = (x, y, width, tilt)
def frames(loc):
    tr = loc == "tr"
    p6 = {"en-us": 1432, "en-gb": 1464, "tr": 916}[loc]   # row of the best-set line
    return [
        dict(shot="01-call-detail.png", cut=2305, T=1030, box=(30, 1290, 1290, 2102), lift=(110, 480, 1100, -1.0)),
        dict(shot="02b-set-after.png", cut=None, T=740, box=(36, 1728, 1284, 1974), lift=(110, 560, 1100, 0.9)),
        dict(shot="03-food.png", cut=1385, T=1766, box=(48, 720, 1272, 1345), lift=(70, 1250, 1180, -0.8)),
        dict(shot="04-search.png" if tr else "04-meal-sheet.png", cut=None, T=740,
             box=(48, 1262, 1272, 1792) if tr else (48, 790, 1272, 1062), lift=(110, 520, 1100, -0.9)),
        dict(shot="05-nochange.png", cut=1335, T=1802, box=(36, 500, 1284, 1218), lift=(80, 1280, 1160, 0.8)),
        dict(shot="06-progress-strength.png", cut=None, T=1330,
             box=(48, p6 - 190, 1272, p6 + 790), lift=(150, 560, 1000, -0.8)),
        dict(shot="07-this-week.png", cut=1745, T=1475, box=(48, 1200, 1272, 1432), lift=(110, 1250, 1100, -0.9)),
    ]

NOTES = {  # frame index -> locale group -> (text lines, position, arrow control pts relative start->end)
    5: {"en": ("move by\nmove", (780, 318), ((760, 360), (700, 430), (730, 500), (790, 560))),
        "tr": ("hareket\nhareket", (1010, 318), ((990, 380), (940, 450), (960, 510), (1010, 565)))},
    6: {"en": ("how many weigh-ins\nit still needs", (230, 1040), ((560, 1130), (700, 1150), (760, 1220), (700, 1290))),
        "tr": ("kaç tartı daha\ngerekli", (230, 1040), ((500, 1130), (640, 1150), (700, 1220), (640, 1290)))},
}


def draw_title(canvas, lines, petrol, size=TITLE_SIZE):
    draw = ImageDraw.Draw(canvas)
    face = font("title")
    if size != TITLE_SIZE:
        face = face.font_variant(size=size)
        face.set_variation_by_axes([size, 600, 0])
    tracking = -0.026 * size
    for row, line in enumerate(lines):
        start = line.rfind(petrol) if row == 1 or petrol in line else -1
        if petrol not in line:
            start = -1
        else:
            start = line.rfind(petrol)
        baseline = TITLE_Y + 113 + row * TITLE_LEADING
        x = TITLE_X
        for i, ch in enumerate(line):
            color = PETROL if start >= 0 and start <= i < start + len(petrol) else INK
            draw.text((round(x), baseline), ch, font=face, fill=color, anchor="ls")
            pair = line[i:i + 2]
            x += face.getlength(pair) - face.getlength(pair[1:]) + tracking
        if x > WIDTH - 60:
            return False
    return True


def draw_note(canvas, text, at, arrow):
    face = font("note").font_variant(size=NOTE)
    lines = text.splitlines()
    w = math.ceil(max(face.getlength(l) for l in lines))
    img = Image.new("RGBA", (w + 28, len(lines) * NOTE + 30))
    pen = ImageDraw.Draw(img)
    for r, l in enumerate(lines):
        pen.text((12, 10 + r * NOTE), l, font=face, fill=CORAL, anchor="lt")
    t = img.rotate(3, resample=Image.Resampling.BICUBIC, expand=True)
    canvas.paste(t, (at[0] - 12, at[1] - 10), t)
    curve = []
    for k in range(41):
        u = k / 40
        wts = ((1 - u) ** 3, 3 * (1 - u) ** 2 * u, 3 * (1 - u) * u ** 2, u ** 3)
        curve.append(tuple(sum(a * b for a, b in zip(wts, ax)) for ax in zip(*arrow)))
    hl, hr = arrowhead(arrow)
    marks = Image.new("RGBA", (WIDTH * 2, HEIGHT * 2))
    pen = ImageDraw.Draw(marks)
    for path in (curve, [hl, arrow[-1], hr]):
        pts = [(round(x * 2), round(y * 2)) for x, y in path]
        pen.line(pts, fill=CORAL, width=11, joint="curve")
        for x, y in (pts[0], pts[-1]):
            pen.ellipse((x - 5, y - 5, x + 5, y + 5), fill=CORAL)
    marks = marks.resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
    canvas.paste(marks, (0, 0), marks)


def render(loc, idx):
    lang = "tr" if loc == "tr" else "en"
    cfg = frames(loc)[idx]
    canvas = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
    ruled = Image.new("RGBA", canvas.size)
    pen = ImageDraw.Draw(ruled)
    for y, alpha in ruling():
        pen.line((0, y, WIDTH, y), fill=RULE + f"{alpha:02x}", width=2)
    pen.line((65, 569, 65, HEIGHT), fill=RULE + "B8", width=2)
    canvas.paste(ruled, (0, 0), ruled)

    if cfg["cut"] is not None:   # coach entry must lie below the last visible source row
        visible = (HEIGHT - cfg["T"]) / SCALE
        assert visible < cfg["cut"], (loc, idx, visible, cfg["cut"])
    src = Image.open(HERE / "raw" / loc / cfg["shot"]).convert("RGB")
    full = (0, 0, WIDTH, HEIGHT)
    x, y, w, tilt = cfg["lift"]
    paste_card(canvas, src, full, (PHONE_X, cfg["T"], PHONE_W), 45, 0, (27, 24, 13))
    paste_card(canvas, src, cfg["box"], (x, y, w), 25, tilt, (50, 24, 19))
    first, second, petrol = TITLES[lang][idx]
    size = TITLE_SIZE
    while not draw_title(canvas.copy(), (first, second), petrol, size):
        size -= 4
    draw_title(canvas, (first, second), petrol, size)
    if idx == 0:
        d = ImageDraw.Draw(canvas)
        lab = ImageFont.truetype(str(FONTS / "HelveticaNeue.ttc"), 40, index=1)
        d.text((TITLE_X + 4, 100), LABEL[lang], font=lab, fill=PETROL, anchor="ls")
    if idx in NOTES:
        text, at, arrow = NOTES[idx][lang]
        draw_note(canvas, text, at, arrow)
    return canvas


def overview(paths, target):
    tw = 196
    th = round(HEIGHT * tw / WIDTH)
    m, g, rg, lw = 22, 12, 20, 70
    size = (2 * m + lw + 7 * tw + 6 * g, 2 * m + 3 * th + 2 * rg)
    sheet = Image.new("RGB", size, "#ECE7DD")
    pen = ImageDraw.Draw(sheet)
    lab = ImageFont.truetype(str(FONTS / "Supplemental" / "Georgia Bold.ttf"), 18)
    for r, loc in enumerate(LOCALES):
        y = m + r * (th + rg)
        pen.text((m, y + 5), loc.upper(), font=lab, fill=INK)
        for c, p in enumerate(paths[loc]):
            im = Image.open(p).convert("RGB").resize((tw, th), Image.Resampling.LANCZOS)
            sheet.paste(im, (m + lw + c * (tw + g), y))
    sheet.save(target, quality=93, subsampling=0, optimize=True)


def main():
    paths = {}
    for loc in LOCALES:
        folder = HERE / "out" / loc
        folder.mkdir(parents=True, exist_ok=True)
        paths[loc] = []
        for i in range(7):
            p = folder / f"{i + 1:02}.png"
            render(loc, i).save(p, optimize=True)
            paths[loc].append(p)
            print(p.relative_to(HERE))
    overview(paths, HERE / "onizleme.jpg")


if __name__ == "__main__":
    main()
