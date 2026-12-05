#!/usr/bin/env bash
# publish.sh - prepare the Supabase half. Nothing is uploaded: the bucket and
# table hold loot only, the project itself is served by the portal.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

CONFIG="${CONFIG:-config.env}"
if [ ! -f "$CONFIG" ]; then
  echo "!! missing $CONFIG - run: cp config.env.example config.env" >&2
  exit 1
fi
# shellcheck disable=SC1090
set -a; . "$CONFIG"; set +a

: "${SUPABASE_URL:?SUPABASE_URL not set}"
: "${SUPABASE_SERVICE_ROLE_KEY:?SUPABASE_SERVICE_ROLE_KEY not set}"
: "${DROP_KEY:?DROP_KEY not set}"

SUPA="${SUPABASE_URL%/}"
BASE="$SUPA/functions/v1/c2"

# sb_secret_* keys are not JWTs: apikey only, never Authorization.
H=(-H "apikey: $SUPABASE_SERVICE_ROLE_KEY")
case "$SUPABASE_SERVICE_ROLE_KEY" in
  *.*.*) H+=(-H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY") ;;
esac

echo "preparing $SUPA (loot only)"

# private bucket, created once; 409 on rerun is expected and ignored
curl -sS -X POST "$SUPA/storage/v1/bucket" "${H[@]}" \
  -H "content-type: application/json" \
  -d '{"id":"loot","name":"loot","public":false,"file_size_limit":52428800}' >/dev/null 2>&1 || true

code=$(curl -s -o /dev/null -w '%{http_code}' "$SUPA/storage/v1/bucket/loot" "${H[@]}")
echo "  bucket loot -> $code"
[ "$code" = "200" ] || { echo "!! bucket missing - apply the migration first" >&2; exit 1; }

code=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/up" -H "X-Drop-Key: $DROP_KEY")
echo "  /up -> $code (405 expected on GET)"
case "$code" in 401|405) ;; *) echo "!! /up not answering as expected" >&2; exit 1 ;; esac

echo "  ok - the portal serves the payload, Supabase takes loot"
