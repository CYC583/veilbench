# Gemini Nano Chrome Checklist & Pre-Recording Verification (VB-013, VB-090)

> Manual checklist for YC on a desktop Chrome machine with Gemini Nano enabled.

## 1. Storage & Model Readiness Check (VB-090)
Chrome automatically evicts the downloaded Gemini Nano model if free disk space drops below **10 GB** (initial download requires **≥ 22 GB** free disk space and > 4 GB VRAM or 16 GB RAM).

- [ ] Verify free disk space on recording machine is **≥ 22 GB** (`df -h /`).
- [ ] Open `chrome://flags` and confirm all 3 flags are **Enabled**:
  1. `chrome://flags/#gemma4-for-built-in-ai`
  2. `chrome://flags/#prompt-api-for-gemini-nano`
  3. `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`
- [ ] Open `chrome://on-device-internals` → confirm model status is **Ready** (take a screenshot for your records).

## 2. Three Clean-Profile Regression Runs on Submission Day (VB-013)
Open `https://veilbench-hybrid-ai.web.app/` in a clean Chrome profile (100% zoom) and run **3 complete demos**:

| Run | Profile / Mode | Expected Result | Measured Time | Pass? |
| :--- | :--- | :--- | :--- | :---: |
| Run 1 | Desktop Chrome **with Nano** (Online) | Header shows **Gemini Nano Ready**; Stage 2 = `ON_DEVICE`; Decision Card shows `$6,000 (12.5%)` | [[YC-FILL]] | [ ] |
| Run 2 | Desktop Chrome **with Nano** (DevTools **Offline**) | Stage 2 finishes `ON_DEVICE` offline without error card | [[YC-FILL]] | [ ] |
| Run 3 | Desktop Chrome **without Nano** (Incognito) | Cloud-safe mode note appears; Decision Card shows `$6,000 (12.5%)`; `shasum -a 256` matches | [[YC-FILL]] | [ ] |
