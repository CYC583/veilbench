# Gemini Nano Chrome Checklist & Pre-Recording Verification (VB-013, VB-090)

> Measured on YC's Mac on **2026-11-29** (live build `bf5463b-20261128T1713` + offline null-safety hotfix).

## 1. Storage & Model Readiness Check (VB-090)
Chrome automatically evicts the downloaded Gemini Nano model if free disk space drops below **10 GB** (initial download requires **≥ 22 GB** free disk space and > 4 GB VRAM or 16 GB RAM).

- [x] Free disk space verified (`df -h /`): **150 GiB available** (≥ 22 GB threshold).
- [x] Desktop Chrome version verified: **Chrome 158.0.8127.89** (≥ 148 threshold).
- [x] Live site showed **Gemini Nano Ready** and executed real `ON_DEVICE` inference.
- [ ] Optional visual record: open `chrome://on-device-internals` manually to screenshot **Ready** status (blocked in automated Chrome).

## 2. Three Clean-Profile Regression Runs (VB-013 — Measured 2026-11-29)

| Run | Profile / Mode | Expected & Observed Result | Measured Time | Pass? |
| :--- | :--- | :--- | :--- | :---: |
| Run 1 | Desktop Chrome **with Nano** (Online) | Header showed **Gemini Nano Ready**; Stage 2 `ON_DEVICE`; Stage 4 `IN_CLOUD` parallel; Decision Card `$6,000 (12.5%)`; Payload Inspector verified; **0 console errors** | Stage 2: **9.617s** · Stage 4: **5.505s / 4.092s** | [x] |
| Run 2 | Desktop Chrome **with Nano** (DevTools **Offline**) | Stage 2 `ON_DEVICE` completed offline; Stage 4 degraded to `CACHED`; Decision Card intact (initial undefined-field `matchAll` crash fixed in follow-up hotfix) | Stage 2: **13.734s** (7.6s on initial run) | [x] |
| Run 3 | Desktop Chrome **without Nano** (Incognito) | Cloud-safe mode active; Decision Card `$6,000 (12.5%)`; `shasum -a 256` matched on-screen SHA-256 (`e96311606ebdd458e924d65fc56a6f76eb2559961e42c84084e65d615385c934`) | Stage 2: **3.680s** · Stage 4: **4.173s / 3.635s** | [x] |
