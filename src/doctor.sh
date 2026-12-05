#!/usr/bin/env bash
# doctor.sh - check both halves: the portal serves the payload, Supabase takes loot.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

CONFIG="${CONFIG:-config.env}"
[ -f "$CONFIG" ] || { echo "!! missing $CONFIG" >&2; exit 1; }
# shellcheck disable=SC1090
set -a; . "$CONFIG"; set +a

: "${GO_URL:?GO_URL not set}"
: "${PAGE_KEY:?PAGE_KEY not set}"
: "${SUPABASE_URL:?SUPABASE_URL not set}"
: "${SUPABASE_SERVICE_ROLE_KEY:?SUPABASE_SERVICE_ROLE_KEY not set}"
: "${DROP_KEY:?DROP_KEY not set}"

PORTAL="${GO_URL%/}"
SUPA="${SUPABASE_URL%/}"
BASE="$SUPA/functions/v1/c2"

H=(-H "apikey: $SUPABASE_SERVICE_ROLE_KEY")
case "$SUPABASE_SERVICE_ROLE_KEY" in
  *.*.*) H+=(-H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY") ;;
esac

fail=0
ck() { # ck <label> <expected-code> <curl args...>
  local label=$1 want=$2; shift 2
  local code
  code=$(curl -s -o /tmp/doctor.body -w '%{http_code}' "$@")
  if [ "$code" = "$want" ]; then
    echo "  PASS  $label ($code)"
  else
    echo "  FAIL  $label ($code)"; sed -n '1,3p' /tmp/doctor.body | sed 's/^/          /'
    fail=1
  fi
}

echo "1. portal (payload host)"
ck "health" 200 "$PORTAL/health"
ck "gate rejects missing key" 401 "$PORTAL/cfg"
ck "cfg" 200 "$PORTAL/cfg?k=$PAGE_KEY"
ck "p.bin" 200 -I "$PORTAL/p?k=$PAGE_KEY"
ck "setup.bin" 200 -I "$PORTAL/s?k=$PAGE_KEY"
ck "zip" 200 -I "$PORTAL/d/zip?k=$PAGE_KEY"

echo "2. supabase (loot)"
ck "bucket loot exists" 200 "$SUPA/storage/v1/bucket/loot" "${H[@]}"
ck "loot table readable" 200 "$SUPA/rest/v1/loot?select=object_key&limit=1" "${H[@]}"
ck "/up rejects missing drop key" 401 "$BASE/up"
ck "/up answers GET" 405 "$BASE/up" -H "X-Drop-Key: $DROP_KEY"
ck "/list" 200 "$BASE/list" -H "X-Drop-Key: $DROP_KEY"

echo
[ "$fail" = "0" ] && echo "all stages pass" || echo "first FAIL above is the blocker"
exit "$fail"
