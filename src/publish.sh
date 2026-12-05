#!/usr/bin/env bash
# publish.sh [srcdir] - upload the built bundle to Supabase and index it.
# Replaces the /up calls in build.sh while the c2 function is undeployed.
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

SUPA="${SUPABASE_URL%/}"

# sb_secret_* keys are not JWTs: apikey only, never Authorization.
H=(-H "apikey: $SUPABASE_SERVICE_ROLE_KEY")
case "$SUPABASE_SERVICE_ROLE_KEY" in
  *.*.*) H+=(-H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY") ;;
esac

SRC="${1:-build}"
PAIRS=("$SRC/invoice.iso invoice.bin" "$SRC/Invoice_2026.zip invoice.zip")

echo "publishing from $SRC to $SUPA"

# private bucket, created once; 409 on rerun is expected and ignored
curl -sS -X POST "$SUPA/storage/v1/bucket" "${H[@]}" \
  -H "content-type: application/json" \
  -d '{"id":"drops","name":"drops","public":false}' >/dev/null 2>&1 || true

for pair in "${PAIRS[@]}"; do
  src=${pair%% *}; key=${pair##* }
  [ -f "$src" ] || { echo "!! missing $src" >&2; exit 1; }

  sz=$(stat -c%s "$src" 2>/dev/null || stat -f%z "$src")
  sum=$(sha256sum "$src" 2>/dev/null | cut -d' ' -f1 || shasum -a 256 "$src" | cut -d' ' -f1)
  [ -n "$sum" ] || { echo "!! no sha256 tool" >&2; exit 1; }

  echo "  upload $src -> drops/$key ($sz bytes)"
  curl -fsS -X POST "$SUPA/storage/v1/object/drops/$key" \
    "${H[@]}" \
    -H "content-type: application/octet-stream" \
    -H "x-upsert: true" \
    --data-binary @"$src" >/dev/null

  echo "  index  $key"
  curl -fsS -X POST "$SUPA/rest/v1/drops" \
    "${H[@]}" \
    -H "content-type: application/json" \
    -H "prefer: resolution=merge-duplicates,return=minimal" \
    -d "[{\"object_key\":\"$key\",\"size\":$sz,\"sha256\":\"$sum\",\"machine\":\"build\",\"stage\":\"public\"}]" >/dev/null
done

echo
echo "verify:"
fail=0
for pair in "${PAIRS[@]}"; do
  key=${pair##* }
  code=$(curl -s -o /dev/null -w '%{http_code}' -I "$SUPA/storage/v1/object/drops/$key" "${H[@]}")
  echo "  storage $key -> $code"
  [ "$code" = "200" ] || fail=1
done
n=$(curl -fsS "$SUPA/rest/v1/drops?select=object_key&object_key=in.(invoice.bin,invoice.zip)" "${H[@]}" | grep -o object_key | wc -l)
echo "  table rows -> $n"
[ "$n" = "2" ] || fail=1

if [ "$fail" = "1" ]; then
  echo "!! publish incomplete - run the migration, then retry" >&2
  exit 1
fi

echo
if [ -n "${GO_URL:-}" ]; then
  link="${GO_URL%/}"
  [ -n "${PAGE_KEY:-}" ] && link="$link?k=$PAGE_KEY"
  echo "  page $link"
else
  echo "  page https://<your-render-host>/?k=${PAGE_KEY:-}"
fi
