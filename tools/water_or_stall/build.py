#!/usr/bin/env python3
"""The water-or-stall page (docs/yasal/site/water-or-stall, and its Turkish twin): built from the repository's own data.

Reads the engine's parameters (data/parameters/*.yaml, units.json, quota.yaml), the app's words (data/copy/en.json, tr.json),
the page's own words (data/copy/web/water-or-stall.json), what each answer stands on (tools/water_or_stall/rules-map.json) and
the App Store id (apps/mobile/eas.json). Writes rules.json (the numbers, as data) and the two pages, plain HTML that GitHub
Pages copies as it is. Nothing here is a threshold or a sentence of its own (K2).

    python3 tools/water_or_stall/build.py           # write
    python3 tools/water_or_stall/build.py --check   # exit 1 if a written file is not what the data gives

The checks that run in CI are elsewhere, so CI needs no YAML reader in Python: WaterOrStallParityTests (the published numbers
are the engine's) and apps/mobile/src/__tests__/water-or-stall.test.ts (the pages carry rules.json and data/copy as they are).
"""
import html
import json
import re
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
SITE = ROOT / "docs/yasal/site"
ASSETS = SITE / "assets/water-or-stall"
HERE = Path(__file__).resolve().parent

# The engine parameters the port reads (engine.js); each is published with its own source.
ENGINE_KEYS = [
    "decision_window_days", "no_interpretation_days", "min_weighins_per_week", "min_weighins_floor_per_week", "flat_margin_kg",
    "detectable_rate_kg_per_week", "decision_window_max_weeks", "flat_wait_weeks", "bulk_stall_weeks",
]
# engine.js compares these in whole hundredths of a kilogram.
HUNDREDTHS_KEYS = ["flat_margin_kg", "detectable_rate_kg_per_week"]


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def engine_parameters():
    found = {}
    for file in sorted((ROOT / "data/parameters").glob("*.yaml")):
        for entry in yaml.safe_load(file.read_text(encoding="utf-8")).get("parameters", []):
            if entry["key"] in ENGINE_KEYS:
                found[entry["key"]] = entry
    missing = [key for key in ENGINE_KEYS if key not in found]
    if missing:
        raise SystemExit(f"data/parameters has no {missing}")
    published = {}
    for key in ENGINE_KEYS:
        entry = found[key]
        out = {"value": entry["value"]} if "value" in entry else {"male": entry["by_sex"]["male"], "female": entry["by_sex"]["female"]}
        if key in HUNDREDTHS_KEYS:
            for value in out.values():
                if abs(value * 100 - round(value * 100)) > 1e-9:
                    raise SystemExit(f"{key} = {value}: engine.js reads it in whole hundredths of a kg")
        out.update({"unit": entry["unit"], "tag": entry["tag"], **cited(entry["source"])})
        published[key] = out
    return published


def cited(source):
    """A research path as rules.json carries it: the document's code and the anchor, never the path (K-523). The page itself
    names the document in words, without the code."""
    path, anchor = source.split("#", 1)
    return {"doc": Path(path).name.split("-", 1)[0], "anchor": anchor}


def phone_parameter(file, key):
    for entry in read_json(ROOT / "data/parameters" / file)["parameters"]:
        if entry["key"] == key:
            return entry["value"]
    raise SystemExit(f"{file} has no {key}")


def quota(key):
    for entry in yaml.safe_load((ROOT / "data/parameters/quota.yaml").read_text(encoding="utf-8"))["parameters"]:
        if entry["key"] == key:
            return entry["value"]
    raise SystemExit(f"quota.yaml has no {key}")


def rules_document():
    rules_map = read_json(HERE / "rules-map.json")["rules"]
    free = quota("free_full_calls")
    if free != 1:
        raise SystemExit(f"free_full_calls is {free}: the page says the first weekly call is free; change its words first")
    app_id = read_json(ROOT / "apps/mobile/eas.json")["submit"]["production"]["ios"]["ascAppId"]
    return {
        "_about": "Built by tools/water_or_stall/build.py from data/parameters; do not edit. The numbers the water-or-stall page "
                  "reads, each with the kind of source it rests on (tag) and the research document's code and anchor (doc, anchor).",
        "parameters": engine_parameters(),
        "page": {
            "stored_kg_decimals": phone_parameter("units.json", "stored_kg_decimals"),
            "free_full_calls": free,
            "store_url": f"https://apps.apple.com/app/id{app_id}",
        },
        "rules": {
            rule: {
                "sources": {phase: [{**cited(r["source"]), "tag": r["tag"]} for r in reasons] for phase, reasons in entry["reasons"].items()},
                "params": entry["params"],
            }
            for rule, entry in rules_map.items()
        },
    }


