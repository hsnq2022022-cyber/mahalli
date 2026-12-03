#!/bin/bash
# Builds the Pages artifact directory from site/ WITHOUT internal files (tests, tools, lint config, READMEs).
# Usage: .github/scripts/prepare-pages.sh <out-dir>   - fails if anything internal is left or index.html is missing.
set -euo pipefail
OUT="${1:?usage: prepare-pages.sh <out-dir>}"
cd "$(dirname "$0")/../.."
rm -rf "$OUT"; mkdir -p "$OUT"
cp -a site/. "$OUT"/
rm -rf "$OUT/tests" "$OUT/tools" "$OUT/eslint.config.mjs"
find "$OUT" -name 'README.md' -delete
bad=$(find "$OUT" \( -path "$OUT/tests" -o -path "$OUT/tools" -o -name 'eslint.config.*' -o -name 'README.md' -o -name '*_test.*' -o -name '*.pgb' \) | head)
[ -z "$bad" ] || { echo "internal files in artifact:"; echo "$bad"; exit 1; }
[ -f "$OUT/index.html" ] && [ -f "$OUT/app.js" ] || { echo "artifact incomplete"; exit 1; }
echo "artifact ready: $(find "$OUT" -type f | wc -l) files, $(du -sh "$OUT" | cut -f1)"
