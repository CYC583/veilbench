# Devpost Platform Selection Strategy (VB-004)

## Default Recommendation: Option (b) — Web / Chrome Primary, iOS as Bonus Companion
- **Devpost platform checkboxes:** Select **Web / Chrome**.
- **iOS (`ios/VeilBenchPocket`):** Keep in the repository and README as a **Bonus iOS Companion** demonstrating Apple Foundation Models + Gemini via Firebase AI Logic, rather than claiming it as a primary judge-installable platform.
- **Why:** Judging rules require claimed platforms to be runnable as shown in the video. iOS requires Xcode 27+, an Apple Intelligence-eligible iPhone, and App Attest registration (no public TestFlight build).

## Switching to Option (a) — Web + iOS
Only check **iOS** on Devpost if YC completes **Y5** (`docs/submission/IOS_DEVICE_CHECKLIST.md`):
1. Record 10–15 seconds on a real iPhone running VeilBench Pocket (Release build with App Attest) showing on-device extraction + cloud tokenized audit + `#relay=` handoff to the web app.
2. Include that clip in the public YouTube demo video.
3. Replace the `[[YC-FILL: A5 ...]]` marker in `DEVPOST_SUBMISSION.md` with the real-device statement.
