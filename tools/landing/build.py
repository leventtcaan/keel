#!/usr/bin/env python3
"""The site's front page (docs/yasal/site/index.html, and tr/index.html): built from words the repository already holds.

The opening, the features and the subscription text are the App Store description's (data/copy/store.*.json,
found by their section headings); the three calls are the app's own decision texts (data/copy/en.json, tr.json); the contact
address is the legal pages' (_config.yml); only what neither says is in data/copy/web/landing.json. Plain HTML, no script:
GitHub Pages copies it as it is, and anyone (or any assistant) can read it.

    python3 tools/landing/build.py           # write
    python3 tools/landing/build.py --check   # exit 1 if a written file is not what the data gives

apps/mobile/src/__tests__/landing.test.ts checks in CI that the pages carry those words as they are.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "tools/water_or_stall"), str(ROOT / "tools")]
import site_head  # noqa: E402
from build import e, read_json, site_config  # noqa: E402  (the water-or-stall page's helpers)

SITE = ROOT / "docs/yasal/site"


def store_blocks(language):
    """The App Store description's paragraphs: the opening ones, and each section by its heading line."""
    blocks = read_json(ROOT / f"data/copy/store.{language}.json")["description"].split("\n\n")
    sections = {}
    for block in blocks:
        head, _, rest = block.partition("\n")
        if rest and head.isupper():
            sections[head] = rest.split("\n")
    return blocks, sections


def opening(blocks):
    """The first paragraph's two sentences: what the app is (the heading), and what one does with it."""
    first, mark, second = blocks[0].partition(". ")
    if not mark:
        raise SystemExit(f"Not two sentences: {blocks[0]}")
    return first + ".", second


def closing(blocks, heading):
    """The paragraphs after the section with this heading, without the last one (the legal links, which the page has as links)."""
    at = next(i for i, block in enumerate(blocks) if block.startswith(heading + "\n"))
    return blocks[at + 1:-1]


def decision(language, action, rule):
    tree = read_json(ROOT / f"data/copy/{language}.json")["decision"]
    return {"label": tree[action]["label"], **tree[action][rule], "why": tree["rule"][rule]}


def contact_email():
    return re.search(r'^contact_email:\s*"([^"]+)"\s*$', (SITE / "_config.yml").read_text(encoding="utf-8"), re.M).group(1)


def store_url():
    app_id = read_json(ROOT / "apps/mobile/eas.json")["submit"]["production"]["ios"]["ascAppId"]
    return f"https://apps.apple.com/app/id{app_id}"


def fill(text, values):
    out = re.sub(r"\{(\w+)\}", lambda m: str(values[m.group(1)]) if m.group(1) in values else m.group(0), text)
    if re.search(r"\{\w+\}", out):
        raise SystemExit(f"Unfilled placeholder in: {text}")
    return out


