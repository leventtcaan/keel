#!/usr/bin/env bash
# Puts an image in service on the VPS, or puts the previous one back (K-901, ADR-065; K-902 calls it after CI built the
# image). As keel on the VPS:  release.sh <image>   |   release.sh --rollback
# The image becomes keel-backend:current (compose.yaml); what was current becomes :previous (not when it is the same
# image). /health answers 200 only when the backend is ready (K-908: after the start's own work, the FoodData Central
# import, has finished; 503 until then, which curl -f counts as no answer). If the backend does not answer 200 within
# the wait, or its container exits and restarts while we wait (a start that failed), the release fails and current and
# previous are put back as they were. After the 200 it stays up without restarting for the short settle time, which
# only catches a crash after readiness. A rollback swaps the two, so it can be undone.
set -euo pipefail
home=${KEEL_HOME:-/opt/keel}
etc=${KEEL_ETC:-/etc}
lib=${KEEL_LIB:-/usr/local/lib/keel}
kc="$home/deploy/kc"
wait_seconds=${KEEL_RELEASE_WAIT:-300} # the first start imports FoodData Central (minutes); later ones take seconds
settle_seconds=${KEEL_RELEASE_SETTLE:-10} # only a crash after /health said ready; the start itself is behind the 200 now (K-908)
poll_seconds=${KEEL_RELEASE_POLL:-5}
# One release at a time (CI and a deploy by hand could meet).
exec 9>"$home/.release.lock"
flock -w 900 9 || { echo "another release is running" >&2; exit 1; }
domain=$(sed -nE "s/^KEEL_DOMAIN=['\"]?([a-z0-9.-]+)['\"]?$/\1/p" "$home/.env")
[[ -n $domain ]] || { echo "no KEEL_DOMAIN in $home/.env" >&2; exit 1; }

id_of() { docker image inspect -f '{{.Id}}' "$1" 2>/dev/null || true; }

answers() { curl -fsS --max-time 5 "https://$domain/health" >/dev/null 2>&1; }

healthy() {
  local tries=$((wait_seconds / (poll_seconds > 0 ? poll_seconds : 1)))
  local before after
  before=$(docker inspect -f '{{.State.Status}} {{.RestartCount}}' keel-backend-1 2>/dev/null || true)
  until answers; do
    ((tries-- > 0)) || return 1
    # A runner that throws ends the start (the process exits) and Docker starts it again: that is no reason to wait out the clock.
    [[ $(docker inspect -f '{{.State.Status}} {{.RestartCount}}' keel-backend-1 2>/dev/null || true) == "$before" ]] || return 1
    sleep "$poll_seconds"
  done
  before=$(docker inspect -f '{{.State.Status}} {{.RestartCount}}' keel-backend-1)
  sleep "$settle_seconds"
  after=$(docker inspect -f '{{.State.Status}} {{.RestartCount}}' keel-backend-1)
  [[ $before == "running "* && $after == "$before" ]] && answers
}

# A file of deploy/ that lives outside the compose project: copied when it changed (it is root's, hence sudo).
host_file() {
  local from="$home/deploy/$1" to="$2" mode=${3:-644}
  cmp -s "$from" "$to" 2>/dev/null && return 1
  sudo install -o root -g root -m "$mode" "$from" "$to"
}

