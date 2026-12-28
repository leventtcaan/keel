#!/usr/bin/env python3
"""deploy/ (K-901, ADR-065): what the server runs, checked without a server.

The compose file is read by Docker Compose itself (`docker compose config`, no daemon needed), not by a YAML reader of
ours. Images by version and digest (K6), PostgreSQL the version catalog's; only Caddy opens ports; PostgreSQL has no way
out; every log goes to journald, kept LOG_KEEP_DAYS; the backend runs the `prod` profile (K-907); the secrets' names are
exactly what the server reads; the retention numbers live only in deploy/retention.env; scripts parse and stop on errors.

    python3 tools/test_deploy.py
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEPLOY = ROOT / "deploy"
PINNED = re.compile(r"^[a-z0-9./_-]+:[A-Za-z0-9._-]+@sha256:[0-9a-f]{64}$")


def retention():
    return {k: int(v) for k, v in re.findall(r"^([A-Z_]+)=(\d+)$", (DEPLOY / "retention.env").read_text(), re.M)}


def catalog(name):
    return re.search(rf'^{name} = "([^"]+)"', (ROOT / "backend/gradle/libs.versions.toml").read_text(), re.M).group(1)


def compose():
    """The compose file as Docker Compose resolves it, with placeholder values for the two names it requires."""
    with tempfile.TemporaryDirectory() as project:
        Path(project, ".env").write_text("")
        out = subprocess.run(["docker", "compose", "--project-directory", project, "-f", str(DEPLOY / "compose.yaml"), "config", "--format", "json"],
                             env={"PATH": "/usr/local/bin:/usr/bin:/bin:/opt/homebrew/bin", "KEEL_DB_PASSWORD": "x", "KEEL_DOMAIN": "example.org"},
                             capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


class TheServices(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.config = compose()
        cls.services = cls.config["services"]

    def test_three_services(self):
        self.assertEqual(sorted(self.services), ["backend", "caddy", "postgres"])

    def test_images_by_version_and_digest_and_the_backend_is_the_released_one(self):
        self.assertEqual(self.services["backend"]["image"], "keel-backend:current")  # deploy/release.sh tags it
        for name in ("postgres", "caddy"):
            with self.subTest(service=name):
                self.assertRegex(self.services[name]["image"], PINNED)

    def test_postgresql_is_the_version_catalogs(self):
        self.assertTrue(self.services["postgres"]["image"].startswith(f"postgres:{catalog('postgres-image')}@"))

    def test_only_caddy_opens_ports_and_only_web_ones(self):
        for name, service in self.services.items():
            if name != "caddy":
                with self.subTest(service=name):
                    self.assertFalse(service.get("ports"))
        opened = {(p["published"], p["protocol"]) for p in self.services["caddy"]["ports"]}
        self.assertEqual(opened, {("80", "tcp"), ("443", "tcp"), ("443", "udp")})

    def test_postgresql_is_on_the_internal_network_only_which_has_no_way_out(self):
        self.assertEqual(set(self.services["postgres"]["networks"]), {"internal"})
        self.assertTrue(self.config["networks"]["internal"].get("internal"))
        self.assertFalse(self.config["networks"]["front"].get("internal"))

    def test_every_log_goes_to_journald(self):
        for name, service in self.services.items():
            with self.subTest(service=name):
                self.assertEqual(service.get("logging", {}).get("driver"), "journald")

    def test_no_service_can_gain_a_privilege_and_each_keeps_only_the_ones_it_needs(self):
        # K-1570: what a taken-over process could do inside its container. PostgreSQL's image starts as root, takes its data
        # folder over and drops to postgres; Caddy binds 80 and 443; the backend needs nothing and writes only to /tmp.
        needs = {"backend": [], "caddy": ["NET_BIND_SERVICE"], "postgres": ["CHOWN", "DAC_OVERRIDE", "FOWNER", "SETGID", "SETUID"]}
        for name, service in self.services.items():
            with self.subTest(service=name):
                self.assertEqual(service.get("cap_drop"), ["ALL"])
                self.assertEqual(sorted(service.get("cap_add") or []), needs[name])
                self.assertEqual(service.get("security_opt"), ["no-new-privileges:true"])
                self.assertTrue(service.get("mem_limit"), "one service cannot take the whole server's memory")
        self.assertTrue(self.services["backend"].get("read_only"))
        self.assertEqual(self.services["backend"].get("tmpfs"), ["/tmp"])

    def test_the_backend_runs_the_vps_profile_and_restarts(self):
        backend = self.services["backend"]
        self.assertEqual(backend["environment"]["SPRING_PROFILES_ACTIVE"], "prod")
        for name, service in self.services.items():
            with self.subTest(service=name):
                self.assertEqual(service.get("restart"), "unless-stopped")

    def test_the_secrets_names_are_what_the_server_and_compose_read(self):
        resources = ROOT / "backend/src/main/resources"
        read = set()
        for yml in resources.glob("application*.yml"):
            read |= set(re.findall(r"\$\{(KEEL_[A-Z0-9_]+)}", yml.read_text()))
        read -= set(self.services["backend"]["environment"])  # compose sets these itself
        read |= set(re.findall(r"\$\{(KEEL_[A-Z0-9_]+):\?", (DEPLOY / "compose.yaml").read_text()))
        listed = set(re.findall(r"^(KEEL_[A-Z0-9_]+)=$", (DEPLOY / "env.example").read_text(), re.M))
        self.assertEqual(sorted(listed), sorted(read))
        written = set(re.findall(r'printf "(KEEL_[A-Z0-9_]+)=', (DEPLOY / "init-env.sh").read_text()))
        self.assertEqual(sorted(written), sorted(listed), "init-env.sh writes every one")


class TheImage(unittest.TestCase):
    def setUp(self):
        self.dockerfile = (DEPLOY / "backend.Dockerfile").read_text()

    def test_base_images_by_version_and_digest_on_the_catalogs_java(self):
        froms = re.findall(r"^FROM (\S+)", self.dockerfile, re.M)
        self.assertEqual(len(froms), 2)
        java = catalog("java")
        for image in froms:
            with self.subTest(image=image):
                self.assertRegex(image, PINNED)
                self.assertRegex(image, rf"^eclipse-temurin:{java}\.")
        self.assertIn("-jdk-", froms[0])
        self.assertIn("-jre-", froms[1], "the server runs a JRE, not the compiler")

    def test_it_runs_as_a_user_not_root(self):
        users = re.findall(r"^USER (\S+)", self.dockerfile, re.M)
        self.assertEqual(users, ["keel"])

    def test_the_build_context_lets_in_only_data_and_backend(self):
        ignore = [l.strip() for l in (ROOT / ".dockerignore").read_text().splitlines() if l.strip() and not l.startswith("#")]
        self.assertEqual(ignore[0], "*", "everything is left out first")
        self.assertIn("!data/", ignore)
        self.assertIn("!backend/", ignore)


def staging():
    """compose.staging.yaml as Docker Compose resolves it, the way deploy/staging.sh calls it: deploy/ is in the project folder."""
    with tempfile.TemporaryDirectory() as project:
        Path(project, ".env").write_text("")
        Path(project, "deploy").symlink_to(DEPLOY)
        out = subprocess.run(["docker", "compose", "--project-directory", project, "-f", f"{project}/deploy/compose.staging.yaml", "config", "--format", "json"],
                             env={"PATH": "/usr/local/bin:/usr/bin:/bin:/opt/homebrew/bin", "KEEL_DB_PASSWORD": "x", "KEEL_DOMAIN": "example.org"},
                             capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


class Staging(unittest.TestCase):
    """K-1570, ADR-285: the environment between CI and production, on the same server and apart from production."""

    @classmethod
    def setUpClass(cls):
        cls.config = staging()
        cls.production = compose()
        cls.backend = cls.config["services"]["staging-backend"]

    def test_it_is_a_project_of_its_own_with_a_database_of_its_own(self):
        self.assertEqual(self.config["name"], "keel-staging")
        self.assertEqual(sorted(self.config["services"]), ["postgres", "staging-backend"])
        volumes = {v["name"] for v in self.config["volumes"].values()}
        self.assertFalse(volumes & {v["name"] for v in self.production["volumes"].values()}, "no volume is production's")

    def test_caddy_can_never_send_production_traffic_to_it(self):
        # Compose names a container after its service on every network. Caddy is on both front networks: two containers called
        # `backend` would share production's requests between them.
        self.assertNotIn("backend", self.config["services"])
        for service in self.config["services"].values():
            for network in service["networks"].values():
                self.assertNotIn("backend", (network or {}).get("aliases") or [])

    def test_it_shares_no_network_with_productions_backend_or_database(self):
        def names(config, services):
            return {config["networks"][n]["name"] for s in services for n in config["services"][s]["networks"]}
        mine = names(self.config, self.config["services"])
        self.assertFalse(mine & names(self.production, ["backend", "postgres"]))
        self.assertEqual(mine & names(self.production, ["caddy"]), {"keel_staging_front"}, "Caddy reaches it, on a network of its own")
        self.assertEqual(sorted(self.config["services"]["postgres"]["networks"]), ["internal"])
        self.assertIs(self.config["networks"]["internal"].get("internal"), True)

    def test_it_runs_productions_profile_but_holds_no_real_key(self):
        env = self.backend["environment"]
        self.assertEqual(env["SPRING_PROFILES_ACTIVE"], "prod", "what is tried is what production runs")
        self.assertEqual(env["KEEL_PRODUCTION"], "false", "no Apple key here")
        self.assertEqual(env["KEEL_COACH_PROVIDER"], "off")
        # An Apple token is good for whoever its client id names: with the app's own, one seen here would open an account there.
        self.assertRegex(env["KEEL_APPLE_CLIENT_ID"], r"\.staging$")
        for secret in ("KEEL_OPENAI_API_KEY", "KEEL_REVENUECAT_API_KEY"):
            self.assertEqual(env[secret], "", "no real key, whatever the file holds")
        subnet = self.production["networks"]["staging"]["ipam"]["config"][0]["subnet"]
        self.assertEqual(env["SERVER_TOMCAT_REMOTEIP_INTERNALPROXIES"], subnet)

    def test_the_same_database_release_and_the_same_hardening_as_production(self):
        self.assertEqual(self.config["services"]["postgres"]["image"], self.production["services"]["postgres"]["image"])
        for mine, theirs in (("staging-backend", "backend"), ("postgres", "postgres")):
            for key in ("cap_drop", "cap_add", "security_opt", "read_only", "tmpfs", "logging"):
                with self.subTest(service=mine, key=key):
                    self.assertEqual(self.config["services"][mine].get(key), self.production["services"][theirs].get(key))

    def test_it_can_never_take_productions_memory_or_processors(self):
        for name, service in self.config["services"].items():
            with self.subTest(service=name):
                self.assertFalse(service.get("ports"))
                self.assertLessEqual(int(service["mem_limit"]), 1024 ** 3)
                self.assertLessEqual(float(service["cpus"]), 1)

    def test_caddy_serves_it_under_its_own_name_and_search_engines_are_told_to_stay_out(self):
        caddyfile = (DEPLOY / "Caddyfile").read_text()
        block = re.search(r"(?ms)^staging\.keel-beta\.duckdns\.org \{\n(.*?)^\}", caddyfile).group(1)
        self.assertIn("reverse_proxy staging-backend:8080 {", block)
        self.assertIn('X-Robots-Tag "noindex, nofollow"', block)

    def test_no_production_data_is_ever_copied_into_it(self):
        script = (DEPLOY / "staging.sh").read_text()
        self.assertNotRegex(script, r"pg_dump|pg_restore|keel-postgres-1|/var/backups")


class StagingScript(unittest.TestCase):
    """deploy/staging.sh run for real against stand-ins for docker and curl."""

    def setUp(self):
        self.home = Path(tempfile.mkdtemp())
        self.deploy = self.home / "staging/deploy"
        self.deploy.mkdir(parents=True)
        (self.home / "bin").mkdir()
        for name in ("staging.sh", "compose.staging.yaml"):
            (self.deploy / name).write_bytes((DEPLOY / name).read_bytes())
        self.log = self.home / "calls.log"
        self.log.write_text("")
        self.stub("docker", '#!/bin/sh\necho "docker $*" >> "$FAKE_HOME/calls.log"\ncase "$*" in *inspect*IPAddress*) echo 172.30.251.3;; "image inspect"*) echo sha256:one;; esac\nexit 0\n')
        self.stub("curl", '#!/bin/sh\necho "curl $*" >> "$FAKE_HOME/calls.log"\n[ -e "$FAKE_HOME/down" ] && exit 22\nexit 0\n')
        self.stub("flock", "#!/bin/sh\nexit 0\n")

    def stub(self, name, text):
        path = self.home / "bin" / name
        path.write_text(text)
        path.chmod(0o755)

    def run_script(self, *args):
        env = {"PATH": f"{self.home / 'bin'}:/usr/bin:/bin", "FAKE_HOME": str(self.home), "KEEL_HOME": str(self.home),
               "KEEL_STAGING_WAIT": "1", "KEEL_STAGING_POLL": "1"}
        return subprocess.run(["bash", str(self.deploy / "staging.sh"), *args], env=env, capture_output=True, text=True)

    def test_its_secrets_are_made_on_the_server_once_and_never_printed(self):
        first = self.run_script("keel-backend:abc")
        self.assertEqual(first.returncode, 0, first.stderr)
        env = self.home / "staging/.env"
        self.assertEqual(env.stat().st_mode & 0o777, 0o600)
        values = dict(line.split("=", 1) for line in env.read_text().splitlines())
        self.assertEqual(sorted(values), ["KEEL_DB_PASSWORD", "KEEL_REVENUECAT_WEBHOOK_SECRET", "KEEL_SESSION_SECRET"])
        for value in values.values():
            self.assertGreaterEqual(len(value), 32)
            self.assertNotIn(value, first.stdout + first.stderr + self.log.read_text())
        kept = env.read_text()
        self.run_script("keel-backend:def")
        self.assertEqual(env.read_text(), kept, "PostgreSQL keeps the password it started with")

    def test_what_passed_is_written_down_only_after_it_answered(self):
        self.assertEqual(self.run_script("keel-backend:abc").returncode, 0)
        self.assertEqual((self.home / "staging/passed").read_text().strip(), "keel-backend:abc sha256:one", "the tag can move; the id cannot")
        (self.home / "down").write_text("")
        self.assertNotEqual(self.run_script("keel-backend:def").returncode, 0)
        self.assertFalse((self.home / "staging/passed").exists(), "a failed one leaves nothing production could take")

    def test_images_that_never_reached_production_do_not_pile_up(self):
        # Only a release prunes; commits that keep failing here would fill the disk production writes to.
        old, new = "keel-backend:" + "a" * 40, "keel-backend:" + "b" * 40
        self.stub("docker", '#!/bin/sh\necho "docker $*" >> "$FAKE_HOME/calls.log"\ncase "$*" in *inspect*IPAddress*) echo 172.30.251.3;; '
                            f'images*) printf "keel-backend:current\\nkeel-backend:previous\\nkeel-backend:staging\\n{old}\\n{new}\\n";; esac\nexit 0\n')
        self.assertEqual(self.run_script(new).returncode, 0)
        self.assertEqual([c for c in self.log.read_text().splitlines() if " rmi " in c], [f"docker rmi {old}"])

    def test_a_reset_empties_only_stagings_own_database(self):
        self.assertEqual(self.run_script("--reset").returncode, 0)
        downs = [c for c in self.log.read_text().splitlines() if " down" in c]
        self.assertEqual(len(downs), 1)
        self.assertIn("compose.staging.yaml down --volumes", downs[0])


class Retention(unittest.TestCase):
    def test_the_numbers_are_written_once(self):
        days = retention()
        self.assertEqual(set(days), {"BACKUP_KEEP_DAYS_SERVER", "BACKUP_KEEP_DAYS_MAC", "BACKUP_ALERT_HOURS", "LOG_KEEP_DAYS"})
        self.assertLessEqual(days["BACKUP_KEEP_DAYS_SERVER"], days["BACKUP_KEEP_DAYS_MAC"])

    def test_journald_keeps_the_logs_that_long(self):
        conf = (DEPLOY / "journald-keel.conf").read_text()
        self.assertEqual(re.findall(r"^MaxRetentionSec=(\S+)$", conf, re.M), [f"{retention()['LOG_KEEP_DAYS']}day"])

    def test_the_scripts_read_retention_env_and_write_no_number_of_days(self):
        for script, name in (("backup.sh", "BACKUP_KEEP_DAYS_SERVER"), ("mac/pull-backups.sh", "BACKUP_KEEP_DAYS_MAC")):
            text = (DEPLOY / script).read_text()
            with self.subTest(script=script):
                self.assertIn("retention.env", text)
                self.assertRegex(text, rf"-mmin \+\$\(\({name} \* 24 \* 60\)\)")
                self.assertNotRegex(text, r"-mtime")

    def test_caddy_keeps_no_access_log(self):
        caddyfile = (DEPLOY / "Caddyfile").read_text()
        directives = [l.strip() for l in caddyfile.splitlines() if l.strip() and not l.strip().startswith("#")]
        self.assertFalse([d for d in directives if re.match(r"log\b", d)])
        self.assertIn("reverse_proxy backend:8080 {", directives)

    def test_a_request_waits_out_a_release_instead_of_failing(self):
        # K-1578: a release restarts the backend; measured, 35 seconds of 502 each time.
        caddyfile = (DEPLOY / "Caddyfile").read_text()
        for backend in ("backend", "staging-backend"):
            block = re.search(rf"(?ms)^\treverse_proxy {backend}:8080 \{{\n(.*?)^\t\}}", caddyfile).group(1)
            self.assertIn("lb_try_duration 45s", block)
            self.assertIn("lb_try_interval 500ms", block)
            self.assertNotIn("lb_retry_match", block, "a request the backend has already seen is never sent twice")

    def test_caddy_trusts_no_forwarded_header_so_the_client_address_the_backend_counts_is_the_one_caddy_saw(self):
        # K-817: Caddy's reverse_proxy ignores a client's X-Forwarded-For unless trusted_proxies names its sender; none is
        # named, and the backend takes the header only from the Docker networks (application.yml, RateLimitConfigTests).
        caddyfile = (DEPLOY / "Caddyfile").read_text()
        directives = [l.strip() for l in caddyfile.splitlines() if l.strip() and not l.strip().startswith("#")]
        self.assertFalse([d for d in directives if re.search(r"trusted_proxies|X-Forwarded-For|client_ip_headers", d)])

    def test_the_front_network_is_pinned_and_it_is_the_only_one_the_backend_trusts_the_client_address_from(self):
        # K-817, ADR-082: the backend takes X-Forwarded-For only from a connection inside server.tomcat.remoteip.internal-proxies;
        # that must be exactly the front subnet, and only Caddy and the backend may be on it. The other sites on this server
        # (K-1010) are on `edge` with Caddy, where a taken-over one could name any address (K-1570, ADR-285).
        config = compose()
        ipam = config["networks"]["front"]["ipam"]["config"]
        self.assertEqual(len(ipam), 1)
        yml = (ROOT / "backend/src/main/resources/application.yml").read_text()
        trusted = re.search(r'^\s*internal-proxies:\s*"([^"]+)"', yml, re.M).group(1)
        self.assertEqual(trusted, ipam[0]["subnet"])
        self.assertEqual(config["services"]["backend"]["environment"]["SERVER_TOMCAT_REMOTEIP_INTERNALPROXIES"], trusted,
                         "an older image put back by a rollback trusts the same network")
        on = {net: sorted(n for n, s in config["services"].items() if net in s.get("networks", {})) for net in ("front", "edge")}
        self.assertEqual(on, {"front": ["backend", "caddy"], "edge": ["caddy"]})

    def test_caddy_imports_other_sites_read_only(self):
        caddyfile = (DEPLOY / "Caddyfile").read_text()
        self.assertIn("import /etc/caddy/sites/*.caddy", caddyfile.splitlines())
        mounts = {(v["source"], v["target"], v.get("read_only")) for v in compose()["services"]["caddy"]["volumes"]}
        self.assertIn(("/opt/sites", "/etc/caddy/sites", True), mounts)

    def test_the_backup_runs_daily_and_catches_up(self):
        timer = (DEPLOY / "keel-backup.timer").read_text()
        self.assertRegex(timer, r"(?m)^OnCalendar=\*-\*-\* \d\d:\d\d:00 UTC$")
        self.assertIn("Persistent=true", timer)

    def test_the_open_food_facts_subsets_are_refreshed_weekly_and_no_barcode_is_asked_of_it(self):
        # K-1448, ADR-100 Ek 10: the public dump weekly (as keel, catching up), the backend's own check after it; and V2: nothing in
        # the server asks Open Food Facts about a barcode (the dump is all that is ever downloaded).
        timer = (DEPLOY / "keel-off-refresh.timer").read_text()
        self.assertRegex(timer, r"(?m)^OnCalendar=Sun \*-\*-\* \d\d:\d\d:00 UTC$")
        self.assertIn("Persistent=true", timer)
        service = (DEPLOY / "keel-off-refresh.service").read_text()
        self.assertIn("User=keel", service)
        self.assertIn("ExecStart=/opt/keel/deploy/fetch-off.sh", service)
        known = subprocess.run([sys.executable, "-I", str(DEPLOY / "off_filter.py"), "--known"], capture_output=True, text=True, check=True)
        self.assertEqual(known.stdout.split(), ["GB", "TR", "US"])  # what fetch-off.sh may add from the disk; another region file is left as it is
        sources = "\n".join(p.read_text() for p in (ROOT / "backend/src/main").rglob("*.java"))
        self.assertNotRegex(sources, r"openfoodfacts\.(org|net)/api|world\.openfoodfacts")

    def test_the_backup_is_encrypted_before_it_is_written(self):
        backup = (DEPLOY / "backup.sh").read_text()
        self.assertRegex(backup, r"pg_dump [^|\n]*\| age -R /opt/keel/backup-recipient\.txt > ")


class Scripts(unittest.TestCase):
    SCRIPTS = sorted([p for p in DEPLOY.rglob("*.sh")] + [DEPLOY / "kc"])

    def test_they_parse_and_stop_on_the_first_error(self):
        self.assertGreater(len(self.SCRIPTS), 8)
        for script in self.SCRIPTS:
            with self.subTest(script=script.name):
                subprocess.run(["bash", "-n", str(script)], check=True)
                self.assertTrue(script.stat().st_mode & 0o111, "executable")
                if script.name != "kc":  # one exec line
                    self.assertIn("set -euo pipefail", script.read_text())

    def test_ssh_by_key_only_and_never_as_root(self):
        harden = (DEPLOY / "harden-ssh.sh").read_text()
        for line in ("PasswordAuthentication no", "KbdInteractiveAuthentication no", "PermitRootLogin no"):
            self.assertIn(line, harden)
        self.assertIn("sshd -t", harden, "a broken config is caught before the restart")

    def test_the_backup_user_can_only_read_the_backups(self):
        self.assertIn('restrict,command=\\"$rrsync -ro /var/backups/keel\\"', (DEPLOY / "provision.sh").read_text())

    def test_init_env_sends_every_value_down_ssh_and_prints_none(self):
        text = (DEPLOY / "init-env.sh").read_text()
        group = re.search(r"(?ms)^\{\n(.*?)^\} \| ssh ", text)
        self.assertIsNotNone(group, "the values are written inside one { … } | ssh group")
        outside = text[:group.start()] + text[group.end():]
        self.assertEqual(len(re.findall(r'printf "KEEL_', group.group(1))), 10)
        self.assertNotIn('printf "KEEL_', outside)
        self.assertIn("read -rsp", text, "the RevenueCat secret is not echoed while typed")
        self.assertIn("umask 077", text)

class TheReviewsFindings(unittest.TestCase):
    """K-901 security review (5 Oct): each finding is a test."""

    def test_the_container_user_can_read_the_food_data(self):
        # C1: the backend runs as uid 10001 (backend.Dockerfile), neither owner nor group of the bind mount.
        provision = (DEPLOY / "provision.sh").read_text()
        self.assertRegex(provision, r"install -d -m 755 [^\n]*/opt/keel/fdc")
        self.assertNotRegex(provision, r"install -d -m 750 [^\n]*/opt/keel/fdc")
        self.assertRegex(provision, r"install -d -m 755 [^\n]*/opt/keel/off")  # K-1042: the Open Food Facts file the same way

    def test_journald_is_the_only_log_and_drops_old_entries_daily(self):
        # C2: Ubuntu forwards journald to rsyslog (/var/log/syslog, weeks); the live journal file rotates monthly.
        conf = (DEPLOY / "journald-keel.conf").read_text()
        self.assertIn("ForwardToSyslog=no", conf)
        self.assertIn("MaxFileSec=1day", conf)
        provision = (DEPLOY / "provision.sh").read_text()
        target = re.search(r"/etc/systemd/journald\.conf\.d/(\S+\.conf)", provision).group(1)
        self.assertGreater(target, "syslog.conf", "drop-ins apply in name order; ours must come after Ubuntu's syslog.conf")
        self.assertIn("purge rsyslog", provision)
        self.assertIn("rm -f /var/log/syslog", provision)

    def test_postgresql_logs_no_row_and_no_statement(self):
        # I1: a failed insert's DETAIL holds the row (health values); the statement holds what was sent.
        command = compose()["services"]["postgres"].get("command") or []
        self.assertIn("log_error_verbosity=terse", command)
        self.assertIn("log_min_error_statement=panic", command)

    def test_ssh_is_hardened_only_after_a_key_login_worked(self):
        # I9: provision.sh copies keys but cannot know the Mac holds one; hardening is its own step, run after a check.
        self.assertNotIn("PermitRootLogin no", (DEPLOY / "provision.sh").read_text())
        harden = (DEPLOY / "harden-ssh.sh").read_text()
        self.assertIn("PermitRootLogin no", harden)
        self.assertIn("ssh -o BatchMode=yes", harden, "it logs in as keel with a key before closing anything")

    def test_only_the_two_users_with_a_key_may_ask_and_a_new_login_is_tried_after(self):
        # K-1575: a user added to the server later cannot log in from outside by accident.
        harden = (DEPLOY / "harden-ssh.sh").read_text()
        self.assertIn("\nAllowUsers keel keel-backup\n", harden)
        self.assertIn("\nX11Forwarding no\n", harden)
        self.assertGreater(harden.index("ControlPath=none"), harden.index("systemctl restart ssh"))
        self.assertGreater(harden.index("10-keel.conf.before /etc/ssh"), harden.index("ControlPath=none"), "refused: the old settings go back")
        self.assertIn("ControlMaster=yes", harden, "through a session opened before the change")

    def test_the_server_has_swap_that_survives_a_restart(self):
        provision = (DEPLOY / "provision.sh").read_text()
        self.assertIn("/swapfile none swap sw 0 0' >> /etc/fstab", provision)
        self.assertIn("vm.swappiness = 10", provision)

    def test_init_env_refuses_values_compose_would_mangle(self):
        # I8: an unquoted $ or ' #' cuts the value in compose's .env parser.
        self.assertIn("^[A-Za-z0-9._~+/=-]+$", (DEPLOY / "init-env.sh").read_text())
        self.assertIn("^[a-z0-9.-]+$", (DEPLOY / "init-env.sh").read_text(), "the domain too")

    def test_the_mac_copies_stay_out_of_time_machine_and_a_stale_backup_is_told(self):
        # I5, I6.
        pull = (DEPLOY / "mac/pull-backups.sh").read_text()
        self.assertIn("tmutil addexclusion", pull)
        self.assertIn("BACKUP_ALERT_HOURS", pull)
        self.assertIn("osascript", pull)

    def test_the_drill_compares_with_the_counts_taken_at_the_backup(self):
        # I7: live counts move after 02:30; the backup writes its own counts beside it.
        self.assertIn(".counts", (DEPLOY / "backup.sh").read_text())
        drill = (DEPLOY / "restore-drill.sh").read_text()
        self.assertIn(".counts", drill)
        self.assertIn("pg_isready -h 127.0.0.1", drill, "the image's first, socket-only server is not the real one")
        self.assertRegex(drill, r"--tmpfs /var/lib/postgresql:size=")
        self.assertIn("--memory", drill)


class Release(unittest.TestCase):
    """deploy/release.sh run for real against stand-ins for docker, curl, compose and sudo (I2, I3, I4)."""

    DOCKER = textwrap.dedent('''\
        #!/usr/bin/env python3
        import json, os, sys
        state_file = os.environ["FAKE_STATE"]
        state = json.load(open(state_file))
        a = sys.argv[1:]
        def save(): json.dump(state, open(state_file, "w"))
        def resolve(name): return state["tags"].get(name) or (name if name in state["tags"].values() else None)
        if a[:2] == ["image", "inspect"]:
            ref = resolve(a[-1])
            if not ref: sys.exit(1)
            if "-f" in a: print(ref)
            sys.exit(0)
        if a[0] == "tag":
            state["tags"][a[2]] = resolve(a[1]); save(); sys.exit(0)
        if a[0] == "rmi":
            state["tags"].pop(a[-1], None); save(); sys.exit(0)
        if a[0] == "images":
            print("\\n".join(t for t in state["tags"] if t.startswith("keel-backend:"))); sys.exit(0)
        if a[0] == "inspect":
            # A backend that crashes after /health answered restarts: each look sees one more restart.
            crashing = os.path.join(os.environ["FAKE_HOME"], "crashing")
            restarts = int(open(crashing).read() or 0) + 1 if os.path.exists(crashing) else 0
            if os.path.exists(crashing): open(crashing, "w").write(str(restarts))
            print(f"running {restarts}"); sys.exit(0)
        sys.exit(0)  # prune
        ''')

    def setUp(self):
        self.home = Path(tempfile.mkdtemp())
        (self.home / "deploy").mkdir()
        (self.home / "bin").mkdir()
        (self.home / "etc/systemd/system").mkdir(parents=True)
        (self.home / "etc/systemd/journald.conf.d").mkdir(parents=True)
        for name in ("release.sh", "Caddyfile", "keel-backup.service", "keel-backup.timer", "keel-off-refresh.service", "keel-off-refresh.timer",
                     "keel-check.service", "keel-check.timer",
                     "journald-keel.conf", "ci-deploy.sh"):
            (self.home / "deploy" / name).write_bytes((DEPLOY / name).read_bytes())
        (self.home / ".env").write_text("KEEL_DOMAIN=example.org\n")
        self.log = self.home / "calls.log"
        self.state = self.home / "state.json"
        self.state.write_text(json.dumps({"tags": {}}))
        self.stub("docker", self.DOCKER)
        # curl -f exits 22 on a 503. `down`: always; `starting`: for as many calls as the file says (the start's own work is not done).
        self.stub("curl", '#!/bin/sh\necho curl >> "$FAKE_HOME/curl.log"\n[ -e "$FAKE_HOME/down" ] && exit 22\n'
                          'if [ -s "$FAKE_HOME/starting" ]; then n=$(cat "$FAKE_HOME/starting"); '
                          'if [ "$n" -gt 0 ]; then echo $((n - 1)) > "$FAKE_HOME/starting"; exit 22; fi; fi\nexit 0\n')
        # sudo: logged, then run without the owner flags (the test is not root).
        self.stub("sudo", '#!/bin/bash\necho "sudo $*" >> "$FAKE_HOME/calls.log"\nargs=(); skip=0; for a in "$@"; do '
                          'if ((skip)); then skip=0; continue; fi; case $a in -o|-g) skip=1;; *) args+=("$a");; esac; done; "${args[@]}"\n')
        self.stub("flock", "#!/bin/sh\nexit 0\n")  # the server's util-linux; one release at a time is its job
        (self.home / "lib").mkdir()
        self.stub("systemctl", '#!/bin/sh\necho "systemctl $*" >> "$FAKE_HOME/calls.log"\n')
        kc = self.home / "deploy/kc"
        kc.write_text('#!/bin/sh\necho "kc $*" >> "$FAKE_HOME/calls.log"\n')
        kc.chmod(0o755)

    def stub(self, name, text):
        path = self.home / "bin" / name
        path.write_text(text)
        path.chmod(0o755)

    def tags(self):
        return json.loads(self.state.read_text())["tags"]

    def load(self, tag):
        """An image arrives just before its release (built by deploy.sh, loaded by K-902)."""
        state = json.loads(self.state.read_text())
        state["tags"][tag] = "sha256:" + tag.split(":")[1]
        self.state.write_text(json.dumps(state))

    def run_release(self, *args, down=False):
        if args and args[0].startswith("keel-backend:"):
            self.load(args[0])
        (self.home / "down").unlink(missing_ok=True)
        if down:
            (self.home / "down").write_text("")
        env = {"PATH": f"{self.home / 'bin'}:/usr/bin:/bin", "FAKE_STATE": str(self.state), "FAKE_HOME": str(self.home), "KEEL_HOME": str(self.home),
               "KEEL_ETC": str(self.home / "etc"), "KEEL_LIB": str(self.home / "lib"), "KEEL_RELEASE_WAIT": "5", "KEEL_RELEASE_SETTLE": "0", "KEEL_RELEASE_POLL": "0"}
        return subprocess.run(["bash", str(self.home / "deploy/release.sh"), *args], env=env, capture_output=True, text=True)

    def test_a_first_release_has_no_previous(self):
        self.assertEqual(self.run_release("keel-backend:new").returncode, 0)
        self.assertEqual(self.tags()["keel-backend:current"], "sha256:new")
        self.assertNotIn("keel-backend:previous", self.tags())

    def test_a_release_keeps_what_was_current_as_previous_and_prunes_the_rest(self):
        self.run_release("keel-backend:older")
        self.run_release("keel-backend:old")
        self.load("keel-backend:stale")  # built once, never released
        self.assertEqual(self.run_release("keel-backend:new").returncode, 0)
        tags = self.tags()
        self.assertEqual((tags["keel-backend:current"], tags["keel-backend:previous"]), ("sha256:new", "sha256:old"))
        self.assertNotIn("keel-backend:older", tags, "images neither current nor previous are removed (disk)")
        self.assertNotIn("keel-backend:stale", tags)

    def test_the_image_staging_runs_is_not_pruned(self):
        # K-1570: staging may run a commit that never reached production; removing a running image's tag would fail the release.
        self.load("keel-backend:staging")
        self.assertEqual(self.run_release("keel-backend:one").returncode, 0)
        self.assertIn("keel-backend:staging", self.tags())

    def test_releasing_the_current_image_again_keeps_the_previous(self):
        self.run_release("keel-backend:old")
        self.run_release("keel-backend:new")
        self.run_release("keel-backend:new")
        self.assertEqual(self.tags()["keel-backend:previous"], "sha256:old")

    def test_a_failed_release_leaves_current_and_previous_as_they_were(self):
        self.run_release("keel-backend:older")
        self.run_release("keel-backend:old")
        self.assertNotEqual(self.run_release("keel-backend:new", down=True).returncode, 0)
        tags = self.tags()
        self.assertEqual((tags["keel-backend:current"], tags["keel-backend:previous"]), ("sha256:old", "sha256:older"))

    def test_a_compose_that_fails_puts_the_old_image_back_too(self):
        # Compose itself can stop halfway (a network, a limit, a name): set -e left the new image as current and nothing running.
        self.run_release("keel-backend:one")
        kc = self.home / "deploy/kc"
        kc.write_text('#!/bin/sh\necho "kc $*" >> "$FAKE_HOME/calls.log"\ncase "$*" in *--remove-orphans*) exit 1;; esac\n')
        before = self.tags()
        self.assertEqual(self.run_release("keel-backend:two").returncode, 1)
        self.assertEqual(self.tags()["keel-backend:current"], before["keel-backend:current"])
        self.assertEqual(self.log.read_text().splitlines()[-1], "kc up -d", "the old one is started again")

    def test_a_backend_that_restarts_after_answering_fails_the_release(self):
        # I2: /health answers before the start's own work is done; a crash after it shows as a restart.
        self.run_release("keel-backend:old")
        (self.home / "crashing").write_text("")
        self.assertNotEqual(self.run_release("keel-backend:new").returncode, 0)
        self.assertEqual(self.tags()["keel-backend:current"], "sha256:old")

    def test_a_start_that_is_still_working_answers_503_and_the_release_waits_for_200(self):
        # K-908: /health is 503 until the FoodData Central import is done; curl -f turns that into a failed look, and the release goes on looking.
        self.run_release("keel-backend:old")
        (self.home / "curl.log").unlink(missing_ok=True)
        (self.home / "starting").write_text("3")
        result = self.run_release("keel-backend:new")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.tags()["keel-backend:current"], "sha256:new")
        self.assertEqual((self.home / "starting").read_text().strip(), "0", "all three 503s were looked at")
        self.assertGreaterEqual((self.home / "curl.log").read_text().count("curl"), 5, "three 503s, the 200, the settle check")

    def test_a_start_that_never_gets_ready_fails_within_the_bounded_wait_and_puts_the_old_image_back(self):
        self.run_release("keel-backend:old")
        (self.home / "starting").write_text("1000")
        self.assertNotEqual(self.run_release("keel-backend:new").returncode, 0)
        self.assertEqual(self.tags()["keel-backend:current"], "sha256:old")

    def test_a_start_whose_runner_failed_does_not_wait_out_the_clock(self):
        # K-908: a runner that throws ends the process (the start fails, the context closes); Docker restarts it. Waiting
        # the whole 300 s for a container that has already crashed is waiting for nothing: the restart ends the wait.
        self.run_release("keel-backend:old")
        (self.home / "crashing").write_text("")
        (self.home / "starting").write_text("1000")
        (self.home / "curl.log").unlink(missing_ok=True)
        self.assertNotEqual(self.run_release("keel-backend:new").returncode, 0)
        self.assertEqual(self.tags()["keel-backend:current"], "sha256:old")
        self.assertLessEqual((self.home / "curl.log").read_text().count("curl"), 2, "gave up at the first restart")

    def test_the_settle_wait_is_short_now_that_health_means_ready(self):
        # K-908: the settle wait only catches a crash after readiness; the start's own work is behind /health now.
        default = re.search(r"KEEL_RELEASE_SETTLE:-(\d+)", (DEPLOY / "release.sh").read_text())
        self.assertLessEqual(int(default.group(1)), 10)

    def test_a_rollback_swaps_so_it_can_be_undone(self):
        self.run_release("keel-backend:old")
        self.run_release("keel-backend:new")
        self.assertEqual(self.run_release("--rollback").returncode, 0)
        tags = self.tags()
        self.assertEqual((tags["keel-backend:current"], tags["keel-backend:previous"]), ("sha256:old", "sha256:new"))

    def test_caddy_is_recreated_when_its_file_changed_and_only_then(self):
        self.run_release("keel-backend:old")
        self.log.write_text("")
        self.run_release("keel-backend:new")
        self.assertNotIn("--force-recreate", self.log.read_text())
        (self.home / "deploy/Caddyfile").write_text("changed\n")
        self.run_release("keel-backend:old")
        self.assertIn("up -d --force-recreate --no-deps caddy", self.log.read_text())

    def test_one_release_at_a_time(self):
        self.assertIn("flock", (DEPLOY / "release.sh").read_text())

    def test_what_runs_is_written_down_for_the_next_deploy(self):
        self.run_release("keel-backend:old")
        self.run_release("keel-backend:new")
        self.assertEqual((self.home / "release-current").read_text().strip(), "keel-backend:new")
        self.run_release("keel-backend:newer", down=True)
        self.assertEqual((self.home / "release-current").read_text().strip(), "keel-backend:new", "a failed release changes nothing")
        self.run_release("--rollback")
        self.assertEqual((self.home / "release-current").read_text().strip(), "keel-backend:old")

    def test_host_files_reach_the_host_when_they_change(self):
        self.run_release("keel-backend:new")
        self.assertEqual((self.home / "etc/systemd/journald.conf.d/zz-keel.conf").read_text(), (DEPLOY / "journald-keel.conf").read_text())
        self.assertTrue((self.home / "etc/systemd/system/keel-backup.timer").is_file())
        self.assertTrue((self.home / "etc/systemd/system/keel-off-refresh.timer").is_file())
        self.assertIn("systemctl daemon-reload", self.log.read_text())
        # Asked on every release, files changed or not (Codex review of K-1448): a timer left disabled is enabled again.
        self.assertIn("systemctl is-enabled --quiet keel-off-refresh.timer", self.log.read_text())
        forced = self.home / "lib/ci-deploy"
        self.assertEqual(forced.read_bytes(), (DEPLOY / "ci-deploy.sh").read_bytes())
        self.assertTrue(forced.stat().st_mode & 0o111)


class Stand(unittest.TestCase):
    """A script of deploy/ run for real in a folder of its own, against stand-ins for the commands it calls."""

    def setUp(self):
        self.home = Path(tempfile.mkdtemp())
        (self.home / "bin").mkdir()
        self.log = self.home / "calls.log"
        self.log.write_text("")

    def stub(self, name, body):
        path = self.home / "bin" / name
        path.write_text(f"#!/bin/bash\n{body}\n")
        path.chmod(0o755)

    def run_it(self, script, *args, **env):
        return subprocess.run(["bash", str(script), *args], capture_output=True, text=True,
                              env={"PATH": f"{self.home / 'bin'}:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin", "HOME": str(self.home), "FAKE_HOME": str(self.home), **env})


class TheServerLooksAtItself(Stand):
    """K-1572: deploy/check.sh. Everything well writes an empty status; each trouble is one line, naming no one."""

    def setUp(self):
        super().setUp()
        (self.home / "deploy").mkdir()
        for name in ("watch.env", "retention.env"):
            (self.home / "deploy" / name).write_bytes((DEPLOY / name).read_bytes())
        self.backups = self.home / "backups"
        self.backups.mkdir()
        (self.backups / "keel-now.dump.age").write_text("x")
        (self.home / "meminfo").write_text("MemTotal: 8000 kB\nMemFree: 100 kB\nMemAvailable: 4000 kB\n")
        (self.home / "uptime").write_text("864000.00 1.00\n")  # ten days
        self.stub("df", "printf 'Use%%\\n %s%%\\n' \"${FAKE_DISK:-16}\"")
        self.stub("docker", 'case "$*" in *"${FAKE_STOPPED:-none}"*) echo exited;; *) echo running;; esac')
        self.stub("systemctl", '[[ $* == *"${FAKE_FAILED:-none}"* ]]')
        self.stub("journalctl", 'for ((i = 0; i < ${FAKE_ERRORS:-0}; i++)); do echo "2026-12-25T10:00:00Z ERROR 1 --- keel : failure error_code=X"; done; echo "2026-12-25T10:00:00Z  WARN 1 --- an ERROR in words"')
        self.stub("chgrp", "exit 0")

    def status(self, **env):
        out = self.run_it(DEPLOY / "check.sh", KEEL_HOME=str(self.home), KEEL_BACKUPS=str(self.backups), KEEL_MEMINFO=str(self.home / "meminfo"),
                          KEEL_UPTIME=str(self.home / "uptime"), KEEL_REBOOT_REQUIRED=str(self.home / "reboot-required"), **env)
        self.assertEqual(out.returncode, 0, out.stderr)
        return (self.backups / "status").read_text().splitlines()

    def test_a_well_server_writes_an_empty_status(self):
        self.assertEqual(self.status(), [])

    def test_each_trouble_is_one_line(self):
        for env, line in (({"FAKE_DISK": "91"}, "the disk is 91% full"), ({"FAKE_STOPPED": "keel-caddy-1"}, "keel-caddy-1 is exited"),
                          ({"FAKE_FAILED": "keel-backup.service"}, "keel-backup.service failed"),
                          ({"FAKE_ERRORS": "3"}, "the backend logged 3 errors in the last hour")):
            with self.subTest(line=line):
                self.assertEqual(self.status(**env), [line])
        (self.home / "meminfo").write_text("MemTotal: 8000 kB\nMemAvailable: 400 kB\n")
        self.assertEqual(self.status(), ["only 5% of the memory is free"])

    def test_a_database_that_runs_but_answers_no_one_is_told(self):
        self.stub("docker", 'case "$*" in *postgres*) echo "running unhealthy";; *) echo running;; esac')
        self.assertEqual(self.status(), ["keel-postgres-1 is running unhealthy"])

    def test_an_old_backup_and_a_restart_left_waiting_are_told(self):
        old = 1_700_000_000
        os.utime(self.backups / "keel-now.dump.age", (old, old))
        (self.home / "reboot-required").write_text("")
        self.assertEqual(self.status(), ["no backup in the last 26 hours", "security updates wait for a restart; the server has been up 10 days"])
        (self.home / "uptime").write_text("86400.00 1.00\n")
        self.assertEqual(self.status(), ["no backup in the last 26 hours"], "a restart is not asked for the day after an update")

    def test_it_runs_hourly_on_the_host_and_stays_enabled(self):
        self.assertIn("ExecStart=/opt/keel/deploy/check.sh", (DEPLOY / "keel-check.service").read_text())
        self.assertIn("OnCalendar=hourly", (DEPLOY / "keel-check.timer").read_text())
        release = (DEPLOY / "release.sh").read_text()
        for unit in ("keel-check.service", "keel-check.timer"):
            self.assertIn(f'host_file {unit} "$etc/systemd/system/{unit}"', release)


class TheMacTells(Stand):
    """K-1572: the hourly pull also takes the server's own report, and says a trouble once a day, not once an hour."""

    def setUp(self):
        super().setUp()
        self.stub("tmutil", "exit 0")
        self.stub("osascript", 'echo "$*" >> "$FAKE_HOME/calls.log"')
        # The pull: a fresh backup and whatever the server's status says.
        self.stub("rsync3", 'if [[ $1 == --version ]]; then echo "rsync  version 3.4.1"; exit 0; fi\necho "$*" >> "$FAKE_HOME/rsync.log"\n'
                            'touch "$HOME/KeelBackups/keel-new.dump.age"; cp -p "$FAKE_HOME/server-status" "$HOME/KeelBackups/status" 2>/dev/null || true')

    def pull(self):
        out = self.run_it(DEPLOY / "mac/pull-backups.sh", KEEL_RSYNC=str(self.home / "bin/rsync3"))
        return out.returncode, self.log.read_text().splitlines()

    def test_a_well_server_is_quiet(self):
        (self.home / "server-status").write_text("")
        self.assertEqual(self.pull(), (0, []))
        self.assertIn("--include=status", (self.home / "rsync.log").read_text())

    def test_a_trouble_is_told_once_and_again_only_when_it_changes(self):
        (self.home / "server-status").write_text("the disk is 91% full\n")
        for _ in range(3):
            code, told = self.pull()
        self.assertEqual(code, 0, "the backup itself came")
        self.assertEqual(len(told), 1)
        self.assertIn("the disk is 91% full", told[0])
        (self.home / "server-status").write_text("the disk is 95% full\n")
        self.assertEqual(len(self.pull()[1]), 2)

    def test_a_report_that_stopped_coming_is_told(self):
        status = self.home / "server-status"
        status.write_text("")
        os.utime(status, (1_700_000_000, 1_700_000_000))
        self.assertIn("has not reported", self.pull()[1][0])

    def test_a_pull_that_cannot_reach_the_server_still_looks_at_the_age_of_what_is_here(self):
        # A refused key ended the script before it looked: neither backups nor reports came, and nobody was told.
        self.stub("rsync3", '[[ $1 == --version ]] && { echo "rsync  version 3.4.1"; exit 0; }\nexit 255')
        (self.home / "KeelBackups").mkdir()
        fresh = self.home / "KeelBackups/keel-old.dump.age"
        fresh.write_text("x")
        code, told = self.pull()
        self.assertNotEqual(code, 0)
        self.assertEqual(told, [], "the Mac may only be off the network")
        old = int(__import__("time").time()) - 30 * 3600
        os.utime(fresh, (old, old))
        self.assertIn("No backup newer than 26 hours", self.pull()[1][0])

    def test_what_the_server_wrote_never_runs_as_a_script(self):
        (self.home / "server-status").write_text('x" & (do shell script "touch /tmp/owned") & "\n')
        told = self.pull()[1][0]
        self.assertNotIn('"', told.split("display notification", 1)[1].split('with title')[0].strip().strip('"'))

    def test_it_is_installed_apart_from_any_checkout(self):
        # It ran from a checkout 192 commits behind: what was merged never reached it.
        install = (DEPLOY / "mac/install-pull.sh").read_text()
        self.assertIn("Library/Application Support/keel", install)
        for name in ("retention.env", "watch.env", "pull-backups.sh"):
            self.assertIn(name, install)