def app_copy(language, keys):
    tree = read_json(ROOT / f"data/copy/{language}.json")
    out = {}
    for name, path in keys.items():
        node = tree
        for part in path.split("."):
            node = node[part]
        out[name] = node
    return out


def number(value, language):
    text = f"{value:g}"
    return text.replace(".", ",") if language == "tr" else text


def placeholders(rules, language):
    p = rules["parameters"]
    return {
        "window_male": str(p["decision_window_days"]["male"]),
        "window_female": str(p["decision_window_days"]["female"]),
        "no_interpretation_days": str(p["no_interpretation_days"]["value"]),
        "min_floor": str(p["min_weighins_floor_per_week"]["value"]),
        "min_full": str(p["min_weighins_per_week"]["value"]),
        "flat_margin_kg": number(p["flat_margin_kg"]["value"], language),
        "detectable_kg_per_week": number(p["detectable_rate_kg_per_week"]["value"], language),
        "max_weeks": str(p["decision_window_max_weeks"]["value"]),
        "flat_wait_weeks": str(p["flat_wait_weeks"]["value"]),
        "bulk_stall_weeks": str(p["bulk_stall_weeks"]["value"]),
        "male": str(p["decision_window_days"]["male"]),
        "female": str(p["decision_window_days"]["female"]),
    }


def filled(text, values):
    out = re.sub(r"\{(\w+)\}", lambda m: values[m.group(1)] if m.group(1) in values else m.group(0), text)
    left = re.findall(r"\{\w+\}", out)
    if left:
        raise SystemExit(f"No value for {left} in: {text}")
    return out


def e(text):
    return html.escape(text, quote=True)


def site_config():
    text = (SITE / "_config.yml").read_text(encoding="utf-8")
    get = lambda key: re.search(rf"^{key}:\s*(\S+)\s*$", text, re.M).group(1)
    return get("url"), get("baseurl")


