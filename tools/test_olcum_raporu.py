"""The owner's measurement report (K-1433, ADR-230 #12): it never writes inside the public repository, reads the database only
in a read-only session, its SQL selects no account and no health value, and a saved output renders to one page.

Run: python3 tools/test_olcum_raporu.py
"""
import datetime
import json
import pathlib
import re
import sys
import tempfile
import unittest

sys.dont_write_bytecode = True  # no __pycache__ in tools/
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import olcum_raporu as report  # noqa: E402

ROOT = report.ROOT
SAMPLE = """#section leading_indicators
cohort,started,first_call_reached
2026-11-23,under 5,
#section north_star
week,people_with_a_changing_call,people_with_a_continue,people_with_a_held_call,changing_calls_kept,changing_calls_put_back
2026-11-30,,,,,
2026-11-23,7,5,,6,
#section funnel
cohort,started,onboarded,first_workout,first_weigh_in,first_meal,first_real_call,week_2_pct,week_4_pct
2026-11-23,12,10,8,6,5,5,41.7,
#section errors
app_version,error_name,message,fatal,times,people,screen
1.0.2,TypeError,Cannot read property … of undefined,t,4,under 5,/(tabs)/food
#section feedback
day,app_version,device_model,text
2026-11-30,1.0.2,iPhone 16 Pro,"The timer | beeps, too loud"
"""


class NeverInsideTheRepository(unittest.TestCase):
    def test_a_path_inside_the_repository_is_refused(self):
        for path in (ROOT / "olcum.md", ROOT / "docs/olcum.md", ROOT / "tools/../plan/x.md", ROOT):
            with self.subTest(path=path), self.assertRaises(SystemExit):
                report.refuse_inside_repo(path)

    def test_the_default_is_outside_it(self):
        self.assertNotIn(ROOT, report.refuse_inside_repo(report.DEFAULT_OUT_DIR / "x.md").parents)

    def test_main_refuses_before_reading_anything(self):
        with self.assertRaises(SystemExit):
            report.main(["--out", str(ROOT / "leak.md"), "--from-csv", "/nonexistent"])
        self.assertFalse((ROOT / "leak.md").exists())

    def test_main_refuses_a_json_path_inside_it_too(self):
        with tempfile.TemporaryDirectory() as d, self.assertRaises(SystemExit):
            report.main(["--out", str(pathlib.Path(d) / "x.md"), "--json", str(ROOT / "leak.json"), "--from-csv", "/nonexistent"])
        self.assertFalse((ROOT / "leak.json").exists())


class ReadOnly(unittest.TestCase):
    def test_the_session_refuses_every_write(self):
        command = report.ssh_command("keel-vps")
        self.assertEqual(command[:2], ["ssh", "keel-vps"])
        self.assertIn("-e PGOPTIONS='-c default_transaction_read_only=on'", command[2])
        self.assertIn("psql -X -q --csv -v ON_ERROR_STOP=1", command[2])

    def test_a_date_is_a_date_before_it_becomes_a_setting(self):
        for bad in ("2026-1-1", "now'; drop table x; --", "tomorrow"):
            with self.subTest(as_of=bad), self.assertRaises(SystemExit):
                report.statements(bad)
        self.assertIn("set keel.report_as_of = '2026-12-07 00:00+00';", report.statements("2026-12-07"))


