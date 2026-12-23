#!/usr/bin/env python3
"""The wall page (docs/yasal/site/wall, and its Turkish twin tr/duvar): one line of the wall at a time, to play with (K-1553).

The sentences are the app's (data/wall/lines.json, the retired ones left out, as the server does), two labels are the app's
(data/copy/en.json, tr.json), the page's few other words are data/copy/web/wall.json, and the App Store id is eas.json's.
Plain HTML that GitHub Pages copies as it is.

    python3 tools/wall_page/build.py           # write
    python3 tools/wall_page/build.py --check   # exit 1 if a written page is not what the data gives

apps/mobile/src/__tests__/wall-page.test.ts checks in CI that the pages carry the sentences as they are.
"""
import html
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SITE = ROOT / "docs/yasal/site"
sys.path.insert(0, str(ROOT / "tools"))
import site_head  # noqa: E402
from site_index import site_address  # noqa: E402


def e(text):
    return html.escape(text, quote=True)


def read_json(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def look_up(tree, key):
    for part in key.split("."):
        tree = tree[part]
    return tree


def choices(language):
    """What can be dealt or chosen, in the shape the app gets from the server (WallChoices)."""
    lines = read_json("data/wall/lines.json")
    live = {kind: [entry for entry in lines[kind] if not entry.get("retired")] for kind in ("patterns", "words")}
    return {
        "patterns": [{"id": p["id"], "text": p[language], "takesWord": "{word}" in p["en"].lower()} for p in live["patterns"]],
        "words": [{"id": w["id"], "text": w[language]} for w in live["words"]],
    }


def page(language, words, other_language, other, app, store_url):
    up = "../" * words["path"].count("/")
    data = {"lang": language, **choices(language), "strings": {key: words[key] for key in ("copied", "copyFailed")}}
    inline = json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")
    front = site_head.share_words(language)
    without_script = next(p["text"] for p in data["patterns"] if not p["takesWord"])
    return f"""<!DOCTYPE html>
<!-- Built by tools/wall_page/build.py from data/wall/lines.json and data/copy; do not edit by hand. -->
<html lang="{language}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
{site_head.head(site_address(), language, words, {**other, 'lang': other_language}, up)}
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="#F7F5F0" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#17191B" media="(prefers-color-scheme: dark)">
  <link rel="stylesheet" href="{up}assets/wall/style.css">
</head>
<body>
<main class="wall" itemscope itemtype="https://schema.org/WebApplication">
{site_head.facts(site_address(), language, words, "WebApplication", words["title"], "Any", "EntertainmentApplication")}
  <h1>{e(words['title'])}</h1>

  <div class="wall-note" id="wall-note">
    <p id="wall-line" aria-live="polite" aria-atomic="true"><noscript>{e(without_script)}</noscript></p>
  </div>

  <div id="wall-controls" hidden>
    <div class="wall-pair">
      <button type="button" id="wall-another">{e(app['another'])}</button>
      <button type="button" id="wall-copy" class="wall-primary">{e(words['copy'])}</button>
    </div>
    <p class="wall-status" id="wall-status" role="status"></p>
    <details id="wall-choose">
      <summary>{e(app['choose'])}</summary>
      <fieldset id="wall-words"><legend>{e(words['word'])}</legend></fieldset>
      <fieldset id="wall-patterns"><legend>{e(words['sentence'])}</legend></fieldset>
    </details>
  </div>

  <div class="wall-about">
    <p>{e(words['about'])} {e(words['honest'])}</p>
    <p><a href="{e(store_url)}">{e(words['store'])}</a></p>
  </div>

  <footer>
    <a href="{up}{front['path']}">{e(front['brand'])}</a>
    <a href="{up}privacy/">{e(words['privacy'])}</a>
    <a href="{up}{other['path']}" hreflang="{other_language}" lang="{other_language}">{e(other['switchLanguage'])}</a>
  </footer>
</main>
<script id="wall-data" type="application/json">{inline}</script>
<script src="{up}assets/wall/sentence.js"></script>
<script src="{up}assets/wall/page.js"></script>
</body>
</html>
"""


def outputs():
    web = read_json("data/copy/web/wall.json")
    app_id = read_json("apps/mobile/eas.json")["submit"]["production"]["ios"]["ascAppId"]
    store_url = f"https://apps.apple.com/app/id{app_id}"
    files = {}
    for language, other in (("en", "tr"), ("tr", "en")):
        copy = read_json(f"data/copy/{language}.json")
        app = {name: look_up(copy, key) for name, key in web["appKeys"].items()}
        files[SITE / web[language]["path"] / "index.html"] = page(language, web[language], other, web[other], app, store_url)
    return files


def main():
    check = "--check" in sys.argv[1:]
    stale = []
    for path, text in outputs().items():
        if check:
            if not path.exists() or path.read_text(encoding="utf-8") != text:
                stale.append(str(path.relative_to(ROOT)))
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding="utf-8")
            print("wrote", path.relative_to(ROOT))
    if stale:
        print("not what the data gives (run tools/wall_page/build.py):", *stale, sep="\n  ")
        sys.exit(1)
    if check:
        print("wall page: up to date")


if __name__ == "__main__":
    main()