def page(language, words, rules, other, example, app):
    url, baseurl = site_config()
    up = "../" * words["path"].count("/")
    assets = f"{up}assets/water-or-stall/"
    legal = f"{up}"
    values = placeholders(rules, language)
    f = words["form"]
    x = words["explanation"]
    canonical = f"{url}{baseurl}/{words['path']}"
    data = {
        "lang": language,
        "strings": {"form": f, "errors": words["errors"], "result": words["result"], "tags": words["tags"], "docs": words["docs"], "app": app},
        "rules": rules,
        "example": {k: v for k, v in example.items() if not k.startswith("_")},
    }
    inline = json.dumps(data, ensure_ascii=False, sort_keys=True).replace("</", "<\\/")

    def choices(name, options, checked):
        return "\n".join(
            f'          <label class="wos-choice"><input type="radio" name="{name}" value="{e(value)}"{" checked" if value == checked else ""}>'
            f"<span>{e(label)}</span></label>" for value, label in options.items())

    steps = "\n".join(
        f"        <li><h3>{e(filled(s['title'], values))}</h3><p>{e(filled(s['body'], values))}</p></li>" for s in x["steps"])
    questions = "\n".join(
        f"        <dt>{e(filled(q['q'], values))}</dt><dd>{e(filled(q['a'], values))}</dd>" for q in x["questions"])
    cited_docs = sorted({(s["tag"], s["doc"]) for r in rules["rules"].values() for l in r["sources"].values() for s in l},
                        key=lambda t: t[1])
    source_items = "\n".join(
        f"        <li>{e(words['tags'][tag])}: {e(words['docs'][doc])}</li>" for tag, doc in cited_docs)

    return f"""<!DOCTYPE html>
<!-- Built by tools/water_or_stall/build.py from data/copy and data/parameters; do not edit by hand. -->
<html lang="{language}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{e(words['meta']['title'])}</title>
  <meta name="description" content="{e(words['meta']['description'])}">
  <link rel="canonical" href="{e(canonical)}">
  <link rel="alternate" hreflang="{language}" href="{e(canonical)}">
  <link rel="alternate" hreflang="{other['lang']}" href="{e(f"{url}{baseurl}/{other['path']}")}">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="#F7F5F0" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#17191B" media="(prefers-color-scheme: dark)">
  <link rel="stylesheet" href="{assets}style.css">
</head>
<body>
<main class="wos">
  <nav class="wos-top"><a href="{up}{other['path']}" hreflang="{other['lang']}" lang="{other['lang']}">{e(words['switchLanguage'])}</a></nav>
  <h1>{e(words['title'])}</h1>
  <p class="wos-lede">{e(words['lede'])}</p>
  <p class="wos-quiet">{e(words['privacy'])}</p>

  <form id="wos-form" class="wos-form" novalidate>
    <fieldset>
      <legend>{e(f['phase'])}</legend>
      <div class="wos-choices">
{choices('phase', f['phases'], 'cut')}
      </div>
    </fieldset>
    <fieldset aria-describedby="wos-sex-hint">
      <legend>{e(f['sex'])}</legend>
      <p class="wos-hint" id="wos-sex-hint">{e(filled(f['sexHint'], values))}</p>
      <div class="wos-choices">
{choices('sex', f['sexes'], 'male')}
      </div>
    </fieldset>
    <fieldset>
      <legend>{e(f['unit'])}</legend>
      <div class="wos-choices">
{choices('unit', f['units'], 'kg')}
      </div>
    </fieldset>
    <div class="wos-field">
      <label class="wos-label" for="wos-first-day">{e(f['firstDay'])}</label>
      <p class="wos-hint" id="wos-first-day-hint">{e(f['firstDayHint'])}</p>
      <input type="date" id="wos-first-day" name="firstDay" aria-describedby="wos-first-day-hint">
    </div>
    <div class="wos-field">
      <label class="wos-label" for="wos-weights">{e(f['weights'])}</label>
      <p class="wos-hint" id="wos-weights-hint">{e(f['weightsHint'])}</p>
      <textarea id="wos-weights" name="weights" rows="10" inputmode="decimal" spellcheck="false" autocomplete="off" aria-describedby="wos-weights-hint"></textarea>
    </div>
    <div class="wos-field">
      <label class="wos-label" for="wos-plan-start">{e(f['planStart'])}</label>
      <p class="wos-hint" id="wos-plan-start-hint">{e(f['planStartHint'])}</p>
      <input type="date" id="wos-plan-start" name="planStart" aria-describedby="wos-plan-start-hint">
    </div>
    <div class="wos-actions">
      <button type="submit" class="wos-primary">{e(f['submit'])}</button>
      <button type="button" class="wos-secondary" id="wos-example">{e(f['example'])}</button>
      <button type="button" class="wos-text" id="wos-clear">{e(f['clear'])}</button>
    </div>
  </form>

  <div id="wos-errors" class="wos-errors" role="alert" tabindex="-1" hidden></div>
  <section id="wos-result" class="wos-result" aria-live="polite" hidden></section>

  <p class="wos-scope">{e(words['scope'])}</p>
  <p class="wos-app">{e(words['app']['line'])} <a href="{e(rules['page']['store_url'])}">{e(words['app']['link'])}</a></p>

  <section class="wos-explanation" aria-labelledby="wos-how">
    <h2 id="wos-how">{e(x['heading'])}</h2>
    <p>{e(x['intro'])}</p>
    <ol class="wos-steps">
{steps}
    </ol>
    <h2>{e(x['questionsHeading'])}</h2>
    <dl class="wos-questions">
{questions}
    </dl>
    <h2>{e(x['sourcesHeading'])}</h2>
    <ul>
{source_items}
      <li>{e(x['study'])}</li>
    </ul>
    <p>{e(x['rulesFile'])} <a href="{assets}rules.json">{e(x['rulesFileLink'])}</a></p>
  </section>

  <footer class="wos-footer">
    <ul>
      <li><a href="{legal}privacy/">{e(words['footer']['privacy'])}</a></li>
      <li><a href="{legal}terms/">{e(words['footer']['terms'])}</a></li>
      <li><a href="{legal}health/">{e(words['footer']['health'])}</a></li>
    </ul>
    <p>{e(words['footer']['notice'])}</p>
  </footer>
</main>
<script id="wos-data" type="application/json">{inline}</script>
<script src="{assets}engine.js"></script>
<script src="{assets}page.js"></script>
</body>
</html>
"""


def outputs():
    web = read_json(ROOT / "data/copy/web/water-or-stall.json")
    rules = rules_document()
    files = {ASSETS / "rules.json": json.dumps(rules, ensure_ascii=False, indent=2) + "\n"}
    for language, other in (("en", "tr"), ("tr", "en")):
        words = web[language]
        files[SITE / words["path"] / "index.html"] = page(language, words, rules, web[other], web["example"], app_copy(language, web["appKeys"]))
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
        print("not what the data gives (run tools/water_or_stall/build.py):", *stale, sep="\n  ")
        sys.exit(1)


if __name__ == "__main__":
    main()
