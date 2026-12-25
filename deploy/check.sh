#!/usr/bin/env bash
# The server looks at itself, hourly, as root (K-1572, ADR-285; keel-check.timer), and writes what is wrong, a line each, to
# <backups>/status: an empty file means nothing is. The Mac takes it with the backups and tells (mac/pull-backups.sh). What
# only an outsider can see — the whole server down, DNS, the certificate — is .github/workflows/watch.yml's.
# The lines name no one and hold nothing from a log: a count and a name of a part (V3).
set -euo pipefail
home=${KEEL_HOME:-/opt/keel}
backups=${KEEL_BACKUPS:-/var/backups/keel}
source "$home/deploy/watch.env"
source "$home/deploy/retention.env"
part="$backups/.status.part"
trap 'rm -f "$part"' EXIT
: > "$part"
wrong() { echo "$*" >> "$part"; }

disk=$(df --output=pcent / | tail -1 | tr -dc 0-9)
((disk < DISK_ALERT_PERCENT)) || wrong "the disk is ${disk}% full"

free=$(awk '/^MemTotal/{total=$2} /^MemAvailable/{available=$2} END {print int(available * 100 / total)}' "${KEEL_MEMINFO:-/proc/meminfo}")
((free >= MEMORY_ALERT_PERCENT_FREE)) || wrong "only ${free}% of the memory is free"

for name in keel-backend-1 keel-postgres-1 keel-caddy-1; do
  # With Docker's own look at it where the service has one (PostgreSQL's pg_isready).
  state=$(docker inspect -f '{{.State.Status}}{{if .State.Health}} {{.State.Health.Status}}{{end}}' "$name" 2>/dev/null || echo missing)
  [[ $state == running || $state == "running healthy" || $state == "running starting" ]] || wrong "$name is $state"
done

for unit in keel-backup.service keel-off-refresh.service unattended-upgrades.service; do
  if systemctl is-failed --quiet "$unit"; then wrong "$unit failed"; fi
done

newest=$(find "$backups" -name 'keel-*.dump.age' -type f -mmin -$((BACKUP_ALERT_HOURS * 60)) | head -1)
[[ -n $newest ]] || wrong "no backup in the last $BACKUP_ALERT_HOURS hours"

up_days=$(awk '{print int($1 / 86400)}' "${KEEL_UPTIME:-/proc/uptime}")
if [[ -e ${KEEL_REBOOT_REQUIRED:-/run/reboot-required} ]] && ((up_days >= REBOOT_ALERT_DAYS)); then
  wrong "security updates wait for a restart; the server has been up $up_days days"
fi

errors=$(journalctl CONTAINER_NAME=keel-backend-1 --since -1h -o cat --no-pager 2>/dev/null | grep -cE '^[^ ]+ +ERROR ' || true)
((errors < ERRORS_ALERT_COUNT)) || wrong "the backend logged $errors errors in the last hour"

chgrp keel-backup "$part"
chmod 640 "$part"
mv "$part" "$backups/status"
cat "$backups/status"
