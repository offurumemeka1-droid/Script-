#!/usr/bin/env bash
# verify.sh - check bundle/ is complete and matches SHA256SUMS.
set -euo pipefail
cd "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

B="${BUNDLE:-bundle}"
[ -f "$B/SHA256SUMS" ] || { echo "!! missing $B/SHA256SUMS" >&2; exit 1; }

fail=0
while read -r want name; do
  name=${name#\*}
  if [ ! -f "$B/$name" ]; then
    echo "  MISSING  $name"; fail=1; continue
  fi
  have=$(sha256sum "$B/$name" | cut -d' ' -f1)
  [ "$have" = "$want" ] && echo "  ok       $name" || { echo "  BAD HASH $name"; fail=1; }
done < "$B/SHA256SUMS"

[ "$fail" = "0" ] && echo "bundle intact" || exit 1
