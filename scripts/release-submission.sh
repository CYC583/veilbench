#!/usr/bin/env bash
# VB-148 & VB-194: Prepares and (without --dry-run) publishes the submission-v1 GitHub Release.
# Usage:
#   bash scripts/release-submission.sh --dry-run   # Safe preview: builds artifacts, does NOT tag or publish
#   bash scripts/release-submission.sh             # Tags submission-v1, creates GitHub Release, updates About
set -euo pipefail

DRY_RUN=false
if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN=true
fi

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

SHA="$(git rev-parse --short HEAD)"
TAG="submission-v1"
mkdir -p dist

echo "=== 1. Building Chrome extension zip ==="
bash scripts/pack-extension.sh

echo "=== 2. Generating CycloneDX SBOM ==="
npm sbom --sbom-format=cyclonedx > dist/sbom.cdx.json
echo "Generated: dist/sbom.cdx.json ($(wc -c < dist/sbom.cdx.json | tr -d ' ') bytes)"

echo "=== 3. Capturing leak benchmark output ==="
npm run bench > dist/benchmark-output.txt 2>/dev/null || true
echo "Generated: dist/benchmark-output.txt"

cat > dist/RELEASE_NOTES.md <<EOF
# VeilBench — ${TAG} (${SHA})

Hybrid AI contract & quote auditor built for the Firebase **#BuildHybridAI** Hackathon.

- **Live Demo:** https://veilbench-hybrid-ai.web.app/
- **Demo Video (≤ 3 min, English + 繁體中文 CC):** https://www.youtube.com/watch?v=gqxMf504iVQ
- **Judges' Rubric Map:** [docs/JUDGES.md](https://github.com/CYC583/veilbench/blob/${TAG}/docs/JUDGES.md)

## Attached Artifacts
- \`veilbench-extension.zip\` — MV3 Chrome extension (load unpacked via \`chrome://extensions\`)
- \`sbom.cdx.json\` — CycloneDX Software Bill of Materials
- \`benchmark-output.txt\` — Reproducible leak benchmark results
EOF

if [[ "$DRY_RUN" == "true" ]]; then
  echo ""
  echo "=== DRY RUN COMPLETE (nothing tagged or published) ==="
  echo "Would run:"
  echo "  git tag -a ${TAG} -m 'VeilBench #BuildHybridAI submission (${SHA})'"
  echo "  git push origin ${TAG}"
  echo "  gh release create ${TAG} dist/veilbench-extension.zip dist/sbom.cdx.json dist/benchmark-output.txt --title 'VeilBench ${TAG}' --notes-file dist/RELEASE_NOTES.md"
  echo "  gh repo edit CYC583/veilbench --description 'Leak-checked Hybrid AI contract auditor — Split-Knowledge Reasoning with Firebase AI Logic & Gemini Nano' --homepage 'https://veilbench-hybrid-ai.web.app/' --add-topic firebase --add-topic hybrid-ai --add-topic gemini-nano --add-topic privacy"
  exit 0
fi

git tag -a "${TAG}" -m "VeilBench #BuildHybridAI submission (${SHA})"
git push origin "${TAG}"
gh release create "${TAG}" \
  dist/veilbench-extension.zip \
  dist/sbom.cdx.json \
  dist/benchmark-output.txt \
  --title "VeilBench ${TAG}" \
  --notes-file dist/RELEASE_NOTES.md
gh repo edit CYC583/veilbench \
  --description "Leak-checked Hybrid AI contract auditor — Split-Knowledge Reasoning with Firebase AI Logic & Gemini Nano" \
  --homepage "https://veilbench-hybrid-ai.web.app/" \
  --add-topic firebase --add-topic hybrid-ai --add-topic gemini-nano --add-topic privacy
echo "Release ${TAG} published."
