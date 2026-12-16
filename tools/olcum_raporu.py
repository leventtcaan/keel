#!/usr/bin/env python3
"""The owner's one-page measurement report (K-1433, ADR-230 #12).

Runs deploy/weekly-report.sql (ADR-081) and deploy/product-report.sql on the production database, read only, over SSH (psql
inside the database container; no password leaves the server, nothing is written), and writes ONE Markdown page outside the
repository. The repository is public: the page holds real people's aggregates and their feedback, so a path inside the
repository is refused.

    python3 tools/olcum_raporu.py                      # ~/Documents/LeventOS/keel-olcum/<today>.md, host keel-vps
    python3 tools/olcum_raporu.py --as-of 2026-12-07 --out ~/Desktop/olcum.md --ssh keel-vps
    python3 tools/olcum_raporu.py --from-csv saved.txt # render a saved psql output again, without SSH
    python3 tools/olcum_raporu.py --json ~/Documents/LeventOS/keel-olcum/<today>.json  # the same sections as data, beside the page

The JSON (K-1489, ADR-230 Ek 1) is one object, {asOf, minCell, sections: {name: {title, explanation, columns, rows}}}, for the
owner's report page; a cell the SQL hid stays what the page shows ("under 5") or null, never a count. Feedback text is in it as
written: whatever shows it must show it as text.

Aggregates only; a group smaller than five shows no figure (the SQL's keel.min_cell). Feedback is printed without who wrote it.
"""
from __future__ import annotations

import argparse
import csv
import datetime
import io
import json
import pathlib
import re
import subprocess
import sys

sys.dont_write_bytecode = True  # no __pycache__ in tools/

ROOT = pathlib.Path(__file__).resolve().parent.parent
WEEKLY_SQL = ROOT / "deploy/weekly-report.sql"
PRODUCT_SQL = ROOT / "deploy/product-report.sql"
DEFAULT_OUT_DIR = pathlib.Path.home() / "Documents/LeventOS/keel-olcum"
CONTAINER = "keel-postgres-1"
READ_ONLY = "-c default_transaction_read_only=on"
MARK = "#section "
MIN_CELL = 5  # the smallest group that shows a figure (ADR-081); set for the run, so the JSON's minCell is the one used
# Columns whose cells are words even when they look like a number (a version, what someone wrote, an error's text).
TEXT_COLUMNS = {"app_version", "text", "message", "error_name", "device_model", "screen", "step", "event", "detail", "answer", "call"}

