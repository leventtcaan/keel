#!/usr/bin/env bash
# What the CI deploy key may do on the VPS, and nothing else (K-902, ADR-066). Installed root-owned as
# /usr/local/lib/keel/ci-deploy (authorize-ci.sh; release.sh keeps it in step) — the key cannot change it — and named in
# keel's authorized_keys as `restrict,command="/usr/local/lib/keel/ci-deploy" <key>`; the request is SSH_ORIGINAL_COMMAND.
#   released         the commit in service (nothing before the first release)
#   stage <commit>   `docker save | gzip` of keel-backend:<commit> on stdin. The server itself fetches the public repository,
#                    requires <commit> on main and not older than what runs, takes deploy/ from that commit (never from
#                    the client), loads the image only if it carries exactly that one tag, and runs it in staging
#                    (staging.sh, K-1570). Nothing of production changes.
#   promote <commit> releases to production the image staging runs now, if it is this commit's and it got ready there; then
#                    asks production from outside (smoke.sh) and puts image and files back if an answer is wrong.
# The one installed is the last release's: it reads what this commit's staging.sh writes (staging/passed). Changing what that
# file holds takes two releases, first one that reads both.
# What a stolen key can still do: put a forged image in service — it would read .env and the database; not the host.
set -euo pipefail
home=${KEEL_HOME:-/opt/keel}
repository=${KEEL_REPOSITORY:-https://github.com/leventtcaan/keel.git}
production=https://api.getlure.xyz
refuse() { echo "refused: $*" >&2; exit 2; }
commit_re='^[0-9a-f]{40}$'

running() {
  [[ -f $home/release-current ]] || return 0
  local name; name=$(sed -E 's/^keel-backend://' "$home/release-current")
  [[ $name =~ $commit_re ]] || refuse "what runs is not a commit: $name"
  echo "$name"
}

read -r verb commit rest <<<"${SSH_ORIGINAL_COMMAND:-}" || true
case ${verb:-} in
  released)
    [[ -z ${commit:-} ]] || refuse "released takes nothing"
    running
    exit 0
    ;;
  stage | promote)
    [[ ${commit:-} =~ $commit_re && -z ${rest:-} ]] || refuse "$verb takes one full commit id"
    ;;
  *) refuse "unknown command" ;;
esac

# One stage or promote at a time, whoever calls: they share the incoming files, and a promote must not meet a stage halfway.
exec 8>"$home/.ci-deploy.lock"
flock -w 900 8 || refuse "another stage or promote is running"

# main, as the repository has it now — fetched by the server, not told by the client.
source="$home/source.git"
[[ -d $source ]] || git init -q --bare "$source"
git -C "$source" fetch -q --no-tags "$repository" +refs/heads/main:refs/heads/main
git -C "$source" cat-file -e "$commit^{commit}" 2>/dev/null || refuse "$commit is not in the repository"
git -C "$source" merge-base --is-ancestor "$commit" main || refuse "$commit is not on main"
now=$(running)
if [[ -n $now ]]; then
  git -C "$source" merge-base --is-ancestor "$now" "$commit" || refuse "$commit is not newer than the running $now"
  # A new migration that takes something away (its contract line, tools/test_migrations.py) needs the change that stopped using
  # it to run already: otherwise a release that fails puts back an image that still reads what is gone (K-1573).
  while read -r migration; do
    [[ -n $migration ]] || continue
    for pr in $(git -C "$source" show "$commit:$migration" | sed -nE 's/^-- contract: .*#([0-9]+).*/\1/p'); do
      git -C "$source" log --format=%s "$now" | grep -F "(#$pr)" >/dev/null \
        || refuse "$(basename "$migration") takes away what production still uses: #$pr is not released yet"
    done
  done < <(git -C "$source" diff --name-only --diff-filter=A "$now" "$commit" -- backend/src/main/resources/db/migration)
fi

trap 'rm -f "$home/.incoming-image.tar"; rm -rf "$home/.deploy-incoming"' EXIT

# The image: exactly one, tagged keel-backend:<commit> and nothing else (a second tag could repoint previous or current).
load_image() {
  local image="$home/.incoming-image.tar"
  gunzip > "$image"
  tar -xOf "$image" manifest.json | python3 -c '
import json, sys
manifest = json.load(sys.stdin)
sys.exit(0 if len(manifest) == 1 and manifest[0].get("RepoTags") == ["keel-backend:" + sys.argv[1]] else 1)' "$commit" \
    || refuse "the image is not keel-backend:$commit alone"
  docker load -q -i "$image"
}

# deploy/ of that commit, from the server's own copy of main, under <folder>; what was there stays beside it as deploy.old.
take_files() {
  local into=$1
  rm -rf "$home/.deploy-incoming"
  mkdir "$home/.deploy-incoming"
  git -C "$source" archive --format=tar "$commit" deploy | tar -x -C "$home/.deploy-incoming"
  rm -rf "$into/deploy.old"
  if [[ -d $into/deploy ]]; then mv "$into/deploy" "$into/deploy.old"; fi
  mv "$home/.deploy-incoming/deploy" "$into/deploy"
}

if [[ $verb == stage ]]; then
  # What passed before was another image, even under this commit's name.
  rm -f "$home/staging/passed"
  load_image
  mkdir -p "$home/staging"
  take_files "$home/staging"
  rm -rf "$home/staging/deploy.old"
  "$home/staging/deploy/staging.sh" "keel-backend:$commit"
  exit 0
fi

# promote. What already runs is left alone: going back from it would be a downgrade, `previous` is the release before.
if [[ $now == "$commit" ]]; then echo "production already runs $commit"; exit 0; fi
image_id=$(docker image inspect -f '{{.Id}}' "keel-backend:$commit" 2>/dev/null || true)
[[ $(cat "$home/staging/passed" 2>/dev/null) == "keel-backend:$commit $image_id" ]] || refuse "$commit is not what staging runs and passed"
take_files "$home"
released=no
if "$home/deploy/release.sh" "keel-backend:$commit"; then
  released=yes
  if "$home/deploy/smoke.sh" "$production"; then
    rm -rf "$home/deploy.old"
    exit 0
  fi
  echo "production does not answer as it should; putting back what was there" >&2
fi
if [[ -d $home/deploy.old ]]; then
  # The old compose file and Caddyfile go back with the old image.
  rm -rf "$home/deploy"
  mv "$home/deploy.old" "$home/deploy"
  "$home/deploy/kc" up -d --remove-orphans
  # Caddy reads its file through a bind mount of the folder just replaced.
  rm -f "$home/.caddyfile-applied"
  "$home/deploy/kc" up -d --force-recreate --no-deps caddy
fi
# A release that failed put its image back itself.
if [[ $released == yes ]]; then "$home/deploy/release.sh" --rollback; fi
exit 1
