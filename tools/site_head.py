"""What every page of the site says to a search engine, a link preview and Safari (K-1561): title, description, canonical, the
other language, the share image, Apple's app banner, and the app's own facts as microdata. Used by the page builders
(tools/landing/build.py, tools/water_or_stall/build.py). Nothing here loads anything from another host or runs a script.

The app's facts are only what is true and stays true: no rating, no count of users, no version that ages. They are microdata
and not a JSON script, so the front page keeps its promise of running no script at all (landing.test.ts).
"""
import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LOCALES = {"en": "en_US", "tr": "tr_TR"}
SHARE_SIZE = (1200, 630)


def e(text):
    return html.escape(text, quote=True)


def app_id():
    return json.loads((ROOT / "apps/mobile/eas.json").read_text(encoding="utf-8"))["submit"]["production"]["ios"]["ascAppId"]


def share_words(language):
    return json.loads((ROOT / "data/copy/web/landing.json").read_text(encoding="utf-8"))[language]


def head(site, language, words, other, up):
    """The head's findable part. site: the site's address (…/keel); words and other: the page's own words in both languages
    (path, meta); up: the way from the page to the site's root."""
    here = f"{site}/{words['path']}"
    there = f"{site}/{other['path']}"
    english = here if language == "en" else there
    brand = share_words(language)
    width, height = SHARE_SIZE
    title, description = e(words["meta"]["title"]), e(words["meta"]["description"])
    return f"""  <title>{title}</title>
  <meta name="description" content="{description}">
  <link rel="canonical" href="{e(here)}">
  <link rel="alternate" hreflang="{language}" href="{e(here)}">
  <link rel="alternate" hreflang="{other['lang']}" href="{e(there)}">
  <link rel="alternate" hreflang="x-default" href="{e(english)}">
  <link rel="icon" type="image/png" sizes="180x180" href="{up}assets/share/icon.png">
  <link rel="apple-touch-icon" href="{up}assets/share/icon.png">
  <meta name="apple-itunes-app" content="app-id={e(app_id())}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="{e(brand['brand'])}">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{description}">
  <meta property="og:url" content="{e(here)}">
  <meta property="og:locale" content="{LOCALES[language]}">
  <meta property="og:locale:alternate" content="{LOCALES[other['lang']]}">
  <meta property="og:image" content="{e(f'{site}/assets/share/{language}.jpg')}">
  <meta property="og:image:width" content="{width}">
  <meta property="og:image:height" content="{height}">
  <meta property="og:image:alt" content="{e(brand['share']['alt'])}">
  <meta name="twitter:card" content="summary_large_image">"""


def facts(site, language, words, kind, name, runs_on, category="HealthApplication"):
    """The page's subject as schema.org microdata, inside an element that carries itemscope and itemtype: kind is
    MobileApplication (the app) or WebApplication (the weigh-in reader, the wall's page). Both are free to get; what the app's subscription
    costs is in the page's own text."""
    return f"""  <meta itemprop="name" content="{e(name)}">
  <meta itemprop="url" content="{e(f"{site}/{words['path']}")}">
  <meta itemprop="description" content="{e(words['meta']['description'])}">
  <meta itemprop="applicationCategory" content="{e(category)}">
  <meta itemprop="operatingSystem" content="{e(runs_on)}">
  <meta itemprop="inLanguage" content="{language}">
  <meta itemprop="image" content="{e(f'{site}/assets/share/{language}.jpg')}">
  <div itemprop="offers" itemscope itemtype="https://schema.org/Offer" hidden>
    <meta itemprop="price" content="0">
    <meta itemprop="priceCurrency" content="USD">
  </div>"""