def page(language, words, other, web, tool_path):
    url, baseurl = site_config()
    up = "../" * words["path"].count("/")
    blocks, sections = store_blocks(language)
    s = words["storeSections"]
    prices = web["prices"]
    price_values = {"usMonth": prices["us"]["month"], "usYear": prices["us"]["year"], "ukMonth": prices["uk"]["month"],
                    "ukYear": prices["uk"]["year"], "trMonth": prices["tr"]["month"], "trYear": prices["tr"]["year"],
                    "trialWeeks": prices["trialWeeks"]}

    steps = "\n".join(f"      <li><h3>{e(st['title'])}</h3><p>{e(st['body'])}</p></li>" for st in words["week"]["steps"])
    calls = []
    for call in web["calls"]:
        d = decision(language, call["action"], call["rule"])
        calls.append(
            f'      <figure class="nc-call nc-call-{call["tint"]}">\n'
            f'        <p class="nc-call-label">{e(d["label"])}</p>\n'
            f'        <p class="nc-call-title">{e(d["title"])}</p>\n'
            f'        <p>{e(d["body"])}</p>\n'
            f'        <p class="nc-call-why">{e(words["calls"]["why"])}: {e(d["why"])}</p>\n'
            f"      </figure>")
    shots = "\n".join(
        f'      <figure><img itemprop="screenshot" src="{up}assets/landing/{language}/{name}" width="660" height="1434" loading="lazy" '
        f'alt="{e(words["screens"]["alt"][name])}"></figure>' for name in web["screenshots"]["files"])
    features = "\n".join(
        f'    <h3>{e(words["features"]["names"][head])}</h3>\n    <ul>\n'
        + "\n".join(f"      <li>{e(line.lstrip('• '))}</li>" for line in sections[head])
        + "\n    </ul>" for head in s["features"])
    subscription = "\n".join(
        f'    <h3>{e(words["price"]["names"][head])}</h3>\n' + "\n".join(f"    <p>{e(line)}</p>" for line in sections[head])
        for head in s["subscription"])
    terms = "\n".join(f"    <p>{e(line)}</p>" for line in closing(blocks, s["subscription"][-1]))
    title, lede = opening(blocks)
    privacy = "\n".join(f"    <p>{e(line)}</p>" for line in words["privacy"]["lines"])
    email = contact_email()
    support = e(words["support"]["line"]).replace("{email}", f'<a href="mailto:{e(email)}">{e(email)}</a>')

    return f"""<!DOCTYPE html>
<!-- Built by tools/landing/build.py from data/copy and the App Store description; do not edit by hand. -->
<html lang="{language}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
{site_head.head(url + baseurl, language, words, other, up)}
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="#F7F5F0" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#17191B" media="(prefers-color-scheme: dark)">
  <link rel="stylesheet" href="{up}assets/landing/style.css">
</head>
<body>
<main class="nc" itemscope itemtype="https://schema.org/MobileApplication">
{site_head.facts(url + baseurl, language, words, "MobileApplication", words["brand"], "iOS")}
  <nav class="nc-top">
    <a class="nc-brand" href="{up}{words['path']}">{e(words['brand'])}</a>
    <a href="{up}{other['path']}" hreflang="{other['lang']}" lang="{other['lang']}">{e(words['switchLanguage'])}</a>
  </nav>

  <h1>{e(title)}</h1>
  <p class="nc-lede">{e(lede)}</p>
  <div class="nc-actions">
    <a class="nc-cta" itemprop="installUrl" href="{e(store_url())}">{e(words['cta'])}</a>
    <a href="{up}{tool_path}">{e(words['toolLink'])}</a>
  </div>

  <section aria-labelledby="nc-week">
    <h2 id="nc-week">{e(words['week']['heading'])}</h2>
    <ol class="nc-week">
{steps}
    </ol>
  </section>

  <section aria-labelledby="nc-calls">
    <h2 id="nc-calls">{e(words['calls']['heading'])}</h2>
    <p class="nc-quiet">{e(words['calls']['intro'])}</p>
    <div class="nc-calls">
{chr(10).join(calls)}
    </div>
  </section>

  <section aria-labelledby="nc-screens">
    <h2 id="nc-screens">{e(words['screens']['heading'])}</h2>
    <div class="nc-screens">
{shots}
    </div>
  </section>

  <section class="nc-features" aria-labelledby="nc-features">
    <h2 id="nc-features">{e(words['features']['heading'])}</h2>
{features}
  </section>

  <section class="nc-tool" aria-labelledby="nc-tool">
    <h2 id="nc-tool">{e(words['tool']['heading'])}</h2>
    <p>{e(words['tool']['body'])} <a href="{up}{tool_path}">{e(words['toolLink'])}</a></p>
  </section>

  <section aria-labelledby="nc-price">
    <h2 id="nc-price">{e(words['price']['heading'])}</h2>
    <p class="nc-price-line">{e(fill(words['price']['line'], price_values))}</p>
{subscription}
{terms}
  </section>

  <section aria-labelledby="nc-privacy">
    <h2 id="nc-privacy">{e(words['privacy']['heading'])}</h2>
{privacy}
    <p><a href="{up}privacy/">{e(words['privacy']['policy'])}</a></p>
  </section>

  <section aria-labelledby="nc-support">
    <h2 id="nc-support">{e(words['support']['heading'])}</h2>
    <p>{support}</p>
  </section>

  <footer class="nc-footer">
    <ul>
      <li><a href="{up}privacy/">{e(words['footer']['privacy'])}</a></li>
      <li><a href="{up}terms/">{e(words['footer']['terms'])}</a></li>
      <li><a href="{up}health/">{e(words['footer']['health'])}</a></li>
    </ul>
    <p>{e(words['footer']['notice'])}</p>
  </footer>
</main>
</body>
</html>
"""


def outputs():
    web = read_json(ROOT / "data/copy/web/landing.json")
    tool = read_json(ROOT / "data/copy/web/water-or-stall.json")
    files = {}
    for language, other in (("en", "tr"), ("tr", "en")):
        words = web[language]
        files[SITE / words["path"] / "index.html"] = page(language, words, web[other], web, tool[language]["path"])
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
        print("not what the data gives (run tools/landing/build.py):", *stale, sep="\n  ")
        sys.exit(1)


if __name__ == "__main__":
    main()
