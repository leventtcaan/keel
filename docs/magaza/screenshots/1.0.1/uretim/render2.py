"""Render the first three English App Store frames in the three round-two directions.

Run with python3 render2.py. Chrome renders the HTML at 1320 × 2868.
Pillow assembles the labeled overview after the nine screenshots are rendered.
"""

import json
import os
import subprocess
from dataclasses import dataclass
from html import escape
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image, ImageDraw, ImageFont


HERE = Path(__file__).resolve().parent
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
WIDTH, HEIGHT = 1320, 2868
DIRECTIONS = {"D": "Kenar notu", "E": "Hafta şeridi panorama", "F": "Sakin büyük ekran"}


@dataclass(frozen=True)
class Frame:
    source: Path
    title: tuple[str, str]


def read_frames():
    manifest = json.loads((HERE / "frames.json").read_text(encoding="utf-8"))
    return [
        Frame(HERE / "raw" / "en" / entry["shot"], tuple(line.lower() for line in entry["en"]))
        for entry in manifest["frames"][:3]
    ]


def heading(frame, accent=""):
    lines = [
        " ".join(f"<em>{escape(word)}</em>" if word == accent else escape(word) for word in line.split())
        for line in frame.title
    ]
    return f'<h1><span>{lines[0]}</span><span>{lines[1]}</span></h1>'


def crop(frame, source, at, width, style, alt):
    """Place a rectangular window over the unchanged simulator image."""
    left, top, right, bottom = source
    x, y = at
    scale = width / (right - left)
    height = (bottom - top) * scale
    return f'''
      <div class="crop {style}" style="left:{x}px;top:{y}px;width:{width}px;height:{height:.4f}px">
        <div class="window">
          <img src="{frame.source.as_uri()}" alt="{escape(alt, quote=True)}"
               style="width:{WIDTH * scale:.4f}px;left:{-left * scale:.4f}px;top:{-top * scale:.4f}px">
        </div>
      </div>'''


def handwritten(note, x, y, angle=0):
    lines = "<br>".join(escape(line) for line in note.splitlines())
    return f'<p class="hand" style="left:{x}px;top:{y}px;--tilt:{angle}deg">{lines}</p>'


# Native screenshot coordinates. The weekly view has two independently placed excerpts.
WEEK = (0, 0, 1320, 1222)
TODAY = (49, 2100, 1271, 2595)
DETAIL = (0, 189, 1320, 2330)
SET = (0, 195, 1320, 2868)
CONTEXT_ALT = (
    "weekly view with the week path and the new calorie target",
    "calorie target detail with the trend, change and reason",
    "active leg press set with weight and rep controls",
)


