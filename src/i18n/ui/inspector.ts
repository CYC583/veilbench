import type { Msg, MsgFn } from './types';

/** PayloadInspectorModal strings. */
export const inspector = {
  dialogAria: { en: 'Live Outbound Payload Inspector', zh: '即時送出封包檢視器' },
  title: {
    en: 'Live Outbound Payload Inspector & SHA-256 Zero-Leak Proof',
    zh: '送雲端前封包透視與 SHA-256 零外洩憑證',
  },
  subtitle: {
    en: 'Exact sanitized payload cleared for Cloud Gemini escalation. Raw Local Vault never leaves your browser.',
    zh: '以下為即將發送給 Cloud Gemini 的完整位元組內容（零原始個資）。',
  },
  closeAria: { en: 'Close Inspector', zh: '關閉檢視器' },
  circuitPassed: {
    en: 'LAYER 3 PRE-FLIGHT CIRCUIT BREAKER: PASSED (0 LEAKS)',
    zh: 'LAYER 3 預檢斷路器：通過（0 項外洩）',
  },
  circuitBlocked: (n: number) => ({
    en: `LAYER 3 CIRCUIT BREAKER BLOCKED (${n} LEAKS FOUND)`,
    zh: `LAYER 3 斷路器已阻擋（發現 ${n} 項外洩）`,
  }),
  inspectedChars: (chars: string | number) => ({
    en: `Inspected ${chars} chars`,
    zh: `已檢查 ${chars} 字元`,
  }),
  proofTitle: { en: 'Web Crypto SHA-256 Boundary Proof', zh: 'Web Crypto SHA-256 邊界憑證' },
  vaultEntries: { en: 'Vault Entries', zh: '金庫項目' },
  rawHashLabel: { en: 'Raw Local Hash (Kept Local)', zh: '原始內容雜湊（僅留本機）' },
  rawHashReveal: { en: 'Reveal local hash', zh: '顯示本機雜湊' },
  rawHashHide: { en: 'Hide local hash', zh: '隱藏本機雜湊' },
  rawHashWarning: {
    en: 'Hidden by default: short documents can be guessed from an unsalted SHA-256. Never share screenshots of this hash; downloaded receipts omit it.',
    zh: '預設隱藏：簡短文件可能被字典反推未加鹽的 SHA-256。請勿分享此雜湊截圖；下載的收據不包含此值。',
  },
  sanitizedHashLabel: { en: 'Sanitized Outbound Hash (Cloud)', zh: '脫敏送出雜湊（雲端）' },
  imageAttachments: { en: 'Outbound Pixel-Burned Image Attachments', zh: '送出的像素塗黑影像附件' },
  imageAlt: (title: string) => ({
    en: `Outbound redacted ${title}`,
    zh: `送出的塗黑版 ${title}`,
  }),
  payloadTitle: { en: 'Exact Outbound Text Payload', zh: '實際送出的文字封包' },
  charsCount: (chars: string | number) => ({
    en: `${chars} chars`,
    zh: `${chars} 字元`,
  }),
  legendAria: { en: 'How to read this payload', zh: '如何閱讀這份送出內容' },
  legendProtectedLabel: { en: 'Protected · replaced with tokens', zh: '受保護 · 已換成代號' },
  legendProtectedBody: {
    en: 'People, organizations, addresses, IDs, money amounts, dates and account numbers are replaced on this device with tokens such as',
    zh: '人名、組織、地址、證號、金額、日期與帳號會在這台裝置上換成代號，例如',
  },
  legendStructuralLabel: { en: 'Structural terms · kept readable on purpose', zh: '條款結構 · 刻意保留原文' },
  legendStructuralBody: {
    en: 'Percentages, payment terms and durations describe the deal, not a person. The cloud needs them to reason about the contract, for example',
    zh: '比例、付款條件與期限描述的是交易條件，不是個人。雲端需要它們才能推理合約，例如',
  },
  verifyTitle: { en: 'Verify yourself', zh: '自行驗證' },
  verifyBody: {
    en: 'Copy the payload above, then run this in a terminal — the digest must equal the outbound hash.',
    zh: '複製上方內容後，在終端機執行下列指令，結果應與「送出雜湊」完全相同。',
  },
  payloadCopied: { en: 'Payload copied', zh: '已複製送出內容' },
  copyPayload: { en: 'Copy exact payload', zh: '複製送出內容' },
  downloadPayload: { en: 'Download payload', zh: '下載送出內容' },
  tryLeak: { en: 'Try to leak: un-redact one token', zh: '試著外洩：關掉一個代號' },
  stage4Summary: {
    en: 'Stage 4 runs as 2 parallel calls, each appending one fixed task instruction (no document data)',
    zh: 'Stage 4 分成兩個平行呼叫：各自在上方內容後附加一段固定任務指示（不含任何文件資料）',
  },
  footerPassed: {
    en: 'Verified zero-leak. Safe to escalate via Firebase AI Logic + App Check.',
    zh: '已通過所有零外洩斷路器驗證，可安全送出。',
  },
  footerBlocked: {
    en: 'Re-enable redaction toggles in the Privacy Airlock to clear the circuit breaker.',
    zh: '請返回氣閘重新啟用被關閉的敏感詞脫敏。',
  },
  close: { en: 'Close', zh: '關閉' },
  approve: { en: 'Approve & Escalate to Cloud Gemini', zh: '核准並送雲端深度稽核' },
  ledgerTitle: { en: 'Network egress ledger (this session)', zh: '網路出口帳本（本次工作階段）' },
  ledgerDesc: (calls: number, bytes: string | number, unmatched: number) => ({
    en: `Every request that left this page: destination, bytes, SHA-256. AI Logic: ${calls} calls, ${bytes} bytes${unmatched ? `; ${unmatched} did not match this page's Layer 3 text (e.g. a separately sanitized follow-up)` : ''}. Bodies are never stored.`,
    zh: `每一個離開這個頁面的請求：目的地、位元組數、SHA-256。AI Logic：${calls} 次、${bytes} bytes${unmatched ? `，其中 ${unmatched} 次未對到本頁的 Layer 3 內容（例如另行脫敏的追問）` : ''}。不記錄內容。`,
  }),
  downloadJson: { en: 'Download outbound.json', zh: '下載 outbound.json' },
  ledgerEmpty: { en: 'Nothing has left this page yet.', zh: '還沒有任何請求離開這個頁面。' },
  colTime: { en: 'Time', zh: '時間' },
  colService: { en: 'Service', zh: '服務' },
  colHost: { en: 'Host', zh: '主機' },
  colLayer3: { en: 'Layer 3 text', zh: '已過 Layer 3' },
  yes: { en: 'yes', zh: '是' },
  noMatch: { en: 'no match', zh: '未對到' },
  residualTitle: (n: number) => ({
    en: `Residual risk review (${n} item${n === 1 ? '' : 's'} still visible)`,
    zh: `殘餘風險檢視（仍有 ${n} 項可見字詞）`,
  }),
  residualHint: {
    en: 'Layer 3 verifies your active masks, while this heuristic scan highlights remaining numbers or capitalized phrases you may want to mask.',
    zh: 'Layer 3 會驗證已啟用的遮蔽；此啟發式掃描會標出仍可見的數字或疑似名稱，方便您補遮。',
  },
  residualMaskBtn: { en: 'Mask', zh: '遮蔽' },
  residualMaskAll: (n: number) => ({
    en: `Mask all ${n} items`,
    zh: `一鍵全部遮蔽（${n} 項）`,
  }),
  downloadAuditBundle: {
    en: 'Download Verifiable Audit Bundle',
    zh: '一鍵匯出可驗證稽核包',
  },
  sandboxTitle: {
    en: 'Live Red-Team Leak Sandbox (Layer 3)',
    zh: '即時紅隊外洩攻防沙盒（Layer 3 斷路器）',
  },
  sandboxHint: {
    en: 'Test how Layer 3 blocks leaks before a single byte leaves your browser:',
    zh: '任選一種外洩攻擊，當場驗證 Layer 3 如何在任何位元組離開瀏覽器前瞬間攔截：',
  },
  sandboxPresetApiKey: {
    en: 'Inject raw API key',
    zh: '模擬偷塞 API Key',
  },
  sandboxPresetEmailMoney: {
    en: 'Inject raw email + $48,000',
    zh: '模擬夾帶 Email + 金額',
  },
  sandboxReset: {
    en: 'Reset sandbox & re-enable masks',
    zh: '重設沙盒並恢復全部遮蔽',
  },
  sandboxSimulatedBadge: {
    en: 'SIMULATED ATTACK BLOCKED · 0 BYTES SENT',
    zh: '模擬攻擊已攔截 · 送出 0 BYTES',
  },
} satisfies Record<string, Msg | MsgFn<never[]>>;
