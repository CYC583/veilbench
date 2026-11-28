# VeilBench Pocket — iOS Real-Device Checklist (VB-081, VB-154, VB-155)

> Optional (Y5). Only required if switching from Platform Decision Option (b) (Web primary + iOS Bonus Companion) to Option (a) (checking iOS on Devpost). No TestFlight build is required; a 15-second real-device recording satisfies visual verification.

## 1. Release Build & App Attest Verification (VB-154)
- [ ] Confirm `ios/VeilBenchPocket/VeilBenchPocket/GoogleService-Info.plist` is present locally (never committed — gitignored).
- [ ] In Firebase Console → **App Check → Apps → iOS (`com.cyc583.veilbench.pocket`)**, confirm **App Attest** is registered with your Apple Team ID.
- [ ] Build and run the **Release** configuration on a physical Apple Intelligence-capable iPhone (iOS 26+).
- [ ] Verify Stage 1 runs on-device (`ON-DEVICE · Apple Foundation Models`) and Stage 4 succeeds against Cloud Gemini with App Attest (no `"Cloud not configured"` banner).

## 2. End-to-End Relay Handoff Verification (VB-155)
- [ ] Complete an audit on iPhone → tap **Create share link** → tap **Share audit link**.
- [ ] Open the `https://veilbench-hybrid-ai.web.app/#relay=<32-hex>` link on desktop Chrome.
- [ ] Verify:
  1. The `#relay=` fragment is stripped from the browser address bar immediately.
  2. Tokenized flags and sanitized email render on desktop.
  3. After 15 minutes, reopening the same link displays a friendly expired/not-found message (enforced by `firestore.rules`).

## 3. 15-Second Recording for Demo Video (VB-081)
- [ ] Record 15 seconds on the real iPhone showing: Sample load → On-device masking → Cloud tokenized audit → Share link.
- [ ] Update `DEVPOST_SUBMISSION.md` `[[YC-FILL: A5 ...]]` marker only after this recording is embedded in the YouTube video.