def margin_note(frame, index):
    excerpts = (
        ((81, 824, 993, 1151), (117, 631), 1093, "new calorie target and next call"),
        ((727, 1430, 1289, 1572), (159, 690), 1080, "calorie target change from 2,050 to 1,800 kcal"),
        ((48, 520, 1063, 860), (112, 646), 1091, "leg press set and its prescribed weight and reps"),
    )
    notes = (
        ("next call\nthursday", 843, 1045, -6),
        ("250 kcal a day less", 138, 1055, -4),
        ("set one is ready", 761, 1045, -5),
    )
    arrows = (
        "M 808 1130 C 735 1173 659 1123 688 1054 M 654 1075 Q 676 1061 688 1053 L 705 1088",
        "M 641 1117 C 768 1131 864 1080 854 983 M 832 1015 Q 848 993 854 983 L 881 1005",
        "M 749 1120 C 658 1150 573 1097 625 1031 M 586 1056 Q 614 1041 625 1031 L 636 1066",
    )
    focus_box = (
        "M 91 679 Q 85 651 95 629 L 175 625 M 1170 1037 Q 1211 1039 1229 1024 L 1233 985",
        "M 129 720 Q 118 695 126 674 L 205 667 M 1188 984 Q 1228 986 1247 970 L 1252 931",
        "M 82 674 Q 73 651 87 633 L 153 629 M 1155 1020 Q 1193 1026 1216 1012 L 1223 969",
    )
    source, at, width, alt = excerpts[index]
    excerpt = crop(frame, source, at, width, "excerpt", alt)
    context_source = (WEEK, DETAIL, SET)[index]
    context = crop(frame, context_source, (139, 1294), 1042, "page-shot", CONTEXT_ALT[index])
    if index == 0:
        context += crop(frame, TODAY, (165, 2329), 990, "page-shot today-shot", "today’s lower body workout")
    return f'''
      <div class="margin-ruling"></div>{heading(frame)}
      {context}{excerpt}{handwritten(*notes[index])}
      <canvas class="marks" width="{WIDTH}" height="{HEIGHT}" aria-hidden="true"></canvas>
      <script>
        const pen = document.querySelector('canvas').getContext('2d');
        pen.strokeStyle = '#CF6647';
        pen.lineWidth = 6; pen.lineCap = 'round'; pen.lineJoin = 'round';
        pen.stroke(new Path2D({json.dumps(arrows[index])}));
        pen.lineWidth = 4; pen.globalAlpha = .72;
        pen.stroke(new Path2D({json.dumps(focus_box[index])}));
      </script>'''


def week_panorama(frame, index):
    context_source = (WEEK, DETAIL, SET)[index]
    context = crop(frame, context_source, (102, 956), 1116, "page-shot", CONTEXT_ALT[index])
    if index == 0:
        context += crop(frame, TODAY, (132, 2050), 1056, "page-shot today-shot", "today’s lower body workout")
    return f'''
      {heading(frame)}
      <canvas class="week-path" width="{WIDTH}" height="{HEIGHT}" aria-hidden="true"></canvas>
      {context}
      <script>
        const pen = document.querySelector('canvas').getContext('2d');
        // One path in panorama coordinates, with a different viewport for each frame.
        pen.translate(-{index * WIDTH}, 0);
        pen.strokeStyle = '#78958b';
        pen.lineWidth = 8; pen.lineCap = 'round'; pen.lineJoin = 'round';
        pen.stroke(new Path2D(`M 116 719 C 199 720 242 715 340 715
          S 748 701 944 726 S 1371 749 1516 741 S 1834 689 1968 685
          S 2221 673 2368 684 S 2736 694 2926 719`));
        pen.strokeStyle = '#b8afa3';
        pen.stroke(new Path2D(`M 2926 719 C 3098 735 3373 751 3560 744
          S 3734 732 3840 735`));

        const petrol = '#1F6B73', coral = '#CF6647', paper = '#F7F5F0';
        function ring(x, y, radius, fill, stroke, weight) {{
          pen.beginPath(); pen.arc(x, y, radius, 0, Math.PI * 2);
          pen.fillStyle = fill; pen.fill();
          if (stroke) {{ pen.strokeStyle = stroke; pen.lineWidth = weight; pen.stroke(); }}
        }}
        for (const [x,y] of [[340,715], [944,726], [1968,685]]) {{
          ring(x, y, 54, paper);
          ring(x, y, 43, petrol);
          pen.strokeStyle = paper; pen.lineWidth = 7;
          pen.beginPath(); pen.moveTo(x-18,y); pen.lineTo(x-6,y+13);
          pen.lineTo(x+19,y-15); pen.stroke();
        }}
        for (const [x,y,color] of [[1516,741,petrol], [2368,684,petrol], [3560,744,'#9e9285']]) {{
          ring(x, y, 22, paper);
          ring(x, y, 12, color);
        }}
        ring(2926,719,67,paper);
        ring(2926,719,53,paper,coral,7);
        ring(2926,719,39,'#f3e7db',coral,2.5);
      </script>'''


