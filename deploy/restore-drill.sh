#!/usr/bin/env bash
# The restore drill (K-901, ADR-065), on the Mac: the newest pulled backup is decrypted here (the private key never leaves
# the Mac), restored into a throwaway PostgreSQL on the VPS that has no network and no disk (tmpfs, bounded), and every
# table's row count is compared with the counts the backup took when it was made (its .counts file). The throwaway
# container is removed at the end, whatever happens; the live database is never written. Its room follows the live
# database's size and is kept out of the server's swap (K-1574, K-1575); without enough free memory on the server it says so and starts nothing.
#   deploy/restore-drill.sh
set -euo pipefail
host=${KEEL_HOST:-keel-vps}
key=${KEEL_BACKUP_KEY:-$HOME/.keel-backup/age-key.txt}
backup=$(ls -1t "$HOME"/KeelBackups/keel-*.dump.age | head -1)
expected="${backup%.dump.age}.counts"
[[ -f $expected ]] || { echo "no $(basename "$expected") beside the backup" >&2; exit 1; }
image=$(sed -nE 's/^ +image: (postgres:[^ ]+)$/\1/p' "$(git rev-parse --show-toplevel)/deploy/compose.yaml")
drill=keel-restore-drill
echo "backup: $(basename "$backup")"

# Half as much again for the indexes built during the restore and the write-ahead log; a gigabyte stays free for production.
need=$(ssh "$host" "docker exec keel-postgres-1 psql -v ON_ERROR_STOP=1 -U keel -d keel -Atc \"select pg_database_size('keel') * 3 / 2 / 1048576 + 512\"")
free=$(ssh "$host" "awk '/^MemAvailable/{print int(\$2 / 1024)}' /proc/meminfo")
[[ $need =~ ^[0-9]+$ && $free =~ ^[0-9]+$ ]] || { echo "the server did not answer with numbers: nothing started" >&2; exit 1; }
((free >= need + 1024)) || { echo "the drill needs ${need} MB and the server has ${free} MB free: nothing started" >&2; exit 1; }
memory="${need}m"

ssh "$host" "docker run -d --rm --name $drill --network none --memory $memory --memory-swap $memory --tmpfs /var/lib/postgresql:size=$memory \
  -e POSTGRES_USER=keel -e POSTGRES_DB=keel -e POSTGRES_HOST_AUTH_METHOD=trust $image postgres -c fsync=off -c max_wal_size=256MB >/dev/null"
trap 'ssh "$host" "docker rm -f $drill >/dev/null 2>&1 || true"' EXIT
# Over TCP: the image's first start runs a socket-only server, then restarts; only the real one listens on 127.0.0.1.
ssh "$host" "for _ in \$(seq 1 60); do docker exec $drill pg_isready -h 127.0.0.1 -U keel -d keel -q && exit 0; sleep 1; done; exit 1"

age -d -i "$key" "$backup" | ssh "$host" "docker exec -i $drill pg_restore -h 127.0.0.1 -U keel -d keel --no-owner --exit-on-error"

restored=$(ssh "$host" "docker exec -i $drill psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U keel -d keel -At" < "$(git rev-parse --show-toplevel)/deploy/table-counts.sql")
echo "tables: $(wc -l <<<"$restored" | tr -d ' ') restored, $(wc -l < "$expected" | tr -d ' ') in the backup's counts; rows: $(awk -F'|' '{s+=$2} END {print s+0}' <<<"$restored")"
if diff "$expected" <(echo "$restored"); then
  echo "restore drill: every table and its row count equal the backup's"
else
  echo "restore drill: the restored database differs from what the backup counted" >&2
  exit 1
fi