apply_host_files() {
  local units=0
  host_file keel-backup.service "$etc/systemd/system/keel-backup.service" && units=1
  host_file keel-backup.timer "$etc/systemd/system/keel-backup.timer" && units=1
  # The weekly Open Food Facts refresh (K-1448, ADR-100 Ek 10).
  host_file keel-off-refresh.service "$etc/systemd/system/keel-off-refresh.service" && units=1
  host_file keel-off-refresh.timer "$etc/systemd/system/keel-off-refresh.timer" && units=1
  # The server's hourly look at itself (K-1572).
  host_file keel-check.service "$etc/systemd/system/keel-check.service" && units=1
  host_file keel-check.timer "$etc/systemd/system/keel-check.timer" && units=1
  if ((units)); then sudo systemctl daemon-reload; sudo systemctl enable --now keel-backup.timer keel-off-refresh.timer keel-check.timer; fi
  # Enabled whatever changed (Codex review of K-1448): a failed enable is tried again on the next release, and stops this one (set -e).
  sudo systemctl is-enabled --quiet keel-off-refresh.timer || sudo systemctl enable --now keel-off-refresh.timer
  if host_file journald-keel.conf "$etc/systemd/journald.conf.d/zz-keel.conf"; then sudo systemctl restart systemd-journald; fi
  # The CI key's forced command (K-902), root's so the key cannot change it; only a release of main updates it.
  if [[ -d $lib ]]; then host_file ci-deploy.sh "$lib/ci-deploy" 755 || true; fi
}

# Caddy reads its file through a bind mount of a file deploy.sh replaced: recreate it when the file changed.
apply_caddyfile() {
  local applied="$home/.caddyfile-applied" now
  now=$(cksum < "$home/deploy/Caddyfile")
  [[ -f $applied && $(cat "$applied") == "$now" ]] && return 0
  "$kc" up -d --force-recreate --no-deps caddy || return 1
  echo "$now" > "$applied"
}

# Disk: only current and previous are kept, and what staging runs (K-1570).
prune() {
  local keep_current keep_previous tag
  keep_current=$(id_of keel-backend:current)
  keep_previous=$(id_of keel-backend:previous)
  for tag in $(docker images --format '{{.Repository}}:{{.Tag}}' keel-backend); do
    [[ $tag == keel-backend:current || $tag == keel-backend:previous || $tag == keel-backend:staging ]] && continue
    local id; id=$(id_of "$tag")
    [[ $id == "$keep_current" || $id == "$keep_previous" ]] && continue
    docker rmi "$tag" >/dev/null
  done
  docker image prune -f >/dev/null
  docker builder prune -f --filter until=168h >/dev/null
}

current=$(id_of keel-backend:current)
previous=$(id_of keel-backend:previous)

if [[ ${1:-} == --rollback ]]; then
  [[ -n $previous ]] || { echo "nothing to roll back to" >&2; exit 1; }
  docker tag "$previous" keel-backend:current
  docker tag "$current" keel-backend:previous
  "$kc" up -d
  if healthy; then
    swap="$home/release-current.swap"
    cp "$home/release-previous" "$swap" 2>/dev/null || : > "$swap"
    cp "$home/release-current" "$home/release-previous" 2>/dev/null || true
    mv "$swap" "$home/release-current"
    echo "rolled back"
    exit 0
  fi
  echo "the rolled-back image did not answer /health" >&2
  exit 1
fi

image=${1:?usage: release.sh <image> | --rollback}
new=$(id_of "$image")
[[ -n $new ]] || { echo "no image $image" >&2; exit 1; }
if [[ -n $current && $current != "$new" ]]; then
  docker tag "$current" keel-backend:previous
fi
docker tag "$new" keel-backend:current
apply_host_files || true
# Compose failing halfway is a failed release like any other: the old image goes back (K-1570).
if "$kc" up -d --remove-orphans && apply_caddyfile && healthy; then
  # What runs, by name, for the next deploy (ci-deploy.sh released: an older commit is not put over a newer one).
  if [[ -n $current && $current != "$new" && -f $home/release-current ]]; then cp "$home/release-current" "$home/release-previous"; fi
  echo "$image" > "$home/release-current"
  echo "released $image"
  prune
  exit 0
fi

echo "$image did not answer /health and stay up; putting back what was there" >&2
if [[ -n $current ]]; then docker tag "$current" keel-backend:current; else docker rmi keel-backend:current >/dev/null; fi
if [[ -n $previous ]]; then docker tag "$previous" keel-backend:previous; elif [[ -n $current ]]; then docker rmi keel-backend:previous >/dev/null; fi
[[ -n $current ]] && "$kc" up -d
exit 1