class TheOutsideLook(Stand):
    """K-1572: smoke.sh and the scheduled workflow that asks production from outside."""

    def setUp(self):
        super().setUp()
        self.stub("curl", '[[ -e $FAKE_HOME/down ]] && { echo "curl: (6) Could not resolve host" >&2; exit 6; }\nurl=${@: -1}\ncase $url in http://*) printf 308;; */health) printf 200;; */actuator) printf 404;; *) printf "${FAKE_STRANGER:-401}";; esac')
        self.stub("openssl", 'if [[ $1 == s_client ]]; then echo certificate; else cat >/dev/null; [[ ! -e $FAKE_HOME/ending ]]; fi')

    def smoke(self, **env):
        return self.run_it(DEPLOY / "smoke.sh", "https://example.org", **env)

    def test_it_passes_only_when_every_answer_is_the_expected_one(self):
        out = self.smoke()
        self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
        self.assertNotEqual(self.smoke(FAKE_STRANGER="200").returncode, 0, "a stranger who is let in fails it")
        (self.home / "ending").write_text("")
        self.assertEqual(self.smoke().returncode, 0, "a release is not taken back for a certificate that ends in two weeks")
        out = self.run_it(DEPLOY / "smoke.sh", "https://example.org", "--certificate")
        self.assertNotEqual(out.returncode, 0)
        self.assertIn("certificate", out.stdout)
        (self.home / "ending").unlink()
        (self.home / "down").write_text("")
        out = self.smoke()
        self.assertNotEqual(out.returncode, 0)
        self.assertIn("Could not resolve host", out.stdout, "why there is no answer is said")

    def test_production_is_asked_on_a_schedule_under_both_its_names_with_no_secret(self):
        watch = (ROOT / ".github/workflows/watch.yml").read_text()
        self.assertRegex(watch, r"(?m)^  schedule:\n    - cron: ")
        for name in ("https://api.getlure.xyz", "https://keel-beta.duckdns.org"):
            self.assertIn(name, watch)
        for call in re.findall(r"deploy/smoke\.sh [^;|\n]*", watch):
            self.assertIn("--certificate", call)
        self.assertNotIn("secrets.", watch)
        self.assertRegex(watch, r"(?m)^permissions:\n  contents: read$")
        for uses in re.findall(r"uses: (\S+)", watch):
            self.assertRegex(uses, r"@[0-9a-f]{40}$")

    def test_the_numbers_are_written_once(self):
        names = set(re.findall(r"^([A-Z_]+)=\d+$", (DEPLOY / "watch.env").read_text(), re.M))
        read = set()
        for script in ("check.sh", "smoke.sh", "mac/pull-backups.sh"):
            read |= set(re.findall(r"\b([A-Z]+_ALERT_[A-Z_]+|[A-Z]+_ALERT_[A-Z]+)\b", (DEPLOY / script).read_text()))
        self.assertEqual(names, read - {"BACKUP_ALERT_HOURS"}, "each is read, none is written elsewhere")