# What each section is, for the owner (Turkish: the page is his, the product's words stay English).
SECTIONS = {
    "leading_indicators": ("Öncü göstergeler (ADR-081)",
                           "Kayıt haftası başına: başlayan, ilk gerçek karara gün, 2. hafta tutma, planı değişeni gören."),
    "north_star": ("Kuzey yıldızı: haftalık açık, 'aynen devam' olmayan karar",
                   "İlk sütun: haftada açık (kilitli olmayan) ve 'aynen devam' olmayan karar alan kişi (planı değiştirmeyen tavsiyeler, ör. uyumu "
                   "düzelt, dahil). Sonra 'aynen devam' alan ve kilitli karar alan kişi (kilit şimdiki hâliyle). Son iki sütun bu kararlardan rapor "
                   "anında planı değiştirmiş olarak duran ve geri alınan/reddedilen karar sayısı; varsayılan uygulama dokunuş sayılmaz."),
    "funnel": ("Huni (kayıt haftasına göre)",
               "Hesap → onboarding bitti → ilk antrenman → ilk tartı → ilk öğün → ilk gerçek karar; 2. ve 4. hafta aktif olanların payı."),
    "retention": ("Geri gelen (kayıt haftasına göre)",
                  "Hesabın 1., 7. ve 30. gününde (UTC) uygulamayı açan ya da bir şey kaydeden kişinin payı (%). O gün henüz bitmediyse boş."),
    "money": ("Para hunisi (son günler)",
              "Planları gören → satın almayı başlatan → bitiren (uygulamanın sayımı); denemede ve ödeyen (sunucunun abonelik durumu, şu an). "
              "Kesin dönüşüm ve gelir RevenueCat panelinde."),
    "onboarding_steps": ("Onboarding adım adım",
                         "Her soruya ulaşan kişi (son günler), sonra bunlardan akışta daha ileri bir adıma geçen kişi ve payı. Payı düşük "
                         "adım, o ekranın sorunudur. Oturum açmadan önce bırakan burada görünmez: o kayıp 'Oturum açmadan önce' bölümündedir."),
    "sources": ("Nereden duydu (ADR-280)",
                "'How did you hear about Next Call?' cevabına göre (her hesabın son cevabı, son günler): cevap veren, onboarding bitiren, ilk "
                "gerçek kararı alan, planları gören, şu an denemede ve ödeyen. Öz beyandır; App Store kampanya bağlantısı (ct) ASC'de ayrı okunur."),
    "before_sign_in": ("Oturum açmadan önce (ADR-280)",
                       "Kimliksiz günlük toplamlar, son günler: karşılama ekranı ve Apple düğmesine ilk dokunuş (kurulum başına bir kez), her "
                       "giriş denemesinin sonucu. Kişi değil sayıdır; karşılama ile başarılı giriş arasındaki fark oturum öncesi kayıptır."),
    "features": ("Özellik kullanımı", "Olay türüne ve kaynağına göre kişi ve kez."),
    "food_search": ("Yemek araması", "Telefondan görünen süre (p50, p95) ve boş/başarısız oranı."),
    "errors": ("Yakalanan hatalar", "Sürüm, tür ve temizlenmiş mesaja göre; ölümcül olanlar önce."),
    "call_feedback": ("'Did this call help?'", "Planı değiştiren ve değiştirmeyen kararda cevaplar."),
    "feedback": ("Geri bildirimler", "Son günlerde yazılanlar, kim olduğu olmadan. Kişisel veri: bu sayfayı paylaşma."),
}


def refuse_inside_repo(out: pathlib.Path) -> pathlib.Path:
    """The page's path, or SystemExit when it is inside the repository (public: no real user's data may land in it)."""
    resolved = out.expanduser().resolve()
    if resolved == ROOT or ROOT in resolved.parents:
        raise SystemExit(f"refusing to write inside the repository ({ROOT}): it is public. Choose a path outside it.")
    return resolved


def statements(as_of: str | None) -> str:
    """What psql reads on its standard input: the settings, then both reports, each section marked."""
    if as_of is not None and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", as_of):
        raise SystemExit("--as-of: YYYY-MM-DD")
    head = f"set keel.min_cell = '{MIN_CELL}';\n" + (f"set keel.report_as_of = '{as_of} 00:00+00';\n" if as_of else "")
    return (head + f"\\echo '{MARK}leading_indicators'\n" + WEEKLY_SQL.read_text() + "\n" + PRODUCT_SQL.read_text())


def ssh_command(host: str) -> list[str]:
    """ssh into the server and psql in the database container, in a session that refuses every write."""
    psql = "psql -X -q --csv -v ON_ERROR_STOP=1 -P pager=off -U \"$POSTGRES_USER\" -d \"$POSTGRES_DB\""
    return ["ssh", host, f"docker exec -i -e PGOPTIONS='{READ_ONLY}' {CONTAINER} sh -c '{psql}'"]


def run(host: str, as_of: str | None) -> str:
    result = subprocess.run(ssh_command(host), input=statements(as_of), capture_output=True, text=True, timeout=300)
    if result.returncode != 0:
        raise SystemExit(f"psql failed ({result.returncode}): {result.stderr.strip()[:500]}")
    return result.stdout


def sections(output: str) -> dict[str, list[list[str]]]:
    """psql's output cut at each "#section <name>" line: {name: [header, row, …]}."""
    found: dict[str, list[str]] = {}
    current = None
    for line in output.splitlines():
        if line.startswith(MARK):
            current = line[len(MARK):].strip()
            found[current] = []
        elif current is not None and line.strip():
            found[current].append(line)
    return {name: list(csv.reader(io.StringIO("\n".join(lines)))) for name, lines in found.items()}


MARKDOWN = re.compile(r"([\\`*_\[\]()!#|~])")
HTML = {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}


