#!/usr/bin/env python3
"""The picture a shared link shows (docs/yasal/site/assets/share/en.jpg, tr.jpg; 1200 × 630), drawn by headless Chrome from
the App Store description's first two sentences and the front page's first screenshot, in the colours of ADR-288. Run by hand when either changes:

    python3 tools/share_image.py [path to Chrome]
"""
import html
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

from site_head import SHARE_SIZE, share_words

ROOT = Path(__file__).resolve().parents[1]
FONT = ROOT / "docs/magaza/marketing/BarlowCondensed_900Black.ttf"
ASSETS = ROOT / "docs/yasal/site/assets"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

PAGE = """<!DOCTYPE html><meta charset="utf-8"><style>
@font-face {{ font-family: Barlow; src: url({font}); }}
* {{ box-sizing: border-box; margin: 0; }}
body {{ width: {width}px; height: {height}px; overflow: hidden; position: relative; background: #E9EAEB; color: #0D0D0E; font-family: system-ui; }}
.words {{ position: absolute; left: 72px; top: 72px; width: 640px; }}
.brand {{ display: flex; align-items: center; gap: 20px; font: 700 38px/1 system-ui; }}
.brand img {{ width: 72px; height: 72px; border-radius: 16px; }}
h1 {{ font: 900 74px/1 Barlow; margin: 44px 0 28px; }}
p {{ font-size: 29px; line-height: 1.4; color: #AD3A05; font-weight: 600; }}
.screen {{ position: absolute; right: 72px; top: 56px; width: 330px; border-radius: 28px; }}
</style><div class="words"><div class="brand"><img src="{icon}">{brand}</div><h1>{headline}</h1><p>{line}</p></div>
<img class="screen" src="{screen}">"""


def main():
    chrome = sys.argv[1] if len(sys.argv) > 1 else CHROME
    width, height = SHARE_SIZE
    for language in ("en", "tr"):
        words = share_words(language)
        first, _, line = json.loads((ROOT / f"data/copy/store.{language}.json").read_text(encoding="utf-8"))["description"].split("\n\n")[0].partition(". ")
        with tempfile.TemporaryDirectory() as folder:
            page, shot = Path(folder) / "page.html", Path(folder) / "shot.png"
            page.write_text(PAGE.format(font=FONT.as_uri(), width=width, height=height, icon=(ASSETS / "share/icon.png").as_uri(), brand=html.escape(words["brand"]),
                                        headline=html.escape(first + "."), line=html.escape(line),
                                        screen=(ASSETS / f"landing/{language}/01.jpg").as_uri()), encoding="utf-8")
            # A taller window, then cut: headless Chrome keeps some of the window's height for itself.
            subprocess.run([chrome, "--headless=new", f"--user-data-dir={folder}/profile", "--hide-scrollbars", "--force-device-scale-factor=1",
                            f"--window-size={width},{height + 200}", f"--screenshot={shot}", page.as_uri()], check=True, capture_output=True)
            Image.open(shot).convert("RGB").crop((0, 0, width, height)).save(ASSETS / f"share/{language}.jpg", quality=86, optimize=True)
            print("wrote", f"docs/yasal/site/assets/share/{language}.jpg")


if __name__ == "__main__":
    main()
