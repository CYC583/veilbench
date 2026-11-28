# Firebase & GitHub Account Security Checklist (VB-158)

> Protects the live production project (`petmemo-b0379`) and public GitHub repository (`CYC583/veilbench`) during the Dec 10–16 judging window.

## Human Checklist (YC — K9)
- [ ] **Google Account (Firebase owner `ychen9086@gmail.com`):** Confirm 2-Step Verification (2FA) is enabled and backup recovery codes / recovery email are saved offline.
- [ ] **GitHub Account (`CYC583`):** Confirm 2FA is enabled and recovery codes are stored safely.
- [ ] **IAM & Billing Freeze (Dec 10–16):**
  - Do **not** attach a billing account or upgrade `petmemo-b0379` from Spark to Blaze.
  - Do **not** change Firebase IAM roles or rotate the public Web API key during judging.
- [ ] **IAM Review Note:** `gcloud` CLI is not installed on the local operator machine, so IAM member listing (`gcloud projects get-iam-policy petmemo-b0379`) should be spot-checked once in Google Cloud Console → IAM & Admin to verify only intended owner accounts have access.
