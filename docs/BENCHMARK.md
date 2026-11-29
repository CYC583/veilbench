# Public Leak Benchmark

Measured across **20 fictional English documents** containing **50 labeled sensitive values** (`bench/corpus.mjs`).

- **2026-11-29 (current `main`):** After expanding general contextual rules (standard organization suffixes, role-attributed person names, and structured hyphenated reference IDs — zero corpus hardcoding), deterministic rules alone mask **50 / 50** labeled values with **0 cloud calls**.
- **2026-11-26 baseline (`bench/nano-result.json`):** Prior to the contextual rule expansion, deterministic rules alone masked **34 / 50** (then **35 / 50**), while adding Chrome on-device **Gemini Nano** masked **44 / 50** across all 20 runs (`Actual Source = ON_DEVICE`, `0` cloud calls, combined SDK latency `33,511 ms`). Re-running `/bench/nano.html` on Chrome with Gemini Nano updates `bench/nano-result.json`.

| Mode | Masked or blocked by circuit breaker | Still present in sendable prompt | Blocked requests |
| :--- | ---: | ---: | ---: |
| Rules only (current `main`) | **50 / 50** | 0 / 50 | — |
| Rules + Layer 3 (current `main`) | **50 / 50** | 0 / 50 | 0 / 40 |
| Gemini Nano (on-device) + rules (2026-11-26 baseline) | **44 / 50** | 6 / 50 | — |

Each labeled value is scored once per document. The scorer builds the exact `analysis` and `playbook` prompts used by the production app and checks for exact-string exposure (case-insensitive). If either sendable prompt still contains the original labeled value, it is counted as leaked. The second mode runs the production Layer 3 circuit breaker with that document's local vault; none of the 40 requests tripped a hard block on this corpus, so its count matches rules-only. This benchmark covers exact-string exposure in text only; partial exposure, semantic re-identification, images, false-positive rate, and other languages require separate evaluation.

The Nano column calls the production Stage 1 Firebase AI Logic on-device scanner from the browser. All 20 runs reported `Actual Source = ON_DEVICE` with `0` cloud calls and a combined SDK-recorded latency of **33,511 ms**. The six documents that still exposed one value each were `lease`, `referral`, `follow-up`, `transfer`, `itinerary`, and `memo`. The corpus uses fictional names, reserved `.example` domains, documentation IP ranges, and fictional numbers, with outbound connections restricted on the benchmark page.

## Reproduce

1. In the repository, run `npm ci` and `npm run bench`. Node re-runs the rules and Layer 3 columns, then verifies the corpus hash, document IDs, `ON_DEVICE` source, and score bounds recorded from Chrome.
2. In Chrome with a local Firebase Web config and Gemini Nano ready, run `npm run dev`, open `/bench/nano.html`, and click **Run on-device benchmark**.
3. Once all 20 documents finish, download the result to `bench/nano-result.json` and re-run `npm run bench`. If any row falls back to another inference source, the benchmark aborts. CI verifies the dated Chrome record checked into the repository.

[20-document labeled corpus](../bench/corpus.mjs) · [Scoring implementation](../bench/score.mjs) · [Per-document Chrome record](../bench/nano-result.json)
