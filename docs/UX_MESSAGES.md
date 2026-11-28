# User-Facing Error & Status Message Guidelines (VB-145)

Every user-facing warning or error in VeilBench follows a 3-part structure:
1. **What happened** (plain English / 繁體中文 — avoid raw internal codes like `attestation` or `PERMISSION_DENIED`).
2. **Is your data safe?** (explicit confirmation when nothing left the device).
3. **What you can do next** (one concrete action: retry, stay on-device, or re-enable a mask).

## Reference Message Table

| Scenario | Recommended Copy (EN) | Recommended Copy (繁體中文) |
| :--- | :--- | :--- |
| Cloud stage failed / quota 429 | Cloud step did not finish. Your raw documents never left this device. Retry now or keep the on-device result. | 雲端步驟未完成。您的原始文件未曾離開本機，可重試或先保留本機結果。 |
| Layer 3 circuit breaker blocked | Blocked before sending: sensitive text is still visible. Re-enable the highlighted mask to continue. | 送出前已攔截：仍有敏感內容可見。請重新啟用標記的遮蔽項目。 |
| Unresolved token in draft (VB-037) | This draft contains an unresolved token (e.g. `[MONEY_AMOUNT_9]`). Review before copying or sending. | 此草稿含有未還原代號（如 `[MONEY_AMOUNT_9]`），請於複製或寄出前確認。 |
| Offline mode | You are offline. Local masking and on-device triage still work; cloud deep audit will be ready when you reconnect. | 目前為離線狀態。本機遮蔽與快速判斷仍可使用，連線後可執行雲端深度稽核。 |
