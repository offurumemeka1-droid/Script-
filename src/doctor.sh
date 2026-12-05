#!/usr/bin/env bash
# doctor.sh - check every stage of the publish path, in order.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

CONFIG="${CONFIG:-config.env}"
[ -f "$CONFIG" ] || { echo "!! missing $CONFIG" >&2; exit 1; }
# shellcheck disable=SC1090
set -a; . "$CONFIG"; set +a

: "${SUPABASE_URL:?SUPABASE_URL not set}"
: "${SUPABASE_SERVICE_ROLE_KEY:?SUPABASE_SERVICE_ROLE_KEY not set}"

SUPA="${SUPABASE_URL%/}"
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

echo "1. rest + schema"
ck "drops select incl. sha256" 200 \
  "$SUPA/rest/v1/drops?select=object_key,size,sha256&limit=1" "${H[@]}"

echo "2. bucket"
ck "bucket drops exists" 200 "$SUPA/storage/v1/bucket/drops" "${H[@]}"

echo "3. objects"
for key in invoice.bin invoice.zip; do
  ck "storage $key" 200 -I "$SUPA/storage/v1/object/drops/$key" "${H[@]}"
done

echo "4. index rows"
ck "2 rows indexed" 200 \
  "$SUPA/rest/v1/drops?select=object_key&object_key=in.(invoice.bin,invoice.zip)" "${H[@]}"
n=$(grep -o object_key /tmp/doctor.body | wc -l)
[ "$n" = "2" ] || { echo "  FAIL  row count is $n, want 2 - run publish.sh"; fail=1; }

echo "5. signing"
ck "sign invoice.zip" 200 -X POST \
  "$SUPA/storage/v1/object/sign/drops/invoice.zip" "${H[@]}" \
  -H "content-type: application/json" -d '{"expiresIn":120}'

echo
[ "$fail" = "0" ] && echo "all stages pass" || echo "first FAIL above is the blocker"
exit "$fail"