class TheRestoreDrill(unittest.TestCase):
    """K-1574: the database grew past the drill's fixed 1 GB, so it could only have failed."""

    def test_its_room_follows_the_databases_size_and_never_production_out_of_memory(self):
        drill = (DEPLOY / "restore-drill.sh").read_text()
        self.assertIn("pg_database_size", drill)
        self.assertIn("MemAvailable", drill)
        self.assertNotIn("KEEL_DRILL_MEMORY:-1g", drill)
        self.assertIn("--memory $memory --memory-swap $memory", drill, "the opened backup is never written to the server's swap")
        self.assertLess(drill.index("MemAvailable"), drill.index("docker run"), "asked before anything starts")

    def test_what_the_server_answers_is_a_number_before_the_mac_counts_with_it(self):
        # Bash evaluates a name inside (( )): an answer like `a[$(command)]` from a taken-over server would run on the Mac.
        drill = (DEPLOY / "restore-drill.sh").read_text()
        self.assertIn("[[ $need =~ ^[0-9]+$ && $free =~ ^[0-9]+$ ]]", drill)
        self.assertLess(drill.index("[[ $need =~"), drill.index("((free >="))


class TheLiveRunsFindings(unittest.TestCase):
    """What the first real run on the VPS found (6 Oct): each finding is a test."""

    def test_the_table_counts_query_is_written_once_and_never_nests_dollar_quotes(self):
        # The first backup wrote an empty .counts: $$…$$ inside $$…$$ closed early, and psql still exited 0.
        query = (DEPLOY / "table-counts.sql").read_text()
        self.assertNotIn("$$", query, "one tag per level: $f$ outside, $s$ inside")
        self.assertIn("\\gexec", query)
        for script in ("backup.sh", "restore-drill.sh"):
            with self.subTest(script=script):
                text = (DEPLOY / script).read_text()
                self.assertIn("table-counts.sql", text)
                self.assertNotIn("select format(", text, "the query lives in table-counts.sql only")

    def test_every_psql_stops_on_the_first_error(self):
        for script in ("backup.sh", "restore-drill.sh"):
            text = (DEPLOY / script).read_text()
            for call in re.findall(r"psql[^\n]*", text):
                with self.subTest(script=script, call=call):
                    self.assertIn("-v ON_ERROR_STOP=1", call)

    def test_an_empty_count_fails_the_backup(self):
        self.assertRegex((DEPLOY / "backup.sh").read_text(), r"\[\[ -s [^\]]*counts\.part\" \]\]")

    def test_the_mac_pulls_with_rsync_3_not_openrsync(self):
        # macOS's /usr/bin/rsync is openrsync (protocol 29); the server's rrsync refuses its command line.
        pull = (DEPLOY / "mac/pull-backups.sh").read_text()
        self.assertIn("/opt/homebrew/bin/rsync", pull)
        self.assertIn("version 3", pull)
        self.assertNotRegex(pull, r"(?m)^rsync ")
        # Under pipefail, `rsync --version | head -1` fails: head closes the pipe early and rsync dies of SIGPIPE.
        self.assertNotRegex(pull, r"--version[^\n]*\| *head")

    def test_the_backend_has_room_above_its_idle_memory(self):
        # Idle after the first start: 918 MiB of a 1 GiB limit (the JVM keeps what it took).
        limit = compose()["services"]["backend"]["mem_limit"]
        self.assertGreaterEqual(int(limit), 1536 * 1024 * 1024)

    @unittest.skipUnless(os.environ.get("CI") or subprocess.run(["docker", "info"], capture_output=True).returncode == 0,
                         "needs a Docker daemon (CI has one)")
    def test_the_table_counts_query_runs_on_the_real_postgresql(self):
        image = re.search(r"image: (postgres:\S+)", (DEPLOY / "compose.yaml").read_text()).group(1)
        name = "keel-counts-test"
        subprocess.run(["docker", "rm", "-f", name], capture_output=True)
        subprocess.run(["docker", "run", "-d", "--rm", "--name", name, "-e", "POSTGRES_HOST_AUTH_METHOD=trust", image], check=True, capture_output=True)
        try:
            for _ in range(60):
                if subprocess.run(["docker", "exec", name, "pg_isready", "-h", "127.0.0.1", "-q"]).returncode == 0:
                    break
                subprocess.run(["sleep", "1"])
            setup = "create schema s; create table s.t (x int); insert into s.t values (1), (2); create table public.u (y int);"
            subprocess.run(["docker", "exec", name, "psql", "-h", "127.0.0.1", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-c", setup], check=True, capture_output=True)
            out = subprocess.run(["docker", "exec", "-i", name, "psql", "-h", "127.0.0.1", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-At"],
                                 input=(DEPLOY / "table-counts.sql").read_text(), capture_output=True, text=True, check=True).stdout
            self.assertEqual(out.split(), ["public.u|0", "s.t|2"])
        finally:
            subprocess.run(["docker", "rm", "-f", name], capture_output=True)

class ContinuousDeployment(unittest.TestCase):
    """K-902: a merge to main → CI green → image → the VPS, through a key that can do only that."""

    def setUp(self):
        self.workflow = (ROOT / ".github/workflows/deploy.yml").read_text()

    def test_it_runs_only_after_ci_passed_on_a_push_to_main(self):
        self.assertRegex(self.workflow, r"(?ms)^on:\n  workflow_run:\n    workflows: \[CI\]\n    types: \[completed\]\n    branches: \[main\]\n")
        self.assertIn("github.event.workflow_run.conclusion == 'success'", self.workflow)
        self.assertIn("github.event.workflow_run.event == 'push'", self.workflow)
        self.assertIn("ref: ${{ github.event.workflow_run.head_sha }}", self.workflow, "the commit CI tested, not main's newest")

    def test_one_at_a_time_never_cancelled_halfway(self):
        self.assertRegex(self.workflow, r"(?m)^concurrency:\n  group: deploy\n  cancel-in-progress: false$")

    def test_its_secrets_live_in_the_production_environment_and_reach_no_command_line(self):
        self.assertIn("environment: production", self.workflow)
        self.assertRegex(self.workflow, r"(?m)^permissions:\n  contents: read$")
        runs = re.findall(r"(?ms)^ +run: \|\n(.*?)(?=^ +- |\Z)", self.workflow)
        self.assertTrue(runs)
        for run in runs:
            self.assertNotIn("${{", run, "contexts and secrets go through env:, never pasted into a script")
            self.assertNotIn("set -x", run)
        self.assertEqual(sorted(set(re.findall(r"secrets\.([A-Z_]+)", self.workflow))), ["KEEL_DEPLOY_SSH_KEY"])
        self.assertEqual(sorted(set(re.findall(r"vars\.([A-Z_]+)", self.workflow))), ["KEEL_DEPLOY_HOST", "KEEL_DEPLOY_KNOWN_HOSTS"])
        self.assertIn("StrictHostKeyChecking=yes", self.workflow, "the server's key is pinned")

    def test_actions_are_pinned_to_a_commit(self):
        for uses in re.findall(r"uses: (\S+)", self.workflow):
            with self.subTest(uses=uses):
                self.assertRegex(uses, r"@[0-9a-f]{40}$")

    def test_the_ci_key_can_run_the_forced_command_only_from_a_place_it_cannot_write(self):
        authorize = (DEPLOY / "authorize-ci.sh").read_text()
        self.assertIn('restrict,command=\\"/usr/local/lib/keel/ci-deploy\\"', authorize)
        self.assertIn("sudo install -o root -g root -m 755", authorize)
        self.assertIn("host_file ci-deploy.sh \"$lib/ci-deploy\" 755", (DEPLOY / "release.sh").read_text(), "a merged change reaches it, as root's")

    def test_the_runner_sends_an_image_and_a_commit_id_only(self):
        self.assertNotIn("git archive", self.workflow)
        self.assertIn('| ssh vps stage "$COMMIT"', self.workflow)

    def test_production_gets_the_image_staging_ran_and_only_after_staging_answered(self):
        # K-1571, ADR-285: built once; staged, asked from outside, promoted (the server asks production and goes back if it must).
        order = ["docker build ", "ssh vps stage ", "smoke.sh https://staging.keel-beta.duckdns.org", 'ssh vps promote "$COMMIT"']
        at = [self.workflow.index(step) for step in order]
        self.assertEqual(at, sorted(at))
        for step in order:
            self.assertEqual(self.workflow.count(step), 1, step)
        self.assertNotIn("continue-on-error", self.workflow)
        self.assertNotRegex(self.workflow, r"if: .*(always|failure)\(", "a step after a failed one does not run")

    def test_every_step_stops_on_a_broken_pipe(self):
        self.assertRegex(self.workflow, r"(?m)^defaults:\n  run:\n    shell: bash$")

    def test_an_unreadable_running_commit_fails_the_job_instead_of_skipping(self):
        self.assertRegex(self.workflow, r"merge-base --is-ancestor[^\n]*\|\| status=\$\?")
        self.assertIn('[ "$status" -eq 1 ]', self.workflow)

    def test_an_older_commit_is_not_deployed_over_a_newer_one(self):
        self.assertIn("git merge-base --is-ancestor", self.workflow)

    def test_a_commit_that_changes_nothing_the_server_runs_is_not_deployed(self):
        # Plans and documents go to main directly (CLAUDE.md › Git): they restart nothing.
        self.assertIn('git diff --quiet "$released" "$COMMIT" -- backend data deploy', self.workflow)


class CiDeployCommand(unittest.TestCase):
    """deploy/ci-deploy.sh, the CI key's forced command, run for real: a local git repository stands in for GitHub, stand-ins
    for docker and release.sh record what is called. The CI key sends only an image and a commit id (K-902 security review)."""

    def setUp(self):
        self.home = Path(tempfile.mkdtemp())
        (self.home / "bin").mkdir()
        self.log = self.home / "calls.log"
        self.log.write_text("")
        self.stub("docker", '#!/bin/sh\nif [ "$1 $2" = "image inspect" ]; then cat "$FAKE_HOME/image-id" 2>/dev/null || echo sha256:one; exit 0; fi\n'
                            'echo "docker $*" >> "$FAKE_HOME/calls.log"; cat >/dev/null; [ ! -e "$FAKE_HOME/load-fails" ]\n')
        self.stub("flock", '#!/bin/sh\n[ ! -e "$FAKE_HOME/busy" ]\n')  # the server's util-linux
        # The "GitHub" repository: main with two commits, and a branch that is not main.
        self.origin = self.home / "origin"
        self.git("init", "-q", "-b", "main", str(self.origin))
        self.first = self.commit("one")
        self.second = self.commit("two")
        self.git("-C", str(self.origin), "checkout", "-q", "-b", "elsewhere")
        self.stray = self.commit("stray")
        self.git("-C", str(self.origin), "checkout", "-q", "main")

    def git(self, *args):
        return subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *args], check=True, capture_output=True, text=True).stdout.strip()

    def commit(self, marker):
        deploy = self.origin / "deploy"
        deploy.mkdir(exist_ok=True)
        (deploy / "marker").write_text(marker)
        release = deploy / "release.sh"
        release.write_text(f'#!/bin/sh\necho "release {marker} $*" >> "$FAKE_HOME/calls.log"\n')
        release.chmod(0o755)
        for name, body in (("staging.sh", f'echo "staging {marker} $*" >> "$FAKE_HOME/calls.log"; echo "$1 sha256:one" > "$KEEL_HOME/staging/passed"'),
                           ("smoke.sh", f'echo "smoke {marker} $*" >> "$FAKE_HOME/calls.log"; [ ! -e "$FAKE_HOME/smoke-fails" ]'),
                           ("kc", f'echo "kc {marker} $*" >> "$FAKE_HOME/calls.log"')):
            (deploy / name).write_text(f"#!/bin/sh\n{body}\n")
            (deploy / name).chmod(0o755)
        self.git("-C", str(self.origin), "add", "-A")
        self.git("-C", str(self.origin), "commit", "-q", "-m", marker)
        return self.git("-C", str(self.origin), "rev-parse", "HEAD")

    def stub(self, name, text):
        path = self.home / "bin" / name
        path.write_text(text)
        path.chmod(0o755)

    def image(self, *tags):
        """`docker save | gzip` of an image with these tags: what matters is its manifest."""
        folder = Path(tempfile.mkdtemp())
        (folder / "manifest.json").write_text(json.dumps([{"Config": "c.json", "RepoTags": list(tags), "Layers": []}]))
        tar = subprocess.run(["tar", "-c", "-C", str(folder), "manifest.json"], capture_output=True, check=True).stdout
        return subprocess.run(["gzip", "-c"], input=tar, capture_output=True, check=True).stdout

    def run_command(self, command, stdin=b""):
        env = {"PATH": f"{self.home / 'bin'}:/usr/bin:/bin:/opt/homebrew/bin", "FAKE_HOME": str(self.home), "KEEL_HOME": str(self.home),
               "KEEL_REPOSITORY": str(self.origin), "SSH_ORIGINAL_COMMAND": command}
        return subprocess.run(["bash", str(DEPLOY / "ci-deploy.sh")], env=env, input=stdin, capture_output=True)

    def calls(self):
        return self.log.read_text().splitlines()

    def test_anything_but_its_commands_is_refused_before_anything_runs(self):
        sha = self.second
        for command in ("", "bash", "stage 123", f"stage {sha};id", "stage $(id)", f"stage {sha.upper()}", f"deploy {sha}",
                        "stage", f"stage {sha} extra", "promote", f"promote {sha};id", "released x", f"files {sha}", f"image {sha}"):
            with self.subTest(command=command):
                self.assertNotEqual(self.run_command(command).returncode, 0)
        self.assertEqual(self.calls(), [], "nothing was called")

    def test_released_names_only_a_commit(self):
        self.assertEqual(self.run_command("released").stdout, b"")
        (self.home / "release-current").write_text(f"keel-backend:{self.second}\n")
        self.assertEqual(self.run_command("released").stdout.decode().strip(), self.second)
        (self.home / "release-current").write_text("keel-backend:previous\n")
        self.assertNotEqual(self.run_command("released").returncode, 0, "a name that is not a commit is an error, not a skip")

    def stage(self, commit):
        return self.run_command(f"stage {commit}", self.image(f"keel-backend:{commit}"))

    def test_there_is_no_way_to_production_past_staging(self):
        self.assertNotEqual(self.run_command(f"deploy {self.second}", self.image(f"keel-backend:{self.second}")).returncode, 0)
        self.assertEqual(self.calls(), [])
        self.assertFalse((self.home / "deploy").exists())

    def test_stage_loads_the_image_into_staging_and_touches_nothing_of_production(self):
        result = self.run_command(f"stage {self.second}", self.image(f"keel-backend:{self.second}"))
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.home / "staging/deploy/marker").read_text(), "two")
        self.assertFalse((self.home / "deploy").exists())
        self.assertEqual(self.calls(), ["docker load -q -i " + str(self.home / ".incoming-image.tar"), f"staging two keel-backend:{self.second}"])

    def test_promote_releases_what_staging_passed_and_nothing_else(self):
        for passed in (None, f"keel-backend:{self.first} sha256:one\n", f"keel-backend:{self.second} sha256:built-again-by-hand\n"):
            with self.subTest(passed=passed):
                if passed:
                    (self.home / "staging").mkdir(exist_ok=True)
                    (self.home / "staging/passed").write_text(passed)
                self.assertNotEqual(self.run_command(f"promote {self.second}").returncode, 0)
                self.assertEqual(self.calls(), [])
        self.run_command(f"stage {self.second}", self.image(f"keel-backend:{self.second}"))
        self.log.write_text("")
        result = self.run_command(f"promote {self.second}")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.calls(), [f"release two keel-backend:{self.second}", "smoke two https://api.getlure.xyz"], "the image staging ran, not a second one")
        self.assertEqual((self.home / "deploy/marker").read_text(), "two")

    def test_a_second_stage_takes_the_first_ones_pass_away_before_its_image_is_loaded(self):
        # The tag may now name another image: the pass was for the one before.
        stage = lambda: self.run_command(f"stage {self.second}", self.image(f"keel-backend:{self.second}")).returncode
        self.assertEqual(stage(), 0)
        (self.home / "load-fails").write_text("")
        self.assertNotEqual(stage(), 0)
        self.assertNotEqual(self.run_command(f"promote {self.second}").returncode, 0)

    def test_production_answering_wrongly_from_outside_goes_back_whole(self):
        # Caddy's file is first read in production (there is one Caddy): /health can answer while the way to the API is broken.
        self.stage(self.first)
        self.assertEqual(self.run_command(f"promote {self.first}").returncode, 0)
        self.stage(self.second)
        self.log.write_text("")
        (self.home / "smoke-fails").write_text("")
        self.assertNotEqual(self.run_command(f"promote {self.second}").returncode, 0)
        self.assertEqual((self.home / "deploy/marker").read_text(), "one")
        self.assertEqual(self.calls(), [f"release two keel-backend:{self.second}", "smoke two https://api.getlure.xyz", "kc one up -d --remove-orphans",
                                        "kc one up -d --force-recreate --no-deps caddy", "release one --rollback"])

    def test_promoting_what_already_runs_does_nothing(self):
        # Its `previous` is the release before: going back from here would be a downgrade nobody asked for.
        self.stage(self.second)
        (self.home / "release-current").write_text(f"keel-backend:{self.second}\n")
        (self.home / "smoke-fails").write_text("")
        self.log.write_text("")
        self.assertEqual(self.run_command(f"promote {self.second}").returncode, 0)
        self.assertEqual(self.calls(), [])

    def test_a_migration_that_takes_away_waits_until_the_code_that_stopped_using_it_runs(self):
        # K-1573: staged before that, a failed release would put back an image that still reads what is gone.
        migrations = self.origin / "backend/src/main/resources/db/migration"
        migrations.mkdir(parents=True)
        (self.home / "release-current").write_text(f"keel-backend:{self.second}\n")
        self.git("-C", str(self.origin), "commit", "-q", "--allow-empty", "-m", "feat: stop reading b.c (#1300)")
        stopped = self.git("-C", str(self.origin), "rev-parse", "HEAD")
        (migrations / "V90__x.sql").write_text("-- contract: unused since 1.0.4 (#1300)\nalter table a.b drop column c;\n")
        takes = self.commit("takes")
        self.assertNotEqual(self.stage(takes).returncode, 0, "production still runs the one before")
        self.assertEqual(self.calls(), [])
        (self.home / "release-current").write_text(f"keel-backend:{stopped}\n")
        self.assertEqual(self.stage(takes).returncode, 0)

    def test_one_at_a_time_whoever_calls(self):
        (self.home / "busy").write_text("")
        self.assertNotEqual(self.run_command(f"stage {self.second}", self.image(f"keel-backend:{self.second}")).returncode, 0)
        self.assertEqual(self.calls(), [])
        self.assertEqual(self.run_command("released").returncode, 0, "asking what runs waits for no one")

    def test_a_failed_release_puts_the_servers_files_back_too(self):
        # release.sh puts the old image back; without this the old image would run under the new compose file.
        self.stage(self.first)
        self.assertEqual(self.run_command(f"promote {self.first}").returncode, 0)
        release = self.origin / "deploy/release.sh"
        release.write_text("#!/bin/sh\nexit 1\n")
        self.git("-C", str(self.origin), "commit", "-q", "-am", "breaks")
        broken = self.git("-C", str(self.origin), "rev-parse", "HEAD")
        self.assertEqual(self.stage(broken).returncode, 0)
        self.log.write_text("")
        self.assertNotEqual(self.run_command(f"promote {broken}").returncode, 0)
        self.assertEqual((self.home / "deploy/marker").read_text(), "one")
        self.assertIn("kc one up -d --remove-orphans", self.calls())

    def test_a_commit_not_on_main_is_refused(self):
        self.assertNotEqual(self.run_command(f"stage {self.stray}", self.image(f"keel-backend:{self.stray}")).returncode, 0)
        self.assertNotEqual(self.run_command(f"stage {'a' * 40}", self.image(f"keel-backend:{'a' * 40}")).returncode, 0)
        self.assertEqual(self.calls(), [])
        self.assertFalse((self.home / "deploy").exists())

    def test_an_older_commit_than_the_running_one_is_refused(self):
        (self.home / "release-current").write_text(f"keel-backend:{self.second}\n")
        self.assertNotEqual(self.run_command(f"stage {self.first}", self.image(f"keel-backend:{self.first}")).returncode, 0)
        self.assertEqual(self.calls(), [])

    def test_an_image_carrying_any_other_tag_is_not_loaded(self):
        for tags in ([f"keel-backend:{self.second}", "keel-backend:previous"], ["keel-backend:current"], [], [f"keel-backend:{self.first}"]):
            with self.subTest(tags=tags):
                self.assertNotEqual(self.run_command(f"stage {self.second}", self.image(*tags)).returncode, 0)
        self.assertEqual(self.calls(), [])


