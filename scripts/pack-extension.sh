#!/usr/bin/env bash
# VB-151: Packages the VeilBench Chrome extension into a clean zip for GitHub Releases / judges.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/dist/veilbench-extension.zip"
mkdir -p "$ROOT/dist"
rm -f "$OUT"
(cd "$ROOT/extension" && zip -r -q "$OUT" . -x '*.DS_Store' 'README.md')
echo "Packed: $OUT ($(wc -c < "$OUT" | tr -d ' ') bytes)"