def large_screen(frame, index):
    words = ("call", "reason", "next")
    notes = ("new calorie target", "the change and why", "weight and reps")
    coords = ((0, 192, 1320, 1222), (0, 198, 1320, 2332), (0, 502, 1320, 2754))
    context = crop(frame, coords[index], (24, 698), 1272, "large-shot", CONTEXT_ALT[index])
    if index == 0:
        context += crop(frame, (0, 1391, 1320, 2868), (24, 1734), 1272, "large-shot", "food log and today’s workout")
    return heading(frame, words[index]) + handwritten(notes[index], 0, 493, -3) + context


STYLES = {"D": margin_note, "E": week_panorama, "F": large_screen}

CSS = """
  :root {
    --paper: #F7F5F0; --ink: #24221F; --petrol: #1F6B73; --coral: #CF6647;
    --coral-ink: #A54C35; --sage: #E8F0EA; --sand: #F1ECE3;
    --serif: ui-serif, 'New York', Georgia, serif;
    --hand: 'Bradley Hand', Noteworthy, 'Apple Chancery', cursive;
  }
  *, *::before, *::after { box-sizing: border-box; }
  html, body { margin: 0; width: 1320px; height: 2868px; overflow: hidden; }
  body { position: relative; color: var(--ink); background: var(--paper); }
  h1 { position: absolute; margin: 0; z-index: 1; font: 600 134px/.99 var(--serif);
       letter-spacing: -.035em; }
  h1 > span { display: block; white-space: nowrap; }
  .crop, .window, .crop img, canvas, .margin-ruling { position: absolute; }
  .crop { isolation: isolate; }
  .window { inset: 0; overflow: hidden; border-radius: inherit; }
  .crop img { display: block; height: auto; max-width: none; }
  .hand { position: absolute; z-index: 3; margin: 0; color: var(--coral-ink);
          font: 700 68px/.98 var(--hand); transform: rotate(var(--tilt)); }
  canvas { inset: 0; pointer-events: none; }
  .page-shot { border-radius: 51px; box-shadow: 0 0 0 2px #32281612, 0 18px 46px #32281616; }

  .D { background: linear-gradient(156deg, var(--paper) 50%, #f5f0e7 100%); }
  .D h1 { left: 107px; right: 90px; top: 167px; }
  .margin-ruling { inset: 556px 0 0 0;
    background: linear-gradient(90deg, transparent 62px, #CF664728 62px 65px, transparent 65px),
                repeating-linear-gradient(0deg, transparent 0 95px, #74654d12 96px 98px);
    mask-image: linear-gradient(transparent, #000 110px, #000); }
  .D .excerpt { z-index: 2; transform: rotate(-1.6deg); border-radius: 23px;
    box-shadow: 0 0 0 2px #30271220, 0 17px 13px #3e332017, 0 32px 52px #3e332027; }
  .D.n2 .excerpt { transform: rotate(.8deg); }
  .D.n3 .excerpt { transform: rotate(-1deg); }
  .D .today-shot { border-radius: 35px; }
  .D .marks { z-index: 4; }

  .E { background: linear-gradient(var(--paper) 0 587px, #f0eee3 779px, var(--sage) 1115px, var(--sand) 100%); }
  .E h1 { left: 91px; right: 72px; top: 166px; }
  .E::before { content: ''; position: absolute; inset: 563px 0 0;
    background: repeating-linear-gradient(0deg, transparent 0 106px, #3f685517 107px 109px);
    mask-image: linear-gradient(transparent, #000 135px, #000 500px, #0003 100%); }
  .E .page-shot { border-radius: 48px; }
  .E .today-shot { border-radius: 34px; }

  .F { background: linear-gradient(var(--paper) 0 585px, #f2eee5 100%); }
  .F h1 { left: 45px; right: 45px; top: 153px; text-align: center; font-size: 140px; }
  .F h1 em { color: var(--petrol); font-style: normal; display: inline-block; position: relative; }
  .F h1 em::after { content: ''; position: absolute; z-index: -1; inset: auto -2% 7% -2%; height: 20px;
    transform: rotate(-1.7deg); background: #CF664745;
    clip-path: polygon(0% 47%, 8% 21%, 51% 12%, 96% 0%, 100% 21%, 97% 70%, 55% 83%, 1% 100%); }
  .F .hand { width: 100%; text-align: center; font-size: 59px; }
  .F .large-shot { border-radius: 24px; box-shadow: 0 0 0 2px #32281613; }
"""