class WeeklyReport(unittest.TestCase):
    """K-905, ADR-081: the leading indicators are read from what the server already keeps, by a report that can only read, and
    that selects nothing about a person. (The numbers themselves are checked on synthetic rows in a real PostgreSQL by the
    backend's WeeklyReportTests.)"""
    SQL = DEPLOY / "weekly-report.sql"
    # What the report may read of a health table: when something happened and which way it came in, never what it measured.
    TIMES_AND_KEYS = {"id", "account_id", "measured_at", "measured_on", "taken_on", "eaten_at", "decided_at", "applied_at", "source", "day",
                     "created_at"}  # created_at: the account's own (the one health table dates are recipes and states, not read)

    @classmethod
    def code(cls):
        """The statement without comments and string literals (the literals are names of calls and sources, not columns)."""
        text = re.sub(r"--[^\n]*", "", cls.SQL.read_text())
        text = re.sub(r"'[^']*'", "''", text)
        return re.sub(r"\s+", " ", text).strip().lower()

    def test_it_is_one_select_that_cannot_write(self):
        code = self.code()
        self.assertTrue(code.startswith("with "), "one statement, a select")
        self.assertEqual(code.count(";"), 1)
        self.assertTrue(code.endswith(";"))
        self.assertNotRegex(code, r"\b(insert|update|delete|create|drop|alter|truncate|grant|revoke|copy|vacuum|call|do|set|reset|lock)\b")
        # Functions that write, reach outside, or read the server instead of the tables (dblink, pg_read_file, set_config, nextval...).
        self.assertNotRegex(code, r"\b(set_config|dblink\w*|pg_\w+|nextval|setval|lo_\w+|txid_\w+)\b")
        # The one setting it reads is its own: current_setting only ever names a keel.* parameter.
        names = re.findall(r"current_setting\(\s*'([^']*)'", re.sub(r"--[^\n]*", "", self.SQL.read_text()))
        self.assertEqual(sorted(set(names)), ["keel.cohort_weeks", "keel.min_cell", "keel.report_as_of", "keel.week_days"])
        self.assertEqual(code.count("current_setting("), len(names))

    def test_a_group_smaller_than_the_minimum_shows_no_number(self):
        # The cell size is a parameter of the report, five unless set; WeeklyReportTests checks the suppression on rows.
        code = self.code()
        self.assertRegex(code, r"::int, 5\) as min_cell")
        output = code[code.rindex(") select "):]
        columns = re.findall(r"\bas (\w+)", output)
        self.assertEqual(columns[:2], ["cohort", "started"])
        self.assertGreater(len(columns), 5)
        self.assertEqual(output.count("case when g.started >= p.min_cell"), len(columns) - 1, "every figure, the group's size too, is behind the minimum")

    def test_it_names_no_health_value_and_no_account_in_its_output(self):
        inventory = json.loads((ROOT / "docs/yasal/veri-envanteri.json").read_text())
        health_columns = {c for t in inventory["server"] if t["class"] == "health" for c in t["columns"]}
        self.assertIn("kg", health_columns, "the inventory's health columns are found")
        code = self.code()
        code = code.replace("decision -> '' ->> ''", "")  # the one thing read of a call's decision: its action's type
        code = re.sub(r"\b(decision|nutrition|measurement)\.", "", code)  # schema names are not columns
        words = set(re.findall(r"[a-z_][a-z0-9_]*", code))
        self.assertEqual(sorted(words & (health_columns - self.TIMES_AND_KEYS)), [])
        output = code[code.rindex(") select "):]  # the statement's own select, after its last with-query
        self.assertNotRegex(output, r"\b(account_id|id)\b", "aggregates only: no row of the output is a person")
        self.assertNotIn("grouping sets", code, "no total row: a hidden week could be read by subtraction (ADR-081 Ek 1)")
        self.assertNotIn("total (window)", self.SQL.read_text())

    def test_what_it_reads_of_a_call_decision_is_only_its_action_type(self):
        text = re.sub(r"--[^\n]*", "", self.SQL.read_text())
        self.assertEqual(len(re.findall(r"\bdecision\b(?!\.)", text)), 1, "the column `decision` appears once")
        self.assertIn("c.decision -> 'action' ->> 'type' <> 'NO_DECISION_YET'", text)

    # ADR-230 replaced ADR-081 #4's "no event table": the app's own counts are the telemetry module's three tables, and nothing
    # else that counts people may appear anywhere. ADR-280 #3 adds the daily counters before sign-in (no account in them).
    TELEMETRY_TABLES = {"telemetry.product_event", "telemetry.client_error", "telemetry.feedback", "telemetry.anonymous_count"}

    def test_the_only_tables_that_count_are_the_telemetry_modules_own(self):
        found = set()
        for migration in sorted((ROOT / "backend/src/main/resources/db/migration").glob("V*.sql")):
            for table in re.findall(r"create\s+table\s+(?:if\s+not\s+exists\s+)?([a-z_.]+)", migration.read_text(), re.I):
                if table.startswith("telemetry."):
                    found.add(table)
                    continue
                with self.subTest(table=table):
                    self.assertNotRegex(table, r"analytic|telemetry|metric|tracking|usage_event")
        self.assertEqual(found, self.TELEMETRY_TABLES)

    def test_the_script_is_psql_in_the_database_container_read_only_and_prints_only(self):
        script = (DEPLOY / "weekly-report.sh").read_text()
        commands = re.sub(r"(?m)^\s*#.*$", "", script)
        self.assertEqual(re.findall(r"-e PGOPTIONS='([^']*)'", script), ["-c default_transaction_read_only=on"], "exactly this, nothing added")
        self.assertIn('"$dir/kc" exec -T -e PGOPTIONS=\'-c default_transaction_read_only=on\' postgres', script)
        self.assertIn('cat "$dir/weekly-report.sql"', script)
        self.assertNotRegex(commands, r"\b(curl|wget|nc|ssh|scp|sendmail|mail)\b", "it prints; it sends nothing anywhere")
        self.assertRegex(script, r"\$as_of =~ \^\[0-9\]\{4\}", "a value is checked before it becomes part of a SET")
        self.assertNotRegex(script, r"\$\{?KEEL_", "no secret is read or needed")

    def test_a_date_that_is_not_one_or_is_in_the_future_is_refused_before_anything_runs(self):
        script = str(DEPLOY / "weekly-report.sh")
        for argument in ("2999-01-01", "tomorrow", "2026-13-01x", "2026-10-1"):
            with self.subTest(as_of=argument):
                result = subprocess.run(["bash", script, "--as-of", argument], capture_output=True, text=True,
                                        env={"PATH": "/usr/bin:/bin"})  # no docker on this PATH: nothing could run
                self.assertEqual(result.returncode, 2, result.stderr)
        self.assertEqual(subprocess.run(["bash", script, "--weeks", "100"], capture_output=True, text=True, env={"PATH": "/usr/bin:/bin"}).returncode, 2)

    def test_the_readme_lists_both_files(self):
        readme = (DEPLOY / "README.md").read_text()
        self.assertIn("`weekly-report.sh`", readme)
        self.assertIn("`weekly-report.sql`", readme)