class TheSql(unittest.TestCase):
    SQL = ROOT / "deploy/product-report.sql"
    # The columns read for when and how a row came, its keys, and an event's closed fields: never a value someone logged.
    TIMES_AND_KEYS = {"id", "account_id", "measured_at", "measured_on", "taken_on", "eaten_at", "decided_at", "applied_at", "source", "day",
                      "started_at", "imported_from", "onboarded_at", "decision", "created_at", "status", "access_until",
                      # the event's own name (telemetry.product_event.name, a closed list): the file reads no other table's name
                      "name",
                      # a call's own state (K-1457, ADR-256): whether it stayed applied or was put back, whether the lock held it back
                      "application", "held_back", "undone_at", "declined_at"}

    def code(self):
        return re.sub(r"--[^\n]*", "", self.SQL.read_text())

    def test_it_writes_nothing_and_reads_only_its_own_settings(self):
        code = self.code().lower()
        self.assertNotRegex(code, r"\b(insert|update|delete|truncate|alter|drop|create|grant|copy|set_config|dblink|pg_read)\b")
        self.assertEqual(set(re.findall(r"current_setting\('([^']+)'", code)),
                         {"keel.report_as_of", "keel.cohort_weeks", "keel.min_cell", "keel.recent_days", "keel.feedback_rows"})

    def test_it_names_no_health_value(self):
        inventory = json.loads((ROOT / "docs/yasal/veri-envanteri.json").read_text())
        health = {c for t in inventory["server"] if t["class"] == "health" for c in t["columns"]}
        self.assertIn("kg", health)
        code = self.code().replace("decision -> 'action' ->> 'type'", "")
        code = re.sub(r"\b(decision|nutrition|measurement|training|profile|identity|subscription|telemetry)\.", "", code)
        self.assertEqual(sorted(set(re.findall(r"[a-z_][a-z0-9_]*", code)) & (health - self.TIMES_AND_KEYS)), [])

    def test_no_section_prints_an_account(self):
        for section in self.code().split("\\echo")[1:]:
            output = section[section.rindex("select "):]  # each section's own last select
            with self.subTest(section=section.split("'")[1]):
                self.assertNotRegex(output.split(" from ")[0], r"\b(account_id|apple_subject)\b")

    def test_every_section_has_its_page_heading(self):
        named = re.findall(r"\\echo '#section ([a-z_]+)'", self.SQL.read_text())
        self.assertEqual(sorted(named + ["leading_indicators"]), sorted(report.SECTIONS))


