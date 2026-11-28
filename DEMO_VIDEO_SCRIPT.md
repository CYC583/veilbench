# VeilBench — Demo Video Script (target 2:45, hard limit 3:00)

- **Format:** 1920×1080, English voiceover, English subtitles (`.srt` from the lines below). Upload to YouTube as **Public** at least a day early and check the captions.
- **Rule:** only show numbers measured in this recording or already measured and dated in DEVPOST. No real personal data on screen; close any DevTools panel that shows tokens or keys.

## Before recording

1. Chrome with Gemini Nano ready (the **Gemini Nano Ready** chip appears in the top header bar `TopCommandBar` — note that `NanoSetupBanner` hides itself once `nanoStatus === "available"`), live site, zoom 100%. Record the real Nano path, not cloud-safe mode: judges without the Nano flags see cloud-safe mode themselves (DEVPOST testing instructions, Path A), so the video is where they see Path B. Keep the **Gemini Nano Ready** badge and one `ON_DEVICE` row of the Inference Log in frame at least once.
2. X-Ray bar shows **App Check: Verified** (or neutral standby) and the Remote Config models.
3. Have Chrome DevTools ready for the 10-second split-screen Network proof (filtered to `firebasevertexai`) and the 8-second Offline toggle.
4. iPhone 18 Pro with VeilBench Pocket installed (screen recording on), if the iOS segment is used.
5. A terminal window ready in the folder where downloads land.

## First 30 seconds (hook → pain → Split-Knowledge proof)

| Time | Screen | Voiceover |
| :-- | :-- | :-- |
| 0:00–0:05 | Decision card already on screen: **Don't sign yet — fix first · $6,000 (12.5%) · 1 clause to fix** | Before you sign a client contract, this is what you need to see: a $6,000 gap hiding between the contract and the quote. |
| 0:05–0:15 | Cut back to home screen; press **Run the 30-second demo**. Contract + scanned quote load; two timers start. | $6,000 hidden across two documents — but you can't paste client contracts into a public chatbot. VeilBench splits the work between your device and the cloud. |
| 0:15–0:24 | Payload Inspector: names, amounts and dates appear as tokens (`[MONEY_AMOUNT_1] > [MONEY_AMOUNT_3]`, `5–15%`); structural terms like 50% and Net-90 stay readable. | Your device masks every name, amount, and date, and sends only coarse relationships to Gemini. Your browser computes the exact $6,000 gap and drafts your reply. |
| 0:24–0:30 | **Verify what left this device** → download → terminal `shasum -a 256` → matching digest. | You don't have to trust us. Every outbound byte is hashed — verify it yourself. |

## The rest (2:15)

| Time | Segment | Voiceover (short) |
| :-- | :-- | :-- |
| 0:30–0:42 | **Split-screen hybrid proof (VB-074).** Left: Chrome DevTools Network filtered to `firebasevertexai` showing token-only JSON payload; Right: App + X-Ray showing `ON_DEVICE` and `IN_CLOUD` tags. | On the left, DevTools Network shows the real request leaving Chrome: tokens and relationships only. On the right, X-Ray logs both on-device Nano and cloud Gemini. |
| 0:42–0:52 | **Offline & graceful degradation (VB-075).** Title card: *"Local-first, cloud when it helps."* DevTools → Offline → Run → Local Only `ON_DEVICE` first verdict finishes → back Online → Cloud deep audit upgrades in place. | Switch off the network: the on-device first verdict still completes locally. Reconnect, and the cloud deep audit upgrades the decision in place. |
| 0:52–1:05 | **Try to leak.** Un-redact one token → Layer 3 circuit breaker blocks the request; residual risk panel highlights remaining items; egress ledger shows nothing sent. | If anything private is still exposed, Layer 3 blocks the request before a single byte leaves. |
| 1:05–1:18 | **Egress ledger + outbound.json.** Every cross-origin request, bytes, "Layer 3 text: yes", opt-in cloud history OFF by default. | Every request the page makes is recorded in the egress ledger, and cloud history is off by default. |
| 1:18–1:48 | **iOS (real iPhone, optional).** VeilBench Pocket: Apple Foundation Models mask the quote on-device, then the Gemini audit on tokens. | The same airlock on iPhone, using Apple Foundation Models and Gemini through Firebase AI Logic. |
| 1:48–2:00 | **Benchmark.** `docs/BENCHMARK.md` table (35/50 rules → 44/50 Nano+rules) and green CI badge. | Our leak benchmark runs in CI on every commit: 44 of 50 values caught with on-device Nano, with zero cloud calls. |
| 2:00–2:20 | **Firebase.** Remote Config tab (model chain, routing policy, Refetch), App Check, Inference Log sources. | Remote Config swaps models and policies live; App Check protects every cloud call. |
| 2:20–2:35 | **Real users.** One measured result and one quote from the freelancer test (only if measured). | — |
| 2:35–2:45 | Close on the decision card and the URL. | VeilBench. Catch the gap before you sign. |

Drop or shorten a segment if its evidence is not ready (iOS without a device recording, user test without real results). Keep the total under 2:50.