class TheOpenFoodFactsFile(unittest.TestCase):
    """K-1042, K-1061, ADR-088, ADR-090 #1: the filtered region subsets the backend imports; the dump is streamed, never kept."""

    FILTER = DEPLOY / "off_filter.py"

    def run_filter(self, *lines, regions=("TR",)):
        """The filter's output: {region: [products]}, and what it wrote on stderr."""
        with tempfile.TemporaryDirectory() as out:
            result = subprocess.run(["python3", "-I", str(self.FILTER), out, *regions], input="\n".join(lines) + "\n",
                                    capture_output=True, text=True, check=True)
            written = {r: [json.loads(line) for line in (Path(out) / f"off-{r.lower()}.jsonl").read_text().splitlines()] for r in regions}
        return written, result.stderr

    def kept(self, *lines):
        return self.run_filter(*lines)[0]["TR"]

    @staticmethod
    def product(code="8690504012345", **fields):
        p = {"code": code, "countries_tags": ["en:turkey"], "product_name": "Gofret", "brands": "Ülker, Başka",
             "nutriments": {"energy-kcal_100g": 520, "proteins_100g": 6.5, "carbohydrates_100g": 60, "fat_100g": 28},
             "serving_quantity": 30, "serving_size": "30 g"}
        p.update(fields)
        return json.dumps(p)

    def test_a_turkish_product_comes_out_with_only_the_fields_the_import_reads(self):
        written, errors = self.run_filter(self.product())
        self.assertEqual(written["TR"], [{"code": "8690504012345", "region": "TR", "name": "Gofret", "name_en": None, "brand": "Ülker",
                                          "kcal": 520.0, "protein": 6.5, "carbs": 60.0, "fat": 28.0, "serving_g": 30.0, "serving": "30 g"}])
        self.assertIn("seen=1 TR:matched=1,kept=1", errors)

    def test_turkey_by_country_tag_or_by_the_869_prefix_and_nothing_else(self):
        kept = self.kept(self.product("12345670", countries_tags=["en:france"]),
                         self.product("12345678", countries_tags=["en:france"]),
                         self.product("8691234567890", countries_tags=["en:france"]),
                         self.product("12345679", countries_tags=["en:turkiye"]))
        self.assertEqual([p["code"] for p in kept], ["8691234567890", "12345679"])

    def test_a_product_without_a_name_or_a_nutrient_or_with_an_impossible_one_is_dropped(self):
        full = {"energy-kcal_100g": 100, "proteins_100g": 1, "carbohydrates_100g": 1, "fat_100g": 1}
        kept = self.kept("not json", self.product(product_name=""),
                         self.product(nutriments={**full, "fat_100g": None}),
                         self.product(nutriments={k: v for k, v in full.items() if k != "proteins_100g"}),
                         self.product(nutriments={**full, "energy-kcal_100g": 901}),
                         self.product(nutriments={**full, "fat_100g": -1}),
                         self.product(code="86905040123x5"))
        self.assertEqual(kept, [])

    @staticmethod
    def moved(per="100g", preparation="as_sold", **changed):
        """The nutrition as Open Food Facts writes it since its schema 1003: "nutriments" is empty."""
        nutrients = {"energy-kcal": {"value": 362, "unit": "kcal", "source": "packaging"}, "proteins": {"value": 12, "unit": "g", "source": "packaging"},
                     "carbohydrates": {"value": 69, "unit": "g", "source": "packaging"}, "fat": {"value": 2, "unit": "g", "source": "packaging"}}
        nutrients.update(changed)
        return {"nutriments": {}, "nutrition": {"aggregated_set": {"per": per, "preparation": preparation, "nutrients": nutrients}}}

    def test_a_product_whose_nutrition_moved_to_the_new_field_is_kept(self):
        # K-1581: 28 of 30 well-known barcodes were in the dump and none of them had "nutriments" any more.
        kept = self.kept(self.product(**self.moved()), self.product("8690504012352", **self.moved(per="100ml")))
        self.assertEqual([(p["kcal"], p["protein"], p["carbs"], p["fat"]) for p in kept], [(362.0, 12.0, 69.0, 2.0)] * 2)

    def test_a_moved_value_that_is_not_the_label_s_per_100_is_not_taken(self):
        self.assertEqual(self.kept(self.product(**self.moved(per="serving")),
                                   self.product(**self.moved(preparation="prepared")),
                                   self.product(**self.moved(fat={"value": 2, "unit": "g", "source": "estimate"})),
                                   self.product(**self.moved(fat={"unit": "g", "source": "packaging"})),
                                   self.product(nutriments={}, nutrition=None),
                                   self.product(nutriments={}, nutrition={"input_sets": []})), [])

    def test_a_british_product_by_its_country_and_not_by_its_barcode(self):
        written, _ = self.run_filter(self.product("5010029000016", countries_tags=["en:united-kingdom"], product_name="Weetabix"),
                                     self.product("5000168001159", countries_tags=["en:france"], product_name="Digestive"), regions=("GB",))
        self.assertEqual([(p["code"], p["region"]) for p in written["GB"]], [("5010029000016", "GB")])

    def test_the_measurement_s_short_dump_gives_the_filter_what_the_whole_one_does(self):
        # tools/off_compact.py keeps only the fields the filter reads (K-1581): a field the filter starts to read must be kept there too.
        lines = [self.product(), self.product("8690504012352", **self.moved()), self.product("8690504012369", nutriments={})]
        short = subprocess.run([sys.executable, "-I", str(ROOT / "tools" / "off_compact.py")], input="\n".join(lines) + "\n", capture_output=True, text=True,
                               check=True).stdout.splitlines()
        self.assertEqual(self.kept(*short), self.kept(*lines))
        self.assertEqual(len(self.kept(*short)), 2)

    def test_one_pass_writes_every_region_and_a_product_sold_in_two_is_in_both(self):
        written, errors = self.run_filter(
            self.product("8690000000001"),
            self.product("0049000028911", countries_tags=["en:united-states"], product_name="Coca-Cola", brands="Coca-Cola",
                         product_name_en="Coca-Cola"),
            self.product("0016000275287", countries_tags=["en:united-states", "en:turkey"], product_name="Cheerios Cereal"),
            self.product("8691111111111", countries_tags=["en:france"], product_name="Bu Türk değil"),
            self.product("0070847811169", countries_tags=["en:canada"]),
            regions=("TR", "US"))
        self.assertEqual([p["code"] for p in written["TR"]], ["8690000000001", "0016000275287", "8691111111111"])
        self.assertEqual([p["code"] for p in written["US"]], ["0049000028911", "0016000275287"])
        self.assertTrue(all(p["region"] == "US" for p in written["US"]))
        self.assertTrue(all(p["region"] == "TR" for p in written["TR"]))
        self.assertIn("seen=5 TR:matched=3,kept=3 US:matched=2,kept=2", errors)

    def test_the_barcode_prefix_makes_a_turkish_product_but_never_an_american_one(self):
        written, _ = self.run_filter(self.product("8691234567890", countries_tags=["en:france"]),
                                     self.product("0012345678905", countries_tags=["en:france"]), regions=("TR", "US"))
        self.assertEqual([p["code"] for p in written["TR"]], ["8691234567890"])
        self.assertEqual(written["US"], [])

    def test_the_name_is_in_the_language_of_the_region(self):
        both = self.product("0016000275287", countries_tags=["en:united-states", "en:turkey"], product_name="Original", product_name_tr="Türkçe ad",
                            product_name_en="English name")
        written, _ = self.run_filter(both, regions=("TR", "US"))
        self.assertEqual(written["TR"][0]["name"], "Türkçe ad")
        self.assertEqual(written["US"][0]["name"], "English name")
        # Without a name in the region's language, the product's own.
        written, _ = self.run_filter(self.product("0016000275287", countries_tags=["en:united-states"], product_name="Original"),
                                     regions=("US",))
        self.assertEqual(written["US"][0]["name"], "Original")

    def test_an_unknown_region_or_no_directory_is_refused(self):
        with tempfile.TemporaryDirectory() as out:
            unknown = subprocess.run(["python3", "-I", str(self.FILTER), out, "XX"], input="", capture_output=True, text=True)
            nothing = subprocess.run(["python3", "-I", str(self.FILTER)], input="", capture_output=True, text=True)
        self.assertEqual(unknown.returncode, 2)
        self.assertIn("unknown region: XX", unknown.stderr)
        self.assertEqual(nothing.returncode, 2)

    def test_the_fetch_streams_the_dump_through_the_filter_and_moves_each_file_in_whole(self):
        script = (DEPLOY / "fetch-off.sh").read_text()
        self.assertIn("curl -fsSL https://static.openfoodfacts.org/data/openfoodfacts-products.jsonl.gz | gunzip -c | "
                      'python3 -I /opt/keel/deploy/off_filter.py "$work" "${regions[@]}"', script)
        self.assertRegex(script, r'mv "\$work/\$file" "\$file"')
        self.assertLess(script.index("off_filter.py"), script.index('mv "$work/$file"'))
        self.assertIn("mktemp -d", script, "written aside, then moved: the backend never sees half a file")
        self.assertNotRegex(script, r"curl [^\n]*-o ", "the dump is not written to disk")
        self.assertIn("TR US", script, "both regions by default")

    def test_the_backend_reads_the_files_from_the_mount_the_fetch_writes_to(self):
        compose = (DEPLOY / "compose.yaml").read_text()
        self.assertIn("KEEL_OFF_IMPORT_DIR: /off", compose)
        self.assertNotIn("KEEL_OFF_IMPORT_FILE", compose)
        self.assertIn("./off:/off:ro", compose)
        self.assertIn("dir=/opt/keel/off", (DEPLOY / "fetch-off.sh").read_text())

    def test_the_readme_lists_both_files(self):
        readme = (DEPLOY / "README.md").read_text()
        self.assertIn("`fetch-off.sh`", readme)
        self.assertIn("`off_filter.py`", readme)


