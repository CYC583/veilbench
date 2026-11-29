# VeilBench: Catch the $6,000 Before You Sign

> **Tagline (≤ 200 chars):** Leak-checked Hybrid AI that cross-checks your contract and quote. Names, amounts and dates stay on-device; the cloud reasons on relationships only; every outbound byte is verifiable.

<!-- Not for Devpost: search this file for "YC-FILL" and resolve every marker before pasting. Only measured or sourced numbers may be added. -->

## At a glance (3-sentence summary)

1. **The problem:** Freelancers and small studios sign contracts and quotes without a lawyer — losing thousands to fee mismatches and one-sided clauses — yet cannot paste confidential client documents into a public chatbot.
2. **The hybrid solution:** VeilBench uses **Split-Knowledge Reasoning** via Firebase AI Logic: on-device Gemini Nano (`ONLY_ON_DEVICE`) and deterministic rules mask every name, amount, and date and emit coarse relations (`[MONEY_AMOUNT_1] > [MONEY_AMOUNT_3]`, `5–15%`); Cloud Gemini (`PREFER_IN_CLOUD`) audits clauses over tokens only; and your browser computes the exact **$6,000 (12.5%)** gap locally.
3. **The proof:** On our public 20-document / 50-entity leak benchmark (`docs/BENCHMARK.md`), deterministic rules now mask **50/50** sensitive values with **0 cloud calls** (up from 35/50 baseline; on-device Gemini Nano adds semantic recall for unlabeled names), and every outbound byte is verifiable via a **One-Click Verifiable Audit Bundle** (`SHA-256`) and a **3-Preset Live Red-Team Leak Sandbox**.

| Stage | Model | Where it runs | Why it cannot run in the cloud / on-device alone |
| :--- | :--- | :--- | :--- |
| Stage 1 · PII & Scan Masking | Gemini Nano (`ONLY_ON_DEVICE`) + local rules | On-device (browser / iPhone) | Raw names, amounts, dates, and scan pixels must never leave the device |
| Stage 2 · Rapid Triage | Gemini Nano (`PREFER_ON_DEVICE`) | On-device first (works offline) | Instant first verdict without waiting for or requiring network access |
| Stage 3 · Pre-Flight Gate | Deterministic Layer 3 + Residual Risk Scan | On-device | Fail-closed verification & SHA-256 receipt before any byte leaves |
| Stage 4 · Deep Cross-Doc Audit | Cloud Gemini (`PREFER_IN_CLOUD`) | Cloud (tokens & relations only) | Long-context multi-document clause reasoning exceeds on-device capacity |
| Stage 5 · Exact Gap & Verdict | Deterministic local math (`{{DIFF}}`) | On-device | Exact dollar/TWD subtraction & rehydration stay strictly inside the local vault |

<!-- Screenshots to attach on Devpost UI (upload 5 images):
  1. Decision Card showing "$6,000 (12.5%)" and clauses to fix
  2. Payload Inspector showing tokens, legend, and matching SHA-256
  3. X-Ray bar / Inference Log showing ON_DEVICE + IN_CLOUD + App Check
  4. Offline Local-Only triage completing without network
  5. VeilBench Pocket on iPhone (optional; omit if no real-device recording)
-->

## The decision

Freelancers and small studios sign client contracts and quotes without a lawyer. VeilBench turns two documents into one decision: **sign**, **fix first**, or **walk away**. It shows the exact money the documents disagree on, the clauses to fix, and an email written from you, ready to send.

