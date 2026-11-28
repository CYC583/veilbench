# Quota and operations log

What was checked on the production Firebase project, what was changed, and what still needs a person.
No tokens, keys or full configuration dumps are stored here.

## 2026-11-28: baseline review (C02)

**How it was checked.** Read-only Firebase CLI commands (`remoteconfig:get`, `remoteconfig:versions:list`,
`hosting:channel:list`, `apps:list`, `firestore:databases:list|get`, `firestore:indexes`) and
unauthenticated HTTPS probes that send no App Check token and no sign-in. The Google Cloud CLI is not
installed on the operator machine, so nothing that needs `gcloud` or an admin REST call was read or
changed. **No setting was changed in this review**, so there is nothing to roll back.

Nothing here enabled billing, deployed, created a user, or wrote production data.

| Item | Status | Finding |
| :-- | :-- | :-- |
| VB-024 App Check token TTL (reCAPTCHA Enterprise) | Not read, not changed (needs Console) | The Firebase CLI has no command for App Check settings. Default TTL is 1 hour; allowed range is 30 minutes to 7 days ([docs](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider)). Console steps below. |
| VB-044 AI Logic per-user rate limit | Not read, not changed (needs Console) | Default is 100 requests per minute per user ([docs](https://firebase.google.com/docs/ai-logic/quotas)). Console steps below. |
| VB-060 App Check enforcement | Partly verified | Firestore without sign-in returns `403 PERMISSION_DENIED` for a document read and for a collection list. This proves the security rules deny it; it does not show whether App Check enforcement is also on. Remote Config answers a fetch that carries no App Check token (`200`, template version 8); Remote Config is not in the list of products App Check can enforce, and its values are not secret. Authentication was not probed, because the only probe creates a user. |
| VB-088 Billing | Not verified (needs Console) | Billing state cannot be read without `gcloud`. Console step below. |
| VB-085 Model redirect on 2026-12-01 | Verified, no action needed | Live Remote Config (version 8, last changed 2026-11-25 UTC): `cloud_model_name = gemini-3.5-flash-lite`, `cloud_fallback_model_name = gemini-3.6-flash`, `cloud_model_fallbacks = ["gemini-3.6-flash"]`. No condition overrides. No `gemini-2.5` (or older) model name anywhere in the repository. The emergency switch is in [`docs/RUNBOOK.md`](../RUNBOOK.md). |
| VB-086 Hosting rollback | Documented | See [`docs/RUNBOOK.md`](../RUNBOOK.md). Live channel last released 2026-11-28 21:54 (Asia/Taipei). |
| VB-111 TTL for `relays` | Blocked by the free plan | Firestore TTL deletes need billing to be enabled ([docs](https://firebase.google.com/docs/firestore/ttl)); this project must stay on the free plan. Live database has no TTL policy (`fieldOverrides` is empty). Expired relays cannot be read: the rule requires `request.time < expiresAt`, and a relay lives at most 15 minutes. They do stay in storage. `sanitized_sessions.updatedAt` is a string, so it could not carry a TTL policy in any case. |
| VB-115 Web API key restrictions | Partly verified | The key from the public bundle is refused by the Gemini API directly (`403`, service not permitted for this key). A Remote Config fetch with a foreign `Referer` is refused (`400 API key not valid`), with the live site's `Referer` it is accepted, and with **no** `Referer` it is also accepted. So some referrer rule is in force, but a script that sends no `Referer` still gets through. The exact restriction list was not read (needs Console). |
| VB-156 Anonymous sign-in abuse | Not verified (needs Console) | Authentication settings cannot be read with the Firebase CLI. App Check for Authentication is a preview feature. Every Firestore write needs a signed-in user, so sign-up is the gate that matters. Console steps below. |
| VB-203 Firestore free quota | Reviewed | See "Firestore write amplification" below. |
| VB-166 AI monitoring | Not changed (needs Console) | No CLI command. Console steps below. |

### Firestore write amplification (VB-203)

Free quota per day: 50,000 reads, 20,000 writes, 20,000 deletes, 1 GiB stored
([docs](https://firebase.google.com/docs/firestore/quotas)). It resets around midnight Pacific time.

What the rules already limit ([`firestore.rules`](../../firestore.rules)):

- Every write needs a signed-in (anonymous) user. Everything outside two collections is denied.
- `sanitized_sessions`: fixed field list, owner only, at most 12 excerpts, short strings.
- `relays`: fixed field list, 32-hex id, at most 5 flags, email at most 5,000 characters, expiry at most
  15 minutes ahead. One exact document can be read; queries are not allowed.

What they do not limit: the number of documents one signed-in user may create, and the size of the
`triage` and `deepAudit` maps (tracked as VB-110). A script that signs in anonymously can therefore spend
the daily write quota. Nothing private is exposed by that, and the audit itself keeps working, because
session saving is separate from the AI calls and falls back to the local cache. The free plan has no
alerts; the daily check is in the runbook.

### Console steps for the open items

Each list is five steps or fewer. Record the old and new value in this file afterwards.

**App Check token TTL (VB-024).** Fewer token refreshes means fewer reCAPTCHA assessments (free quota:
10,000 per month).
1. Firebase Console → Security → App Check → Apps.
2. Open **VeilBench Web** → reCAPTCHA Enterprise.
3. Note the current **Token time to live**, then set it to 4 hours and save.
4. Open the live site in a normal Chrome window, run the demo, and check the bottom bar says **App Check: Verified**.
5. To undo: set the value back to the one noted in step 3.

**AI Logic per-user rate limit (VB-044).**
1. Google Cloud Console → APIs & Services → **Firebase AI Logic API** → Manage → **Quotas & System Limits**.
2. Filter for **Generate content requests** (per user, per minute).
3. Select the row → **Edit quota** → note the current value (default 100) → enter `10` → Submit.
4. Run the live demo once; it makes two parallel Stage 4 calls plus the first verdict, well under 10 per minute.
5. To undo: edit the quota back to the noted value.

**Billing (VB-088).**
1. Firebase Console → gear icon → **Usage and billing** → Details & settings.
2. The plan must read **Spark**. If it reads Blaze, stop and do not change anything else until this is resolved.

**App Check enforcement and sign-in (VB-060, VB-156).**
1. Firebase Console → Security → App Check → **APIs**.
2. Note the state (Enforced / Unenforced) of Cloud Firestore, Authentication and Firebase AI Logic.
3. Do not turn enforcement on for Firestore or Authentication during judging: if App Check has a bad
   hour, saving and sign-in would fail too. Record the state only.
4. Authentication → Sign-in method: only **Anonymous** should be enabled.
5. Authentication → Settings → note the sign-up quota shown there.

**Web API key (VB-115).**
1. Google Cloud Console → APIs & Services → **Credentials** → the Browser key.
2. Note **Application restrictions** (expected: Websites, with the `veilbench-hybrid-ai.web.app` and
   `firebaseapp.com` hosts and `localhost`) and **API restrictions**.
3. Change nothing unless the key is fully unrestricted; a wrong restriction takes the live site down.

**AI monitoring (VB-166).**
1. Firebase Console → AI Services → **AI Logic** → Settings.
2. Turn on **AI monitoring**. It is free on the Spark plan with the Gemini Developer API.
3. Run the demo a few times and open the monitoring tab to confirm requests appear.