class TheFoodDataCentralFetch(unittest.TestCase):
    """K-1061, ADR-090 #1: USDA's four datasets, release names in one place, the disk checked before the big one."""

    SCRIPT = (DEPLOY / "fetch-fdc.sh").read_text()

    def test_all_four_datasets_are_fetched(self):
        for dataset in ("foundation_food_csv_", "sr_legacy_food_csv_", "survey_food_csv_", "branded_food_csv_"):
            self.assertIn(dataset, self.SCRIPT)

    def test_the_release_names_are_the_scripts_own_variable_not_code(self):
        self.assertIn("FDC_RELEASES", self.SCRIPT, "a newer release is a setting, not an edit")
        self.assertEqual(len(re.findall(r"\d{4}-\d{2}(-\d{2})?", self.SCRIPT.split("releases=")[1].splitlines()[0])), 4)
        # The dates are in that one line (and the comment that says when it was checked), not in the commands below it.
        commands = self.SCRIPT.split("for release in")[1]
        self.assertNotRegex(commands, r"20\d\d-\d\d")

    def test_branded_unzips_only_the_three_files_the_import_reads_and_checks_the_disk_first(self):
        self.assertIn('"$folder/food.csv" "$folder/branded_food.csv" "$folder/food_nutrient.csv"', self.SCRIPT)
        self.assertLess(self.SCRIPT.index("min_free_gb"), self.SCRIPT.index("curl -fSL"))
        self.assertIn("df -Pk", self.SCRIPT)

    def test_the_zip_is_written_aside_and_removed_after_unzipping(self):
        self.assertIn('-o "$folder.zip.part"', self.SCRIPT)
        self.assertIn('rm "$folder.zip"', self.SCRIPT)

    def test_prune_leaves_a_marker_so_the_next_fetch_does_not_download_again(self):
        prune = self.SCRIPT.split("== prune")[1].split("fi\n")[0]
        self.assertIn(': > "$folder/.fetched"', prune)
        self.assertIn("food_nutrient.csv", prune)
        self.assertIn("[[ -d $folder ]] && continue", self.SCRIPT)

    def test_the_script_is_valid_bash(self):
        for script in ("fetch-fdc.sh", "fetch-off.sh"):
            result = subprocess.run(["bash", "-n", str(DEPLOY / script)], capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == "__main__":
    unittest.main()
