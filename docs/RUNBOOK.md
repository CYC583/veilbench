# VeilBench Judging-Window Incident Runbook (VB-085, VB-086, VB-157, VB-203)

> One-page decision table for keeping `https://veilbench-hybrid-ai.web.app/` healthy on the Spark free tier during judging (Dec 10–16, 2026).

| Symptom | Where to check | Immediate action (no code deploy) | Verification |
| :--- | :--- | :--- | :--- |
| **Cloud 429 / Quota exhausted** | Firebase Console → AI Logic / Quotas; `docs/ops/QUOTA_CALENDAR.md` | Switch `cloud_model_name` in Remote Config to fallback (`gemini-3.5-flash-lite` ↔ `gemini-3.6-flash`) or enable cached-demo fallback | Open live URL in Incognito → run 30-second demo |
| **App Check 403 / 24h throttle** | Firebase Console → App Check → Web app (`reCAPTCHA Enterprise`) | Verify domain `veilbench-hybrid-ai.web.app` is registered; confirm TTL ≥ 1h; if reCAPTCHA 10k/mo is near limit, pause all automated checks | Reload live URL → confirm Local Only auto-degradation or App Check Verified |
| **Model deprecated / empty reply** | Firebase Console → Remote Config (version history) | Publish Remote Config parameter `cloud_model_name` with active Gemini Flash-Lite model ID | Run 1 manual smoke check after 16:00 Taipei |
| **Bad Hosting deploy** | Firebase Console → Hosting → Release history | Click **Rollback** on the previous verified release (or checkout previous good SHA and run `npm run build && firebase deploy --only hosting --project petmemo-b0379`) | Run `npm run check:live` |
| **Firestore daily write spike** | Firebase Console → Firestore → Usage | Confirm opt-in cloud history is OFF by default (`VB-059`); `firestore.rules` enforces 12-excerpt / 1500-char caps (`VB-110`) | Confirm reads < 50k/day, writes < 20k/day |

## Emergency CLI Commands (Spark-safe, always `--only`)
```bash
# Verify live bundle matches local commit
npm run check:live

# Roll back Hosting from a known-good commit
npm run build && firebase deploy --only hosting --project petmemo-b0379
```
