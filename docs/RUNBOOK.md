# Runbook

Short procedures for keeping the live site working. Site: https://veilbench-hybrid-ai.web.app/ ·
Hosting site id: `veilbench-hybrid-ai`. The project stays on the free Spark plan: never enable billing
to fix an incident. Findings and setting changes are logged in [`docs/ops/QUOTA_LOG.md`](./ops/QUOTA_LOG.md).

## 1. Check which build is live

```bash
npm run check:live
```

It prints the build id in the live bundle (`<commit>-<UTC time>`) and fails if the outbound envelope
marker is missing. Run it after every deploy and after every rollback.

## 2. Roll back Hosting

Use this when a deploy breaks the live site.

**Console (fastest, no build needed).**
1. Firebase Console → Hosting.
2. In **Release history**, find the last release that worked.
3. Open the menu on that row → **Roll back**.
4. Run `npm run check:live`; the build id must be the older one.
5. Open the site, press **Run the 30-second demo**, and confirm the decision card appears.

**Command line.** The Firebase CLI has no rollback command. Deploy the last good commit again:

```bash
git switch --detach <last-good-commit>
```

```bash
npm ci && npm run build
```

```bash
firebase deploy --only hosting
```

The build needs the production `.env.local` (never committed). Without it the site deploys with no
Firebase configuration and shows the local preview mode only. `firebase hosting:clone
SOURCE_SITE_ID:@VERSION_ID TARGET_SITE_ID:live` also re-releases an older version, if you have its
version id from the Console.

## 3. Switch the cloud model in an emergency

The model chain is read from Remote Config, so no deploy is needed. Use this when a model is retired,
redirected or out of quota. On 2026-12-01 Google redirects `gemini-2.5` models; this project does not
use them (checked 2026-11-28, see the log).

| Parameter | Purpose | Value on 2026-11-28 |
| :-- | :-- | :-- |
| `cloud_model_name` | First model tried | `gemini-3.5-flash-lite` |
| `cloud_model_fallbacks` | JSON list tried next, in order | `["gemini-3.6-flash"]` |
| `cloud_fallback_model_name` | Older single fallback, kept in step | `gemini-3.6-flash` |

1. Save the current template first: `firebase remoteconfig:get -o rc-backup.json` (keep the file out of git).
2. Firebase Console → Remote Config → edit `cloud_model_name` (and the fallbacks if needed) → **Publish changes**.
3. Reload the live site. The bottom bar shows the model names in use; run the demo once.
4. To undo: Remote Config → **Change history** → pick the previous version → **Roll back**, or
   `firebase remoteconfig:rollback --version-number <n>`.

Only model names that Firebase AI Logic serves on the free plan may be used.

## 4. Daily usage check during judging

The free plan sends no alerts, so usage is looked at by hand. Quotas reset around midnight Pacific time.

- **Firestore** (50,000 reads, 20,000 writes, 20,000 deletes per day): Firebase Console → Firestore → Usage.
- **reCAPTCHA Enterprise** (10,000 assessments per month, shared by every visitor and every test):
  Google Cloud Console → Security → reCAPTCHA → the site key → Metrics.
- **Gemini requests**: Firebase Console → AI Logic → the monitoring tab, once AI monitoring is on.

If a quota is spent, the app keeps working in a reduced way: masking, the Layer 3 check and the exact
gap run on the device, and the built-in samples show a recorded result with a **Cached demo result**
badge when the live cloud call fails.
