# VeilBench Relational Hints & Outbound Threat Model

> Covers VB-109 (quantifying the information surface of Split-Knowledge relational hints) and VB-054 (honest characterization of Layer 3 pre-flight verification).

## 1. What Leaves the Device

When a user approves Stage 4 cloud escalation, the outbound payload contains:
1. **Tokenized document text**: detected names, organizations, addresses, IDs, bank accounts, dates, URLs/handles, and monetary amounts are replaced on-device with opaque sequential tokens (e.g., `[MONEY_AMOUNT_1]`, `[SENSITIVE_DATE_2]`).
2. **Structural contract terms**: percentages (`50%`), payment windows (`Net-90`), and durations (`36 months`) remain readable so the cloud model can reason about clause fairness.
3. **Coarse relational hints** (`src/core/relationalHints.ts`):
   - `money_compare`: pairwise ordering (`>`, `<`, `=`) and a coarse percentage-difference bucket (`0%`, `<5%`, `5-15%`, `15-30%`, `>30%`) for same-currency amounts.
   - `money_incomparable`: explicit note that two amounts use different currencies and cannot be compared numerically.
   - `date_order`: pairwise ordering (`before`, `after`, `same_day`) and a coarse day-gap bucket (`same day`, `1-7 days`, `8-30 days`, `1-6 months`, `>6 months`).
   - Hard cap: at most `MAX_RELATIONAL_HINTS` (24) pairs; when truncated, cross-document pairs are prioritized first and truncation is explicitly signaled.
4. **Pixel-burned images** (only if the user attached an image/scan and reviewed the masked preview): regions are painted solid black on an off-screen canvas before encoding to PNG.

## 2. Information Leakage Analysis of Relational Hints

Relational hints deliberately trade a small, bounded amount of structural metadata for cross-document reasoning quality without transmitting raw numbers:

| Signal sent to cloud | What the cloud CAN infer | What the cloud CANNOT infer |
| :--- | :--- | :--- |
| `[MONEY_AMOUNT_1] > [MONEY_AMOUNT_2]` (`5-15%`) | One fee is 5–15% higher than the other | Exact dollar/TWD magnitude (could be \$480 vs \$420 or \$480,000 vs \$420,000) |
| Multiple pairs + a structural percentage (`50% deposit`) | Relative ratios across a chain of amounts (e.g., if deposit = 50% of total, ratios narrow) | Absolute currency scale or exact invoice amount |
| `[SENSITIVE_DATE_1]` before `[SENSITIVE_DATE_2]` (`8-30 days`) | Timeline ordering and approximate window | Exact calendar date, year, or birth date |
| `rawContentHash` (local only) | **Never sent to cloud** and hidden by default in UI (VB-173) | Preimage of short low-entropy inputs |

### Mitigations Implemented
1. **Cross-document priority**: `buildRelationalHints()` prioritizes cross-document pairs over intra-document pairs so unrelated amounts within one document do not crowd out or over-expose ratios.
2. **Deposit/rate exclusion**: `moneyKind` (`total` vs `part`) prevents deposits, hourly rates, or penalties from triggering false walk-away gaps (`src/core/decisionCard.ts`).
3. **Coarse buckets**: percentage differences use 5 wide buckets (`0%`, `<5%`, `5-15%`, `15-30%`, `>30%`); exact subtraction (`{{DIFF:[A]-[B]}}`) is performed exclusively on-device.
4. **Honest Layer 3 scope (VB-054)**: Layer 3 (`assertPayloadZeroLeak`) deterministically verifies that every enabled vault entry and every hard-blocked pattern is absent from the outbound payload. Because Layer 3 uses the same deterministic/contextual detectors as Layer 1–2, VeilBench also provides `scanResidualRisks()` to warn users about remaining unmasked multi-digit numbers, capitalized phrases, or `@` fragments before escalation.
5. **Local-only raw hash (VB-173)**: `rawContentHash` is never included in outbound payloads or downloadable receipts (`veilbench-outbound.json`), and is hidden behind an explicit reveal toggle in the Payload Inspector UI.

## 3. Out-of-Scope Threats
- A compromised browser/OS or malicious browser extension with host permissions can read the page DOM before masking.
- Non-standard PII formats missed by both deterministic rules and on-device Gemini Nano (measured at 44/50 in `docs/BENCHMARK.md` with Nano, 35/50 rules-only) require user review in the Privacy Airlock.