class ThePage(unittest.TestCase):
    def test_a_north_star_saved_before_k1457_says_it_is_the_old_measure(self):
        old = SAMPLE.replace("week,people_with_a_changing_call,people_with_a_continue,people_with_a_held_call,changing_calls_kept,"
                             "changing_calls_put_back\n2026-11-30,,,,,\n2026-11-23,7,5,,6,", "week,people_with_a_real_call\n2026-11-23,7")
        page = report.render(report.sections(old), datetime.date(2026, 12, 1), None)
        self.assertIn(f"## {report.OLD_NORTH_STAR[0]}", page)
        self.assertNotIn(f"## {report.SECTIONS['north_star'][0]}", page)

    def test_a_saved_output_renders_one_page_with_every_heading(self):
        page = report.render(report.sections(SAMPLE), datetime.date(2026, 12, 1), None)
        for title, _ in report.SECTIONS.values():
            self.assertIn(f"## {title}", page)
        self.assertIn("| 2026-11-30 | — |", page, "an empty figure is a dash")
        self.assertIn("The timer \\| beeps, too loud", page, "a pipe in a text does not break the table")
        self.assertIn("_Bu bölümde veri yok._", page)

    def test_no_cell_can_be_markdown_or_html(self):
        # Feedback is anyone's words (the K-1433 review): a link, an image, a script, emphasis, a heading or a second row must
        # all stay text.
        hostile = ("[click](https://evil.example) ![x](https://evil.example/p.png) <script>alert(1)</script> <img src=x onerror=y> "
                   "**bold** _it_ `code` # heading & more \\ back | pipe\n| forged | row |")
        cell = report._cell(hostile)
        self.assertNotIn("\n", cell)
        self.assertNotRegex(cell, r"(?<!\\)[\[\]()!`*_#|]", "every Markdown character is escaped")
        self.assertNotIn("<", cell)
        self.assertNotIn(">", cell)
        self.assertIn("&lt;script&gt;", cell)
        self.assertIn("&amp; more", cell)
        self.assertIn("\\\\ back", cell, "a backslash is itself escaped, so it cannot undo the next escape")
        self.assertEqual(report._cell("41.7"), "41.7")
        self.assertEqual(report._cell(""), "—")

    def test_the_json_has_every_section_with_its_words_columns_and_rows(self):
        data = report.to_json(report.sections(SAMPLE), "2026-12-07")
        self.assertEqual(set(data), {"asOf", "minCell", "sections"})
        self.assertEqual(data["asOf"], "2026-12-07T00:00:00+00:00")
        self.assertEqual(data["minCell"], report.MIN_CELL)
        self.assertEqual(list(data["sections"]), list(report.SECTIONS))
        for name, section in data["sections"].items():
            with self.subTest(section=name):
                self.assertEqual(set(section), {"title", "explanation", "columns", "rows"})
                self.assertEqual((section["title"], section["explanation"]), report.SECTIONS[name])
        funnel = data["sections"]["funnel"]
        self.assertEqual(funnel["columns"][:3], ["cohort", "started", "onboarded"])
        self.assertEqual(funnel["rows"], [["2026-11-23", 12, 10, 8, 6, 5, 5, 41.7, None]])
        self.assertEqual(data["sections"]["money"], {"title": report.SECTIONS["money"][0], "explanation": report.SECTIONS["money"][1],
                                                     "columns": [], "rows": []}, "a section with no output is empty, not missing")

    def test_a_suppressed_cell_stays_the_words_the_page_shows_never_a_count(self):
        data = report.to_json(report.sections(SAMPLE), None)
        self.assertEqual(data["sections"]["leading_indicators"]["rows"], [["2026-11-23", "under 5", None]])
        error = data["sections"]["errors"]["rows"][0]
        self.assertEqual(error[0], "1.0.2", "a version is text")
        self.assertIs(error[3], True)
        self.assertEqual(error[5], "under 5")

    def test_text_is_never_read_as_a_number(self):
        saved = SAMPLE.replace('"The timer | beeps, too loud"', "12")
        row = report.to_json(report.sections(saved), None)["sections"]["feedback"]["rows"][0]
        self.assertEqual(row, ["2026-11-30", "1.0.2", "iPhone 16 Pro", "12"])

    def test_the_moment_is_now_when_none_is_given(self):
        moment = datetime.datetime.fromisoformat(report.to_json({}, None)["asOf"])
        self.assertLess(abs((datetime.datetime.now(datetime.timezone.utc) - moment).total_seconds()), 60)

    def test_the_run_uses_the_smallest_cell_the_json_says(self):
        self.assertIn(f"set keel.min_cell = '{report.MIN_CELL}';", report.statements(None))

    def test_main_writes_the_json_beside_the_page(self):
        with tempfile.TemporaryDirectory() as d:
            saved = pathlib.Path(d) / "saved.txt"
            saved.write_text(SAMPLE)
            out, data = pathlib.Path(d) / "olcum.md", pathlib.Path(d) / "j" / "olcum.json"
            self.assertEqual(report.main(["--out", str(out), "--json", str(data), "--from-csv", str(saved)]), 0)
            self.assertTrue(out.read_text().startswith("# keel ölçüm raporu"))
            self.assertIn("north_star", json.loads(data.read_text())["sections"])

    def test_main_writes_the_page_where_it_is_told(self):
        with tempfile.TemporaryDirectory() as d:
            saved = pathlib.Path(d) / "saved.txt"
            saved.write_text(SAMPLE)
            out = pathlib.Path(d) / "page" / "olcum.md"
            self.assertEqual(report.main(["--out", str(out), "--from-csv", str(saved)]), 0)
            self.assertTrue(out.read_text().startswith("# keel ölçüm raporu"))


if __name__ == "__main__":
    unittest.main()