def document(direction, frame, index):
    content = STYLES[direction](frame, index)
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8">
      <title>{escape(' '.join(frame.title))}</title><style>{CSS}</style></head>
      <body class="{direction} n{index + 1}">{content}</body></html>'''


def render_chrome(page, target, scratch):
    env = {**os.environ, "TMPDIR": str(scratch) + "/", "CHROME_LOG_FILE": str(scratch / "chrome.log")}
    command = [
        CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars",
        "--no-first-run", "--no-default-browser-check", "--disable-breakpad",
        "--disable-crash-reporter", "--disable-background-networking",
        "--disable-component-update", "--force-device-scale-factor=1",
        f"--user-data-dir={scratch / 'chrome-profile'}", f"--window-size={WIDTH},{HEIGHT}",
        f"--screenshot={target}", page.as_uri(),
    ]
    result = subprocess.run(command, env=env, capture_output=True, text=True, timeout=45)
    if result.returncode or not target.is_file():
        raise RuntimeError(f"Chrome failed on {page.name} (status {result.returncode}): {result.stderr.strip()}")
    with Image.open(target) as image:
        if image.size != (WIDTH, HEIGHT):
            raise RuntimeError(f"Unexpected screenshot size {image.size} for {target.name}")


def overview(screens):
    thumb_width = 372
    thumb_height = round(HEIGHT * thumb_width / WIDTH)
    margin, gutter, caption_height = 34, 16, 75
    sheet = Image.new(
        "RGB",
        (margin * 2 + thumb_width * 3 + gutter * 2, margin * 2 + (thumb_height + caption_height) * 3),
        "#F1ECE3",
    )
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Georgia.ttf", 27)
    for row, (direction, name) in enumerate(DIRECTIONS.items()):
        gap = 0 if direction == "E" else gutter
        start_x = (sheet.width - 3 * thumb_width - 2 * gap) // 2
        y = margin + row * (thumb_height + caption_height)
        for column, path in enumerate(screens[direction]):
            with Image.open(path) as image:
                thumbnail = image.convert("RGB").resize((thumb_width, thumb_height), Image.Resampling.LANCZOS)
            sheet.paste(thumbnail, (start_x + column * (thumb_width + gap), y))
        draw.text((sheet.width // 2, y + thumb_height + 34), name.lower(), font=font, fill="#24221F", anchor="mm")
    sheet.save(HERE / "tur2.jpg", quality=93, subsampling=0, optimize=True)


def main():
    frames = read_frames()
    screens = {}
    with TemporaryDirectory(prefix=".render2-", dir=HERE) as temporary:
        scratch = Path(temporary)
        for direction in DIRECTIONS:
            folder = HERE / f"yon-{direction}"
            folder.mkdir(exist_ok=True)
            screens[direction] = []
            for index, frame in enumerate(frames):
                stem = f"{index + 1:02}"
                page = scratch / f"{direction}-{stem}.html"
                page.write_text(document(direction, frame, index), encoding="utf-8")
                rendered = scratch / f"{direction}-{stem}.png"
                render_chrome(page, rendered, scratch)
                target = folder / f"{stem}.png"
                rendered.replace(target)
                screens[direction].append(target)
                print(target.relative_to(HERE), flush=True)
    overview(screens)
    print("tur2.jpg")


if __name__ == "__main__":
    main()
