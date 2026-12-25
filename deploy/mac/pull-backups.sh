#!/usr/bin/env bash
# Pulls the server's encrypted backups to this Mac (K-901, ADR-065), every hour while it is awake (launchd,
# deploy/mac/install-pull.sh). The key only reads /var/backups/keel (rrsync -ro on the server). Kept here
# BACKUP_KEEP_DAYS_MAC days from when the server made them (rsync keeps the time), then deleted — and never copied on by
# Time Machine, or they would outlive that (the privacy policy's promise). A newest backup older than BACKUP_ALERT_HOURS
# is told with a notification: a failing backup on the server is otherwise silent. With them comes the server's own report,
# `status` (check.sh, K-1572): what is wrong there is told once, and again when it changes or after REPEAT_ALERT_HOURS.
set -euo pipefail
source "$(dirname "$0")/../retention.env"
source "$(dirname "$0")/../watch.env"
dest="$HOME/KeelBackups"
install -d -m 700 "$dest"
tmutil addexclusion "$dest"
# rsync 3 (brew install rsync): macOS's /usr/bin/rsync is openrsync, whose command line the server's rrsync refuses.
rsync=${KEEL_RSYNC:-/opt/homebrew/bin/rsync}
version=$("$rsync" --version 2>/dev/null || true) # not piped into head: under pipefail its early close fails rsync
[[ $version == *"version 3."* ]] || { echo "needs rsync 3 at $rsync (brew install rsync)" >&2; exit 1; }
# A failed pull goes on to the ages below: off the network it means nothing yet, a key refused for a day does.
reached=yes
"$rsync" -rt --include='keel-*.dump.age' --include='keel-*.counts' --include=status --exclude='*' keel-backup: "$dest/" || reached=no
find "$dest" -name 'keel-*' -type f -mmin +$((BACKUP_KEEP_DAYS_MAC * 24 * 60)) -delete

# The text is an argument of the script, never part of it: what the server wrote cannot run here.
notify() { osascript -e 'on run argv' -e 'display notification (item 1 of argv) with title "keel server"' -e 'end run' -- "$1"; }

status="$dest/status" told="$dest/.told"
if [[ $reached == no ]]; then
  trouble=$(cat "$told" 2>/dev/null || true) # nothing new is known
elif [[ ! -e $status || -n $(find "$status" -mmin +$((STATUS_ALERT_HOURS * 60))) ]]; then
  trouble="The server has not reported on itself for $STATUS_ALERT_HOURS hours (keel-check.timer)."
else
  trouble=$(head -c 500 "$status")
fi
if [[ -z $trouble ]]; then
  rm -f "$told"
elif [[ $(cat "$told" 2>/dev/null) != "$trouble" || -n $(find "$told" -mmin +$((REPEAT_ALERT_HOURS * 60))) ]]; then
  notify "$trouble"
  echo "$trouble" > "$told"
  echo "$(date -u +%FT%TZ) SERVER: $trouble" >&2
fi

newest=$(ls -1t "$dest"/keel-*.dump.age 2>/dev/null | head -1 || true)
if [[ -z $newest || -n $(find "$newest" -mmin +$((BACKUP_ALERT_HOURS * 60))) ]]; then
  osascript -e "display notification \"No backup newer than $BACKUP_ALERT_HOURS hours. Check keel-backup.service on the server.\" with title \"keel backups\""
  echo "$(date -u +%FT%TZ) STALE: newest is ${newest:-none}" >&2
  exit 1
fi
[[ $reached == yes ]] || { echo "$(date -u +%FT%TZ) could not reach the server; newest here $(basename "$newest")" >&2; exit 1; }
echo "$(date -u +%FT%TZ) pulled; newest $(basename "$newest")"
