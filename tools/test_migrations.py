#!/usr/bin/env python3
"""A migration that takes something away says when the running code stopped needing it (K-1573, ADR-285).

deploy/release.sh can put the previous image back, but not undo a migration: the previous image then runs on the newer
schema. That works while a migration only adds. One that drops, renames or tightens breaks it, so it comes in a later release
than the code that stopped using the thing, and names that release in its header:

    -- contract: unused since 1.0.3 (#1267)

Migrations up to V82 were released before this rule and are left as they are (Flyway checks that they never change).

    python3 tools/test_migrations.py
"""
import re
import unittest
from pathlib import Path

MIGRATIONS = Path(__file__).resolve().parent.parent / "backend/src/main/resources/db/migration"
BEFORE_THE_RULE = 82
CONTRACT = re.compile(r"^-- contract: .*#\d+", re.M)
TAKES_AWAY = {
    "drops a table, column, schema, view or type": r"\bdrop\s+(table|column|schema|view|materialized\s+view|type)\b",
    "drops a column (short form)": r"\balter\s+table\b[^;]*\bdrop\s+(?!constraint\b|default\b|not\b|expression\b|identity\b|column\b)\w+",
    "renames": r"\brename\s+(to|column|constraint)\b|\brename\s+\w+\s+to\b",
    "changes a column's type": r"\balter\s+(column\s+)?\w+\s+(set\s+data\s+)?type\b",
    "makes an existing column required": r"\balter\s+(column\s+)?\w+\s+set\s+not\s+null\b",
    "empties a table": r"\btruncate\b",
}


def without_comments(sql):
    sql = re.sub(r"/\*.*?\*/", " ", sql, flags=re.S)
    return re.sub(r"--[^\n]*", " ", sql).lower()


def takes_away(sql):
    body = without_comments(sql)
    return [what for what, pattern in TAKES_AWAY.items() if re.search(pattern, body, re.S)]


def unexplained(files):
    """The migrations after the rule that take something away without a contract line: (name, what they do)."""
    found = []
    for name, sql in files:
        version = int(name[1:name.index("__")])
        if version > BEFORE_THE_RULE and takes_away(sql) and not CONTRACT.search(sql):
            found.append((name, takes_away(sql)))
    return found


class Migrations(unittest.TestCase):
    def test_every_one_that_takes_something_away_names_the_release_that_stopped_using_it(self):
        files = [(path.name, path.read_text()) for path in sorted(MIGRATIONS.glob("V*.sql"))]
        self.assertGreaterEqual(len(files), BEFORE_THE_RULE)
        self.assertEqual(unexplained(files), [])

    def test_what_takes_away_is_seen(self):
        for sql in ("alter table a.b drop column c;", "alter table a.b\n  drop c;", "drop table a.b;", "alter table a.b rename to d;",
                    "alter table a.b rename column c to d;", "alter table a.b rename c to d;", "alter table a.b alter column c type bigint;",
                    "alter table a.b alter c set not null;", "ALTER TABLE a.b ALTER COLUMN c SET DATA TYPE text;", "truncate a.b;", "drop schema s cascade;"):
            with self.subTest(sql=sql):
                self.assertTrue(takes_away(sql))
                self.assertEqual(len(unexplained([("V83__x.sql", sql)])), 1)
                self.assertEqual(unexplained([("V83__x.sql", "-- contract: unused since 1.0.3 (#1267)\n" + sql)]), [])

    def test_what_only_adds_or_loosens_passes(self):
        for sql in ("create table a.b (c int not null);", "alter table a.b add column c text;", "alter table a.b alter column c drop not null;",
                    "alter table a.b drop constraint k;", "alter table a.b alter column c drop default;", "-- drop table a.b\ncreate index i on a.b (c);",
                    "alter table a.b add column d text not null default 'x';", "create type t as enum ('a');"):
            with self.subTest(sql=sql):
                self.assertEqual(takes_away(sql), [])

    def test_a_contract_line_without_a_pull_request_explains_nothing(self):
        self.assertEqual(len(unexplained([("V83__x.sql", "-- contract: fine\ndrop table a.b;")])), 1)


if __name__ == "__main__":
    unittest.main()
