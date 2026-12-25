#!/usr/bin/env bash
# Asks a running server, from outside, whether it stands as it should (K-1570, ADR-285):  smoke.sh https://staging.keel-beta.duckdns.org
# DNS, the certificate, Caddy, the backend and its database are all on the way. It only asks: nothing is written, no account
# is used, and every answer it expects is the same for anyone on the internet. With --certificate also how long that lasts:
# for the scheduled look (watch.yml), not for a release, which must not be taken back for it.
set -euo pipefail
base=${1:?usage: smoke.sh https://<host>}
[[ $base =~ ^https://[a-z0-9.-]+$ ]] || { echo "not an https address: $base" >&2; exit 2; }
host=${base#https://}
source "$(dirname "$0")/watch.env"
failed=0

expect() { # <what it shows> <status> <curl arguments…>
  local what=$1 want=$2 got why; shift 2
  got=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 10 --retry 3 --retry-delay 3 --retry-connrefused "$@" 2>/dev/null) || {
    why=$(curl -sS -o /dev/null --max-time 10 "$@" 2>&1 | head -1) || true
    got="no answer (${why:-it came on another try})"
  }
  if [[ $got == "$want" ]]; then echo "ok    $what ($got)"; else echo "FAIL  $what: expected $want, got $got"; failed=1; fi
}

expect "ready: started, migrated, food data in" 200 "$base/health"
expect "a stranger gets no one's data" 401 "$base/v1/subscription"
expect "an unsigned store event is refused" 401 -X POST -H 'Content-Type: application/json' -d '{}' "$base/webhooks/revenuecat"
expect "the framework's inside is not served" 404 "$base/actuator"
expect "plain HTTP is sent to HTTPS" 308 "http://$host/health"
[[ ${2:-} == --certificate ]] || exit "$failed"
# Caddy renews it by itself about a month before its end; this fails when that has stopped working, while there is time.
if openssl s_client -servername "$host" -connect "$host:443" </dev/null 2>/dev/null | openssl x509 -noout -checkend $((CERT_ALERT_DAYS * 86400)) >/dev/null 2>&1; then
  echo "ok    the certificate has more than $CERT_ALERT_DAYS days"
else
  echo "FAIL  the certificate ends within $CERT_ALERT_DAYS days, or could not be read"; failed=1
fi
exit "$failed"
