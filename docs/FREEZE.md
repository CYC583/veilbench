# Submission Code Freeze & Judging-Window Change Policy (VB-027)

## Freeze Schedule
- **Code freeze:** `2026-11-30 14:00 (Asia/Taipei)`
- **Submission tag:** `submission-v1` (created via `scripts/release-submission.sh` at final release)
- **Judging window:** `2026-12-10` through `2026-12-16`

## Rules During Judging (Dec 10–16)
1. **No breaking code or Hosting deployments** after `submission-v1` is tagged, unless a critical outage blocks judges from running the live demo.
2. **Permitted hotfixes without redeploying code:**
   - Firebase Remote Config model switching (`cloud_model_name`, `cloud_model_fallbacks`, `routing_policy`)
   - Server prompt template version rollback
   - Emergency cache-only demo switch (if free-tier quota is exhausted)
3. **Mandatory verification before any emergency Hosting hotfix:**
   - `npm run verify` + `npm run e2e` must pass locally.
   - Immediately after deploy, run `npm run check:live` and `node scripts/final-regression.mjs`.
   - Keep the previous Hosting release ID recorded in `docs/RUNBOOK.md` for 1-click rollback.
