#!/usr/bin/env bash
# fetch.sh [outdir] - pull the published bundle straight out of storage.
#
# No landing page, no signed URL, no PAGE_KEY: this talks to the storage API
# directly with the service key, which is what makes it survive a broken
# index table, an empty ?k=, or a 400 from PostgREST.
#
#   CONFIG=config.env ./src/fetch.sh [outdir]
#   CONFIG=config.env EXTRAS=1 ./src/fetch.sh        # also p.bin / setup.bin
#
# Needs config.env (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY). The PDF is not
# in storage - only a local build produces it.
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

OUT="${1:-${OUT:-incoming}}"
mkdir -p "$OUT"
IDX="$OUT/.index.json"

KEYS=(invoice.zip invoice.bin)
[ "${EXTRAS:-0}" = "1" ] && KEYS+=(p.bin setup.bin)

name_for() {
  case "$1" in
    invoice.zip) echo "Invoice_2026.zip" ;;
    invoice.bin) echo "Invoice_2026.iso" ;;
    p.bin)       echo "p.bin" ;;
    setup.bin)   echo "setup.bin" ;;
  esac
}

hashof() {
  sha256sum "$1" 2>/dev/null | cut -d' ' -f1 || shasum -a 256 "$1" | cut -d' ' -f1
}

# expected hash from the index, when the row exists - verification only
curl -sS "$SUPA/rest/v1/drops?select=object_key,size,sha256&object_key=in.($(
  IFS=,; echo "${KEYS[*]}"
))" "${H[@]}" -o "$IDX" 2>/dev/null || echo '[]' > "$IDX"

expect() { # expect <key> <field>
  command -v python3 >/dev/null 2>&1 || return 0
  python3 - "$IDX" "$1" "$2" <<'PY' 2>/dev/null || true
import json, sys
try:
    rows = json.load(open(sys.argv[1])) or []
except Exception:
    sys.exit(0)
for r in rows:
    if r.get("object_key") == sys.argv[2]:
        print(r.get(sys.argv[3]) or "")
        break
PY
}

echo "fetching from $SUPA/drops into $OUT"
echo

got=0; bad=0
for key in "${KEYS[@]}"; do
  code=$(curl -sS -o /dev/null -w '%{http_code}' -I "$SUPA/storage/v1/object/drops/$key" "${H[@]}")

  case "$code" in
    200) ;;
    400|404) echo "  --  $key absent ($code)"; continue ;;
    401|403) echo "  !!  $key -> $code (key rejected)"; bad=1; continue ;;
    *)       echo "  !!  $key -> $code"; bad=1; continue ;;
  esac

  name=$(name_for "$key")
  want=$(expect "$key" sha256)
  tmp="$OUT/$name.part"

  echo "  get $key -> $OUT/$name"
  if ! curl -fsS "$SUPA/storage/v1/object/drops/$key" "${H[@]}" -o "$tmp"; then
    echo "      !! transfer failed"; rm -f "$tmp"; bad=1; continue
  fi
  mv "$tmp" "$OUT/$name"

  if [ -n "$want" ]; then
    have=$(hashof "$OUT/$name")
    if [ "$have" = "$want" ]; then
      echo "      sha256 ok"
    else
      echo "      !! sha256 mismatch (want $want, got $have)"
      rm -f "$OUT/$name"; bad=1; continue
    fi
  else
    echo "      no hash on record - unverified"
  fi
  got=$((got + 1))
done

rm -f "$IDX"
echo

if [ "$got" = "0" ]; then
  echo "nothing in the bucket - the bundle was never published from this project"
  echo "rebuild instead:  NO_UPLOAD=1 ./build.sh"
  exit 1
fi

ls -lh "$OUT"
echo
[ -f "$OUT/Invoice_2026.zip" ] && echo "unzip:  unzip $OUT/Invoice_2026.zip"
[ "$bad" = "1" ] && { echo "some objects failed - see above" >&2; exit 1; }
exit 0
