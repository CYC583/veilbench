# Judges' Evaluation Guide — Rubric to Evidence Map

> Maps the four Firebase **#BuildHybridAI** judging criteria directly to source files, automated tests, and verifiable evidence in this repository.

## 3-Minute Verification Path
1. **Live App (no login):** https://veilbench-hybrid-ai.web.app/ → press **Run the 30-second demo**.
2. **Verify outbound bytes:** Click **Verify what left this device** → **Download payload** → `shasum -a 256 veilbench-outbound-payload.txt` matches the on-screen SHA-256.
3. **Verify Layer 3 fail-closed:** In the same dialog, click **Try to leak: un-redact one token** → request is blocked before leaving the browser.

---

## Compliance Audit — "All Inference via Firebase AI Logic" (VB-025)

- **0 direct third-party AI SDKs** (`@google/genai`, `@google/generative-ai`, `openai`, `@anthropic-ai/sdk`) in `package.json` or `src/`.
- **0 direct `LanguageModel.create` / `.prompt(` / `.promptStreaming(` calls** in `src/`. The only `window.LanguageModel` touch is `.availability()` in `src/services/aiLogicService.ts` to show Nano setup instructions.
- **0 direct `generativelanguage.googleapis.com` `fetch()` calls** in `src/`.
- Enforced automatically on every commit by [`tests/core/aiLogicOnly.test.ts`](../tests/core/aiLogicOnly.test.ts).
- Note: `bench/nano.html` and `bench/ablation.mjs` are **offline evaluation harnesses outside `src/`** and are never bundled into the production application.

---

## Criterion 1 — Technological Implementation

| Claim | Code / Evidence | Automated Test |
| :--- | :--- | :--- |
| **100% Firebase AI Logic inference** (no `@google/genai`, no direct `LanguageModel.create`/`.prompt`) | [`src/services/aiLogicService.ts`](../src/services/aiLogicService.ts) | [`tests/core/aiLogicOnly.test.ts`](../tests/core/aiLogicOnly.test.ts) |
| **Deterministic Hybrid Router** (`ONLY_ON_DEVICE` / `PREFER_ON_DEVICE` / `PREFER_IN_CLOUD` + Remote Config policy) | [`src/core/hybridRouter.ts`](../src/core/hybridRouter.ts) | [`tests/core/hybridRouter.test.ts`](../tests/core/hybridRouter.test.ts) |
| **3-Layer Privacy Airlock** (Nano + NFKC/URL/Unicode/CJK/number/date rules + Layer 3 circuit breaker + residual risk scan) | [`src/core/piiShield.ts`](../src/core/piiShield.ts), [`src/core/preFlightGuard.ts`](../src/core/preFlightGuard.ts) | [`tests/core/piiShield.test.ts`](../tests/core/piiShield.test.ts), [`tests/core/numberDetection.test.ts`](../tests/core/numberDetection.test.ts), [`tests/core/c04DetectorsAndIntake.test.ts`](../tests/core/c04DetectorsAndIntake.test.ts) |
| **Strict Egress Ledger** (records fetch/XHR/sendBeacon/PerformanceObserver; verifies AI Logic JSON body has no smuggled text) | [`src/services/egressLedger.ts`](../src/services/egressLedger.ts) | [`tests/core/egressLedger.test.ts`](../tests/core/egressLedger.test.ts), [`tests/core/c06StateAndLedger.test.ts`](../tests/core/c06StateAndLedger.test.ts) |
| **Firestore Security Rules** (allowlist, owner-only, excerpt size ≤ 1500, 128-bit expiring relays) | [`firestore.rules`](../firestore.rules) | [`tests/rules/firestore.test.mjs`](../tests/rules/firestore.test.mjs) |
| **iOS Companion (Bonus)** — Apple Foundation Models + Gemini via Firebase AI Logic | [`ios/VeilBenchPocket`](../ios/VeilBenchPocket), [`ios/README.md`](../ios/README.md) | `ios/VeilBenchPocketTests` |

## Criterion 2 — Quality of the Idea

| Claim | Code / Evidence | Automated Test |
| :--- | :--- | :--- |
| **Split-Knowledge Reasoning**: cloud reasons over coarse relations (`5–15%`) and emits `{{DIFF:[A]-[B]}}`; browser computes exact `$6,000 (12.5%)` locally | [`src/core/relationalHints.ts`](../src/core/relationalHints.ts), [`src/core/decisionCard.ts`](../src/core/decisionCard.ts) | [`tests/core/relationalHints.test.ts`](../tests/core/relationalHints.test.ts), [`tests/core/decisionCard.test.ts`](../tests/core/decisionCard.test.ts), [`tests/core/c05OutputGuards.test.ts`](../tests/core/c05OutputGuards.test.ts) |
| **Honest Threat Model & Residual Risk** (quantifies what relational hints reveal; hides raw hash by default; opt-in cloud history) | [`docs/THREAT_MODEL.md`](./THREAT_MODEL.md), [`src/components/ResidualRiskPanel.tsx`](../src/components/ResidualRiskPanel.tsx) | [`tests/core/c05OutputGuards.test.ts`](../tests/core/c05OutputGuards.test.ts) |
| **Measured Leak Benchmark** (35/50 rules-only → 44/50 Nano+rules, 0 cloud calls) | [`docs/BENCHMARK.md`](./BENCHMARK.md), [`bench/run.mjs`](../bench/run.mjs) | Runs in CI on every push |

## Criterion 3 — Design & User Experience

| Claim | Code / Evidence | Automated Test |
| :--- | :--- | :--- |
| **One-click Decision Card** (Sign / Fix First / Walk Away + exact local gap + ready-to-send email) | [`src/core/decisionCard.ts`](../src/core/decisionCard.ts), [`src/components/PayloadInspectorModal.tsx`](../src/components/PayloadInspectorModal.tsx) | [`e2e/workflows.spec.cjs`](../e2e/workflows.spec.cjs) |
| **Full EN / 繁體中文 i18n parity** (single dictionary enforced in CI) | [`src/i18n/ui/`](../src/i18n/ui/) | [`tests/core/i18nCoverage.test.ts`](../tests/core/i18nCoverage.test.ts) |
| **Opt-in Cloud History** (local-only by default, toggle in History drawer) | [`src/components/SessionHistoryDrawer.tsx`](../src/components/SessionHistoryDrawer.tsx), [`src/services/sessionStore.ts`](../src/services/sessionStore.ts) | [`tests/core/c06StateAndLedger.test.ts`](../tests/core/c06StateAndLedger.test.ts) |

## Criterion 4 — Potential Impact

| Claim | Code / Evidence |
| :--- | :--- |
| **Real freelancer pain point** (sourced Freelancers Union & IPSE nonpayment data; Harmonic Security Shadow AI legal leak data) | [`DEVPOST_SUBMISSION.md`](../DEVPOST_SUBMISSION.md) |
| **Zero-setup, zero-login, free-tier (Spark) architecture** + bilingual EN/zh-TW + Big5/UTF-8 intake + Chrome extension + WebMCP | [`docs/ops/QUOTA_LOG.md`](./ops/QUOTA_LOG.md), [`extension/`](../extension/), [`src/integrations/agentSurface.ts`](../src/integrations/agentSurface.ts) |
| **Real-device verification** | Verified on Mac Chrome 158 with real on-device Gemini Nano (online + offline) and Cloud-safe mode ([`docs/submission/NANO_CHECKLIST.md`](./submission/NANO_CHECKLIST.md)) |
