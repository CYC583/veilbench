# Judging-Window Free-Tier Quota & Reset Calendar (VB-083)

> Applies to the Spark (free) tier Firebase project `petmemo-b0379` (`https://veilbench-hybrid-ai.web.app/`).

## Reset Windows

| Quota | Free-Tier Limit | Reset Schedule | Taipei (UTC+8, Winter) |
| :--- | :--- | :--- | :--- |
| **Gemini Developer API (RPD)** | Primary (`gemini-3.5-flash-lite`) + fallback | Midnight Pacific Time (PST, UTC-8) | **16:00 daily** |
| **reCAPTCHA Enterprise (App Check)** | 10,000 assessments / month | 1st of each calendar month (UTC) | **Dec 1, 08:00** |
| **Cloud Firestore** | 50k reads / 20k writes / 20k deletes / day; 1 GiB storage | Midnight Pacific Time | **16:00 daily** |
| **Firebase Hosting** | 360 MB / day transfer | Daily rolling | Daily |

## Operating Rules for Judging (Dec 10–16, 2026)

1. **Before Dec 1:** Conserve remaining November reCAPTCHA Enterprise assessments; avoid running bulk automated live-site tests.
2. **Dec 1 – Dec 9 (Final prep):** Fresh 10,000/month reCAPTCHA bucket. Run at most 3 full live regressions on submission day (`VB-013`).
3. **Dec 10 – Dec 16 (Judging window):**
   - Keep `.github/workflows/canary.yml` **scheduled trigger OFF** (manual dispatch only).
   - Run **at most 1 manual live smoke check per day** (after 16:00 Taipei if checking fresh daily quota).
   - If a live cloud call hits 429, VeilBench's built-in fallback chain and clearly badged cached sample result keep the demo functional for judges.
   - Never upgrade to Blaze or attach a billing account.
