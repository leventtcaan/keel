# deploy/ — the server on the VPS (K-901, ADR-065)

One Ubuntu LTS VPS (Contabo, Germany — ADR-013, ADR-064) runs `compose.yaml`: PostgreSQL (internal network only), the
backend (`prod` profile, K-907) and Caddy (HTTPS, the only open ports). Everything here is checked by `tools/test_deploy.py`.

| File | What it is |
|---|---|
| `backend.Dockerfile` | The backend image, built from the repository root (`data/` goes into the jar) |
| `compose.yaml`, `Caddyfile`, `kc` | The services; `kc` is `docker compose` for `/opt/keel` |
| `compose.staging.yaml`, `staging.sh` | Staging (K-1570, ADR-285): production's services extended, in a project, database, networks and secrets of its own; `staging.sh <image>` runs one there, `--reset` empties it |
| `smoke.sh` | Asks a running server from outside whether it stands as it should: `deploy/smoke.sh https://staging.keel-beta.duckdns.org` (or `https://api.getlure.xyz`; it only asks) |
| `env.example` | The names of the secrets in `/opt/keel/.env` (never the values — V5) |
| `retention.env` | How long backups and logs are kept — the policy states these numbers |
| `provision.sh` | Prepares a fresh server once (Docker, users, firewall, journald only — no rsyslog, backup timer) |
| `harden-ssh.sh` | From the Mac, after a key login as `keel` worked: SSH by key only, no root |
| `init-env.sh` | Writes `/opt/keel/.env` from the Mac without printing a value |
| `deploy.sh` → `release.sh` | Deploys a commit of `main`; puts the old image back if `/health` does not answer and stay up; keeps host files and Caddy in step; prunes old images |
| `backup.sh`, `keel-backup.*` | Daily encrypted backup on the server (02:30 UTC) |
| `mac/pull-backups.sh`, `mac/install-pull.sh` | The Mac pulls the encrypted backups hourly while awake (out of Time Machine); a notification when the newest is over 26 h old |
| `restore-drill.sh` | Restores the newest backup into a throwaway database and compares every table's row count with the counts the backup took |
| `weekly-report.sh`, `weekly-report.sql` | The weekly leading indicators (K-905, ADR-081): time to first value, week-2 retention, share who saw their plan change; read-only, aggregates only |
| `not-yet-free-calls.sql` | How many accounts a "not yet" took the free call from before the fix (ADR-091 Ek 8; the server's NotYetRefund gives it back at start); read-only, counts only |
| `fetch-fdc.sh` | Downloads FoodData Central's releases (Foundation, SR Legacy, Survey/FNDDS, Branded; ADR-008, ADR-090) for the backend to import; `prune` deletes an imported Branded release's CSV files (2.8 GB) |
| `fetch-off.sh`, `off_filter.py` | Streams Open Food Facts' nightly dump once through the filter (products of each region with a name and the four nutrients, ADR-088, ADR-090) into `/opt/keel/off/off-tr.jsonl`, `off-us.jsonl` and `off-gb.jsonl` (and every region already there); the backend imports each at start and at its weekly check when the file changed |
| `keel-off-refresh.service`, `.timer` | Runs `fetch-off.sh` every Sunday 03:00 UTC as keel (K-1448, ADR-100 Ek 10); `release.sh` installs and enables them |
| `check.sh`, `keel-check.*` | Hourly the server looks at itself (disk, memory, containers, backup, failed units, a restart left waiting, the backend's errors) and writes what is wrong beside the backups; the Mac tells |
| `watch.env` | When someone is told: every threshold of `check.sh`, `smoke.sh` and the Mac |
| `ci-deploy.sh`, `authorize-ci.sh` | The CI key's only command on the server, installed root's (K-902); letting that key in |

## First setup (once)
On the Mac (`~/.ssh/config` has `keel-vps` → root at first, `keel` after provisioning; `keel-backup` → the backup user):
1. `brew install age` · `mkdir -m 700 ~/.keel-backup && age-keygen -o ~/.keel-backup/age-key.txt` — keep a copy of this
   file offline (password manager): without it no backup can be read. Its public key (`age1…`) is not secret.
2. `ssh-keygen -t ed25519 -N '' -C keel-backup-pull -f ~/.ssh/keel_backup` — no passphrase (launchd runs it unattended);
   on the server it can only read the encrypted backups.
3. `git archive origin/main deploy | ssh keel-vps 'mkdir -p /opt/keel && tar -x -C /opt/keel'`, then
   `ssh keel-vps "bash /opt/keel/deploy/provision.sh '$(cat ~/.ssh/keel_backup.pub)'"`, then `deploy/harden-ssh.sh`
   (it logs in as `keel` first; only then closes root and passwords). From now on `keel-vps` logs in as `keel`.
4. `age-keygen -y ~/.keel-backup/age-key.txt | ssh keel-vps 'cat > /opt/keel/backup-recipient.txt'`
5. `deploy/init-env.sh` (domain, Apple Team ID, key ID, `.p8` path) · `ssh keel-vps /opt/keel/deploy/fetch-fdc.sh` · `ssh keel-vps /opt/keel/deploy/fetch-off.sh`
6. `deploy/deploy.sh` · `deploy/mac/install-pull.sh` · after the first backup: `deploy/restore-drill.sh`

## Continuous deployment (K-902, ADR-066)
`.github/workflows/deploy.yml`: CI green on a push to `main` → that commit's image is built once on GitHub's runner → `stage`: the
image (`docker save | gzip`, no registry) and the commit id go down SSH to the CI key's only command, `/usr/local/lib/keel/ci-deploy`
(root's; `ci-deploy.sh`), which runs it in staging → `smoke.sh` asks staging from outside → `promote`: the same image goes to
production, the server asks it with `smoke.sh`, and image and files go back if an answer is wrong (ADR-285). The server fetches `main` itself, requires the commit on it and not older than
what runs, takes `deploy/` from that commit, loads the image only under that one tag, and promotes only what staging passed. A stolen CI key can put a forged image
in service (it would read `.env` and the database) but cannot run anything else or reach the host.
Once, on the Mac, after the first deploy:
1. `ssh-keygen -t ed25519 -N '' -C keel-ci-deploy -f ~/.ssh/keel_ci_deploy` · `deploy/authorize-ci.sh ~/.ssh/keel_ci_deploy.pub`
2. GitHub, environment `production`: secret `KEEL_DEPLOY_SSH_KEY` = `gh secret set KEEL_DEPLOY_SSH_KEY --env production < ~/.ssh/keel_ci_deploy`,
   then delete the local private file; variables `KEEL_DEPLOY_HOST` (the domain) and `KEEL_DEPLOY_KNOWN_HOSTS`
   (`ssh-keyscan -t ed25519 <domain>`, checked against `ssh keel-vps 'ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub'`).

## Staging (K-1570, ADR-285)
`https://staging.keel-beta.duckdns.org`, on the same server, under `/opt/keel/staging`. It runs the commit production runs next, with the
`prod` profile, no real key and **never production's data** (it holds health data): only what someone testing puts in.
- Signing in here needs a build of its own: `KEEL_IOS_BUNDLE_ID=dev.leventtcaan.keel.staging` (registered in the Apple account first)
  and `EXPO_PUBLIC_API_URL=https://staging.keel-beta.duckdns.org`. The app's own id is refused on purpose: an Apple token given to staging
  would be good in production too.
- **Logs:** `ssh keel-vps 'journalctl CONTAINER_NAME=keel-staging-staging-backend-1 --since today'`.
- **Its address is in production's Caddy.** A commit that changes that address cannot pass its own smoke test; once staging runs it,
  promote it by hand: `ssh keel-vps 'SSH_ORIGINAL_COMMAND="promote <commit>" bash /opt/keel/staging/deploy/ci-deploy.sh'` (the same
  checks as CI's, production is asked and taken back if it must).
- **A migration that was tried here and then rewritten** no longer matches what staging applied, and staging does not start:
  `ssh keel-vps /opt/keel/staging/deploy/staging.sh --reset`, then run the Deploy job again. Production is not touched by any of this.

## Every day
- **Deploy:** CI does it on every merge to `main` (Actions › Deploy); by hand, only when CI cannot (it skips staging): `deploy/deploy.sh [commit]`.
- **Roll back:** `ssh keel-vps /opt/keel/deploy/release.sh --rollback` (the image before the last release). A migration
  already applied stays (Flyway does not undo). The previous image runs on the newer schema only if that migration added
  without dropping or renaming; a release whose migration drops or renames needs a fix forward, not a rollback. So one that
  takes something away comes a release after the code that stopped using it, and says so (`tools/test_migrations.py`, in CI); the server refuses it until that code runs in production.
  **Rows an older server cannot read** end the rollback too, even where the migration only added. Safe today, because no released
  app writes such a row. From the day the app that does is in the store (K-1588), do not roll back past the release with:
  - #1293 (V85): an account with only `/v1/profile/basics`. A server before it answers 500 to that account's profile, program, log and export.
  - #1291 (V86), #1288 (V84), #1281 (V83): a program made for `BODYWEIGHT`, `DUMBBELLS_AND_BENCH` or `DUMBBELLS`. A server from V83 on that does
    not know the value answers 500 when that program is read; a server before V83 ignores it.

  The newest of these that is in use is the floor. Before `--rollback`, compare it with the image it would go back to; past it, fix forward.
- **Logs:** `ssh keel-vps 'journalctl CONTAINER_NAME=keel-backend-1 --since today'`. They hold no account, no request
  body, no health data (V3, `LogWhitelistTests`; PostgreSQL logs terse, without rows or statements); only in journald
  (no rsyslog), kept 14 days (`retention.env`).
- **Backups:** `ssh keel-vps 'ls -l /var/backups/keel'` · `systemctl list-timers keel-backup.timer` · on the Mac
  `~/KeelBackups`, `~/Library/Logs/keel-backup-pull.log`.

- **Who tells when something is wrong (K-1572):** from outside, `.github/workflows/watch.yml` asks production every quarter of an
  hour (up, right answers, certificate) and GitHub e-mails a failed run; from inside, `check.sh`'s report comes to the Mac with the
  backups and is shown as a notification. Ask by hand: `deploy/smoke.sh https://api.getlure.xyz` ·
  `ssh keel-vps 'sudo /opt/keel/deploy/check.sh'` (no output: nothing is wrong).
- **Restore drill:** every month and after a big migration: `deploy/restore-drill.sh`.
- **Leading indicators:** `ssh keel-vps /opt/keel/deploy/weekly-report.sh` (Mondays; `--as-of YYYY-MM-DD`, `--weeks N`). One table, a row per
  sign-up week, no total (a hidden week could be read by subtraction); a group of fewer than five accounts shows only "under 5". It reads the tables the server already keeps, in a read-only session; it opens nothing and sends
  nothing. Definitions: the header of `weekly-report.sql`, ADR-081.

## Secrets
`/opt/keel/.env`, owner `keel`, mode 600. To change one, edit it on the server and `ssh keel-vps '/opt/keel/deploy/kc up -d'`.
`KEEL_REVENUECAT_API_KEY` (K-704) is RevenueCat's **secret** API key (`sk_…`, dashboard: project, API keys; never the public SDK key).
Empty or missing is allowed: the server then skips the entitlement refresh after a webhook and writes one warning at start. Deleting an
account's RevenueCat customer **waits** for the key: each deletion keeps failing (an error line every 5 minutes) and is sent when the key is
set and the server restarted, so set it before real users can delete accounts. Set it, restart, and both begin; `init-env.sh` writes it empty
when it is not given, and it refuses to replace an existing file, so on a running server edit the line by hand.
`KEEL_DB_PASSWORD` is the exception: PostgreSQL keeps the password it was created with — change it with
`ALTER USER keel PASSWORD …` first, then in the file.

## A restore, for real
Restoring loses what happened after the backup (≤ 24 h) — **a deletion too**: an account deleted in that window comes back.
The privacy policy says so (`#data-backups`).