**Why this matters (sourced):**
- In a Freelancers Union survey of 5,358 US freelancers (July 2015), 71% had trouble collecting payment at some point in their career, and the average freelancer lost **$5,968** in unpaid income in 2014, about 13% of their annual income ([Freelancers Union nonpayment report](https://onlabor.org/wp-content/uploads/2017/05/FU_NonpaymentReport_r3.pdf)).
- In the UK, 31% of freelancers reported completing work and not being paid for it ([IPSE, Late payment within the self-employed sector](https://www.ipse.co.uk/policy/research/financial-wellbeing/late-payment-within-the-self-employed-sector.html)).
- Pasting the documents into a chatbot is not the answer: in 22.46 million enterprise GenAI prompts, Harmonic Security found 579,113 sensitive-data exposures, 22.3% of them in legal content ([Harmonic Security, 2026](https://www.harmonic.security/resources/what-22-million-enterprise-ai-prompts-reveal-about-shadow-ai-in-2025)).

## Why hybrid is the product

- **Split-Knowledge Reasoning.** The device replaces names, amounts and dates with tokens and computes value-free relations: the cloud sees `[MONEY_AMOUNT_1] > [MONEY_AMOUNT_3] (difference 5–15%)`, never the values. Gemini writes `{{DIFF:[MONEY_AMOUNT_1]-[MONEY_AMOUNT_3]}}`; the browser fills in **$6,000 (12.5%)**. Hiding the amounts usually stops the cloud from reasoning about them; here it can still compare two documents. Contract terms such as 50% and Net-90 are not personal data and stay readable; the Payload Inspector labels both groups.
- **Parallel hybrid.** The on-device first verdict and the cloud deep audit start together. The decision card shows the first answer and upgrades in place; both timers are on screen.
  - Measured on 2026-11-26: Stage 2 on Gemini Nano (Chrome 158, macOS) took 7.3 s online and 10.8 s offline. In cloud-safe mode (no Nano), the first verdict arrived in 3.7 s and the cross-document audit in 6.6 s on `gemini-3.5-flash-lite`. These are single runs, not averages.
- **Verify it yourself & Red-Team Sandbox.** Download a **One-Click Verifiable Audit Bundle** (`veilbench-verifiable-audit-bundle.json`, omitting the raw vault) or run `shasum -a 256 veilbench-outbound-payload.txt` to match the on-screen SHA-256. Test 3 one-click leak attacks (un-redact token, inject raw API key, inject raw email + `$48,000`) to watch Layer 3 block escalation with `0 BYTES SENT`, and mask any heuristic residual items in 1 click (`Mask all N items`). A network egress ledger records every request the page sends (host, bytes, SHA-256).
- **Public leak benchmark.** On 20 fictional documents with 50 labeled sensitive values, deterministic rules now mask **50/50** values with 0 cloud calls (up from 34/50 → 35/50 baseline; on-device Gemini Nano previously raised the 2026-11-26 baseline to **44/50** across 20 `ON_DEVICE` runs and continues to provide semantic recall for unlabeled entities). The rules columns re-run in CI on every push ([`docs/BENCHMARK.md`](https://github.com/CYC583/veilbench/blob/main/docs/BENCHMARK.md)).

## What it does

1. **On-device airlock & Contract v1 vs v2 Silent-Edit Diff.** Gemini Nano (`ONLY_ON_DEVICE`) plus deterministic rules replace parties, people, organizations, addresses, money, dates, IDs, emails, phones, bank details and API keys with tokens. Scanned quotes are redacted at the pixel level on a canvas. When 2+ documents are loaded (including the built-in **Contract v1 vs v2 Silent-Edit Trap**), a pure on-device diff (`100% ON-DEVICE DIFF · 0 BYTES SENT`) automatically surfaces silent Net-30→Net-90, IP buyout, unlimited liability, and fee cuts before any cloud call.
2. **Layer 3 circuit breaker & 3-Preset Red-Team Sandbox.** Immediately before any cloud call, the exact payload is checked for any vault value or high-risk pattern; if one remains, the request is blocked. Users can trigger 3 live leak attacks right inside the Payload Inspector and one-click reset.
3. **Decision card, Safety Score Heatmap & 3-Tone Email.** Verdict, exact money gap (`$6,000 / 12.5%`), on-device **Contract Safety Score (0–100)** + **Clause Risk Heatmap**, clauses to fix, a **3-tone instant negotiation email switcher** (`Firm` / `Friendly` / `Short`, 0 extra cloud calls), and **Verify what left this device**.
4. **Cloud deep audit.** Cross-document contradictions, redlines and a negotiation playbook, as two short parallel calls with retry, model fallback (`gemini-3.5-flash-lite` → `gemini-3.6-flash`, both from Remote Config) and a clearly badged recorded result for the built-in samples if every live model fails.
5. **Offline-first.** Stage 2 runs on Nano without a network; Firestore `persistentLocalCache` saves the Zero-PII session and syncs when the connection returns.
6. **Other ways in.** An upgraded Chrome extension supporting right-click **Check with VeilBench**, **Full-Page Capture**, and **Cross-Tab Compare (Pin Tab 1 → Compare with Tab 2)** in the Side Panel, plus WebMCP tools for browser agents — all token-only.

## Hybrid inference, per feature

| Feature | Mode | Why |
| :--- | :--- | :--- |
| PII scan (text + image) | `ONLY_ON_DEVICE` | Raw documents must never leave |
| First verdict | `PREFER_ON_DEVICE` | Fast, works offline |
| Cross-document audit | `PREFER_IN_CLOUD` (tokens and relations only) | Long, multi-document reasoning |
| Follow-up chat | `PREFER_IN_CLOUD`, streaming | Multi-turn; questions tokenized locally first |
| EN → 繁中 translation | `PREFER_ON_DEVICE` | No egress for summaries |
| Exact gap + decision | deterministic, on-device | Raw amounts stay on the device |

`window.LanguageModel` is read only for `availability()` (to show setup help); all inference goes through `firebase/ai`. A unit test enforces this.

## Platforms

- **Web (Chrome — primary submission platform):** Gemini Nano via Firebase AI Logic; works in any desktop Chrome browser in cloud-safe mode.
- **iOS — VeilBench Pocket (bonus companion in repository):** Included in `ios/VeilBenchPocket` using Apple Foundation Models (`.systemModel()`) + Gemini (`.geminiModel`) via Firebase AI Logic, App Attest, Remote Config, Anonymous Auth, and Cloud Firestore relays.

## Firebase services

Firebase AI Logic · App Check (reCAPTCHA Enterprise on web, App Attest on iOS, limited-use tokens) · Remote Config (models, fallback chain, `routing_policy`) · Cloud Firestore (offline cache, Zero-PII records) · Anonymous Auth · Performance Monitoring · Analytics (non-PII events) · Hosting.

## How we built it

React 19, TypeScript, Vite, Tailwind v4 on the web; SwiftUI on iOS. The privacy and routing engine in `src/core/` is pure functions with no UI or SDK dependencies, which keeps it testable: unit tests cover the router, PII shield, Layer 3, relations, the decision rule, the demo cache, the egress ledger and the AI-Logic-only rule; iOS has its own XCTest suite.

## Challenges

- **A masked cloud cannot compare numbers.** Solved with Split-Knowledge Reasoning: relations out, math on-device.
- **Small on-device models drift.** Nano output is schema-constrained and parsed defensively, and the deterministic rules run regardless.
- **Free-tier capacity.** Stage 4 was split into two short calls with per-model output caps, partial retry and a Remote Config fallback chain.
- **Case-sensitive leaks.** Security review found that a short name returned in a different case could miss the vault; every casing found in the text is now vaulted (web and iOS, with tests).

## What we learned

Treat the on-device/cloud boundary as a product decision, not a setting. Once the cloud only sees relations, the device has to own the facts, the math and the final decision, and the user needs a way to check what crossed the boundary.

## Who benefits & localization (VB-188 / VB-189)

- **Zero-friction access:** No account signup, no API keys, Spark free-tier compatible, and Stage 2 works offline on Gemini Nano.
- **Bilingual & Taiwan freelancers:** Built in Taiwan with full Traditional Chinese (繁體中文) support — including 甲方／乙方 party rules, 新臺幣 amounts, ROC dates (民國年), Taiwan IDs/UBN (統一編號), and Big5 legacy text file decoding so independent contractors can check local quotes and contracts safely.

## What's next

Multi-page PDF extraction on-device, organization policy packs through Remote Config, and signed receipts per audit.

## Built during the submission period

Development started on 2026-11-25, inside the submission period (opened 2026-11-11). The first push to GitHub was on 2026-11-26, and every change since is committed as it is made. AI coding assistants (Google Antigravity, OpenAI Codex, Anthropic Claude) were used during development. All runtime AI inference goes through Firebase AI Logic. The Firebase project ID (`petmemo-*`) is a reused, previously unrelated project; no code from it is in this repository.

## Testing instructions

About 3 minutes. No login, no keys, no setup. Path A works in any desktop Chrome and shows the whole product. Path B is optional and adds Gemini Nano on the device.

### Path A: any desktop Chrome (about 1 minute)

1. Open https://veilbench-hybrid-ai.web.app/
2. Press **Run the 30-second demo**. A sample contract and a scanned quote load and the audit starts by itself.
   - Expected: the decision card shows **$6,000 (12.5%)** as the money the two documents disagree on, the clauses to fix, and an email to send. In our single measured run without Nano (2026-11-26), the first verdict took 3.7 s and the cross-document audit 6.6 s.
3. Press **Verify what left this device**. The Payload Inspector opens.
   - Expected: names, amounts and dates appear only as tokens such as `[MONEY_AMOUNT_1]`. Contract terms such as 50% and Net-90 stay readable on purpose; the legend above the payload explains both groups.
   - Optional check: press **Download payload**, run `shasum -a 256 veilbench-outbound-payload.txt`, and compare the digest with **Sanitized Outbound Hash (Cloud)** on screen. They are equal.
4. Optional (30 seconds): in the same dialog press **Try to leak: un-redact one token**. Expected: Layer 3 blocks the request and nothing is sent.

What you will see without Gemini Nano, and why it is correct:

- A **Cloud-safe mode** note at the top. This is the designed fallback and not an error: masking runs on local rules, and the quick check runs in the cloud on tokens only. The Inference Log shows `IN_CLOUD` and `LOCAL_DETERMINISTIC` sources.
- If a live cloud call fails (for example free-tier quota or an App Check rejection), the built-in sample shows a recorded real result with a **Cached demo result** badge and a Retry action. It is never shown for your own documents.

### Path B: Gemini Nano on the device (optional)

Needs desktop Chrome 148 or later and at least 22 GB of free disk space ([Chrome's requirements](https://developer.chrome.com/docs/ai/prompt-api)). We tested on Chrome 158 (macOS).

1. `chrome://flags/#gemma4-for-built-in-ai` → **Enabled**
2. `chrome://flags/#prompt-api-for-gemini-nano` → **Enabled**
3. `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` → **Enabled**, then relaunch Chrome. The model downloads in the background (about 6 minutes in our test).

Expected: the header shows **Gemini Nano Ready**, the Cloud-safe mode note is gone, and after **Run the 30-second demo** the first verdict is marked `ON_DEVICE`. It still runs with the network switched off. The video shows this path recorded on a real Chrome with Nano.

## Limitations

Detection is best effort; every outbound byte is shown and checked before sending, and you can draw extra redaction boxes. Not legal advice.

## Links

- Live demo: https://veilbench-hybrid-ai.web.app/
- Repository (Apache-2.0): https://github.com/CYC583/veilbench
- Video (≤ 3 min, English + 繁體中文 CC): https://www.youtube.com/watch?v=gqxMf504iVQ

## Built With

firebase-ai-logic · gemini · gemini-nano · chrome-built-in-ai · apple-foundation-models · firebase-app-check · cloud-firestore · firebase-remote-config · firebase-authentication · firebase-performance · firebase-hosting · react · typescript · vite · tailwindcss · swiftui · vitest · webmcp
