#!/usr/bin/env python3
"""The site's sitemap.xml and robots.txt (K-1561), read from the pages that are there: every built page by its own canonical
address and languages, every legal page by its permalink. Run it after the page builders.

    python3 tools/site_index.py           # write
    python3 tools/site_index.py --check   # exit 1 if a written file is not what the pages give

A crawler reads robots.txt only at the root of a host, and this site is a folder of one (…github.io/keel/): the file here
names the sitemap for whoever looks, and is right as it is if the site gets a host of its own. Until then the sitemap is
handed in by its address (Search Console, Bing Webmaster Tools).
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "docs/yasal/site"


def site_address():
    text = (SITE / "_config.yml").read_text(encoding="utf-8")
    return "".join(re.search(rf"^{key}:\s*(\S+)\s*$", text, re.M).group(1) for key in ("url", "baseurl"))


def entries(site):
    found = []
    for page in sorted(SITE.rglob("*.html")):
        if any(part.startswith("_") for part in page.relative_to(SITE).parts):
            continue
        text = page.read_text(encoding="utf-8")
        address = re.search(r'<link rel="canonical" href="([^"]+)">', text)
        if not address:
            raise SystemExit(f"{page.relative_to(ROOT)} has no canonical address")
        found.append((address.group(1), re.findall(r'<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">', text)))
    for page in sorted(SITE.glob("*.md")):
        found.append((site + re.search(r"^permalink:\s*(\S+)\s*$", page.read_text(encoding="utf-8"), re.M).group(1), []))
    return found


def outputs():
    site = site_address()
    urls = "\n".join(
        f"  <url>\n    <loc>{address}</loc>\n"
        + "".join(f'    <xhtml:link rel="alternate" hreflang="{lang}" href="{href}"/>\n' for lang, href in languages)
        + "  </url>" for address, languages in entries(site))
    return {
        SITE / "sitemap.xml": '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
                              f'xmlns:xhtml="http://www.w3.org/1999/xhtml">\n{urls}\n</urlset>\n',
        SITE / "robots.txt": f"User-agent: *\nAllow: /\n\nSitemap: {site}/sitemap.xml\n",
    }


def main():
    stale = []
    for path, text in outputs().items():
        if "--check" not in sys.argv[1:]:
            path.write_text(text, encoding="utf-8")
            print("wrote", path.relative_to(ROOT))
        elif not path.exists() or path.read_text(encoding="utf-8") != text:
            stale.append(str(path.relative_to(ROOT)))
    if stale:
        print("not what the pages give (run tools/site_index.py):", *stale, sep="\n  ")
        sys.exit(1)


if __name__ == "__main__":
    main()
