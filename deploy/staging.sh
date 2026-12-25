#!/usr/bin/env bash
# Puts an image in staging and says whether it got ready (K-1570, ADR-285). As keel on the VPS, from staging's own copy of
# deploy/ (/opt/keel/staging/deploy, which ci-deploy.sh `stage` takes from the commit):
#   staging.sh <image>   run it; only when /health answers is it written to staging/passed, the one `promote` will release
#   staging.sh --reset   empty staging's database (a migration that was tried here and then rewritten no longer matches)
# Its database stays between images, so a new migration runs on the schema the last one left, as it will in production.
set -euo pipefail
home=${KEEL_HOME:-/opt/keel}
staging="$home/staging"
wait_seconds=${KEEL_STAGING_WAIT:-300} # the first start imports the food data; later ones take seconds
poll_seconds=${KEEL_STAGING_POLL:-5}
# The domain is Caddy's in the file staging extends: Compose wants it named, no service here reads it.
sc() { KEEL_DOMAIN=staging.keel-beta.duckdns.org docker compose --project-directory "$staging" -f "$staging/deploy/compose.staging.yaml" "$@"; }

exec 9>"$staging/.lock"
flock -w 900 9 || { echo "staging is busy" >&2; exit 1; }

# Staging's own secrets, made here the first time and never shown. None is production's.
if [[ ! -e $staging/.env ]]; then
  (umask 077
   {
     printf 'KEEL_DB_PASSWORD=%s\n' "$(openssl rand -hex 32)"
     printf 'KEEL_SESSION_SECRET=%s\n' "$(openssl rand -base64 32)"
     printf 'KEEL_REVENUECAT_WEBHOOK_SECRET=%s\n' "$(openssl rand -hex 32)"
   } > "$staging/.env.part"
   mv "$staging/.env.part" "$staging/.env")
fi

if [[ ${1:-} == --reset ]]; then
  rm -f "$staging/passed"
  sc down --volumes --remove-orphans
  echo "staging is empty; the next stage fills it"
  exit 0
fi

image=${1:?usage: staging.sh <image> | --reset}
rm -f "$staging/passed"

# The two small food releases, linked (no copy on the disk) from the folder production reads.
if [[ ! -d $staging/fdc ]]; then
  mkdir -p "$staging/fdc.part"
  for release in "$home"/fdc/*_foundation_food_* "$home"/fdc/*_sr_legacy_food_*; do
    if [[ -d $release ]]; then cp -al "$release" "$staging/fdc.part/"; fi
  done
  mv "$staging/fdc.part" "$staging/fdc"
fi

docker tag "$image" keel-backend:staging
# Commits staged before this one: only a release prunes, and one that failed here never gets that far. A tag goes, not an
# image production still names current or previous.
for tag in $(docker images --format '{{.Repository}}:{{.Tag}}' keel-backend); do
  if [[ $tag =~ ^keel-backend:[0-9a-f]{40}$ && $tag != "$image" ]]; then docker rmi "$tag" >/dev/null 2>&1 || true; fi
done
sc up -d --remove-orphans

# Asked directly, not through Caddy: this says whether the image starts. Caddy's way in is checked from outside (smoke.sh).
tries=$((wait_seconds / poll_seconds))
until address=$(docker inspect -f '{{(index .NetworkSettings.Networks "keel_staging_front").IPAddress}}' keel-staging-staging-backend-1) \
  && [[ -n $address ]] && curl -fsS --max-time 5 "http://$address:8080/health" >/dev/null 2>&1; do
  if ((tries-- <= 0)); then
    echo "$image did not get ready in staging within ${wait_seconds}s: journalctl CONTAINER_NAME=keel-staging-staging-backend-1" >&2
    exit 1
  fi
  sleep "$poll_seconds"
done
# With its id: the tag could later name another image.
echo "$image $(docker image inspect -f '{{.Id}}' "$image")" > "$staging/passed"
echo "staging runs $image"