def _cell(value: str) -> str:
    """A table cell as plain text: feedback is anyone's words, so no Markdown, link, image or HTML in it can act (K-1433 review)."""
    if value == "":
        return "—"
    text = " ".join(value.split())  # a line break would end the table row
    text = MARKDOWN.sub(r"\\\1", text)
    return "".join(HTML.get(ch, ch) for ch in text)


OLD_NORTH_STAR = ("Kuzey yıldızı (eski ölçü, K-1457 öncesi): 'henüz yok' olmayan her karar",
                  "Bu çıktı eski sorgudan: kilitli ve 'aynen devam' kararları da sayar. Yeni ölçüyle karşılaştırılmaz (ADR-256).")


def render(tables: dict[str, list[list[str]]], made: datetime.date, as_of: str | None) -> str:
    lines = [f"# keel ölçüm raporu · {made.isoformat()}", "",
             f"Rapor anı: {as_of or 'şimdi'} (UTC). Kaynak: üretim veritabanı, salt okunur. Beşten küçük grup sayı göstermez (—).",
             "Kendi hesabımız ve test hesapları sayılara girer. Bu sayfa depoya girmez.", ""]
    for name, (title, about) in SECTIONS.items():
        rows = tables.get(name)
        # A north star saved before K-1457 (ADR-256) counted every call but "not yet", locked and "continue" ones too: said as that.
        if name == "north_star" and rows and "people_with_a_real_call" in rows[0]:
            title, about = OLD_NORTH_STAR
        lines += [f"## {title}", "", about, ""]
        if not rows:
            lines += ["_Bu bölümde veri yok._", ""]
            continue
        header, body = rows[0], rows[1:]
        lines.append("| " + " | ".join(header) + " |")
        lines.append("|" + "---|" * len(header))
        lines += ["| " + " | ".join(_cell(c) for c in row) + " |" for row in body]
        if not body:
            lines.append("| " + " | ".join("—" for _ in header) + " |")
        lines.append("")
    return "\n".join(lines)


NUMBER = re.compile(r"-?\d+(\.\d+)?")


def _value(column: str, cell: str):
    """A cell as data: empty is null (hidden or none), a figure a number, psql's t/f a boolean, words stay words."""
    if cell == "":
        return None
    if column in TEXT_COLUMNS:
        return cell
    if NUMBER.fullmatch(cell):
        return float(cell) if "." in cell else int(cell)
    return {"t": True, "f": False}.get(cell, cell)


def to_json(tables: dict[str, list[list[str]]], as_of: str | None) -> dict:
    """The page's sections as one object for the owner's report page; every section is there, an empty one with no rows."""
    moment = (datetime.datetime.fromisoformat(f"{as_of}T00:00:00+00:00") if as_of
              else datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0))
    out = {}
    for name, (title, about) in SECTIONS.items():
        rows = tables.get(name) or []
        if name == "north_star" and rows and "people_with_a_real_call" in rows[0]:
            title, about = OLD_NORTH_STAR
        columns = rows[0] if rows else []
        out[name] = {"title": title, "explanation": about, "columns": columns,
                     "rows": [[_value(c, cell) for c, cell in zip(columns, row)] for row in rows[1:]]}
    return {"asOf": moment.isoformat(), "minCell": MIN_CELL, "sections": out}


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--ssh", default="keel-vps")
    parser.add_argument("--as-of", dest="as_of")
    parser.add_argument("--out")
    parser.add_argument("--from-csv", dest="from_csv", help="a saved psql output to render, instead of SSH")
    parser.add_argument("--json", help="also write the sections as JSON here (outside the repository)")
    args = parser.parse_args(argv)
    today = datetime.date.today()
    out = refuse_inside_repo(pathlib.Path(args.out) if args.out else DEFAULT_OUT_DIR / f"{today.isoformat()}.md")
    data = refuse_inside_repo(pathlib.Path(args.json)) if args.json else None
    output = pathlib.Path(args.from_csv).read_text() if args.from_csv else run(args.ssh, args.as_of)
    tables = sections(output)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(render(tables, today, args.as_of))
    print(out)
    if data is not None:
        data.parent.mkdir(parents=True, exist_ok=True)
        data.write_text(json.dumps(to_json(tables, args.as_of), ensure_ascii=False, indent=1) + "\n")
        print(data)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
