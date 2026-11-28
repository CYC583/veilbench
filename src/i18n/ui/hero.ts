import type { Msg } from './types';

/** HeroIntro: the first screen when no documents are loaded. */
export const hero = {
  eyebrow: { en: 'For freelancers and small studios, before you sign a client contract', zh: '給接案者與小型工作室：簽客戶合約之前' },
  title: { en: 'Catch the $6,000 before you sign.', zh: '簽約前，抓出那 $6,000。' },
  lede: {
    en: "VeilBench cross-checks your client's contract and quote. Names, amounts and dates stay on this device, the cloud reasons on relationships only, and you can verify every byte that left.",
    zh: 'VeilBench 交叉比對客戶的合約與報價。姓名、金額和日期留在這台裝置上，雲端只推理關係；離開裝置的每一個位元組，你都能自己驗證。',
  },
  runDemo: { en: 'Run the 30-second demo', zh: '執行 30 秒示範' },
  tryOwn: { en: 'Try your own documents', zh: '用自己的文件試試' },
  routeTokenize: {
    en: 'Names, amounts, dates and IDs become tokens, in text and image pixels.',
    zh: '姓名、金額、日期、證號在文字與圖片像素中都換成代號。',
  },
  routeCloud: {
    en: 'Gemini reasons on tokens and relations only: [MONEY_AMOUNT_1] > [MONEY_AMOUNT_3], 5–15%.',
    zh: 'Gemini 只看代號與關係：[MONEY_AMOUNT_1] > [MONEY_AMOUNT_3]，差 5–15%。',
  },
  routeDecide: {
    en: 'Your device computes the exact gap and writes the sign-or-fix decision.',
    zh: '你的裝置算出確切差額，並給出「簽或先改」的決定。',
  },
  disclaimer: { en: 'Not legal advice. Sample documents are fictional.', zh: '不構成法律建議。範例文件皆為虛構。' },
  evidenceZeroSub: {
    en: 'Tokenized on-device & SHA-256 verifiable',
    zh: '送雲端前於本機換成代號並以 SHA-256 驗證',
  },
  evidenceBenchSub: {
    en: 'Public 20-doc leak benchmark (0 cloud calls)',
    zh: '公開 20 份文件基準實測（0 次雲端呼叫）',
  },
  evidenceMathSub: {
    en: 'Cloud sees coarse ratio; device computes exact gap',
    zh: '雲端只看比例區間，本機精算差額',
  },
  limitsSummary: {
    en: 'Known limits & honesty (why we say leak-checked, not 100% zero-leak)',
    zh: '已知限制與誠實聲明（為何不宣稱 100% 零外洩）',
  },
  limitsBody: {
    en: 'Detection is defense-in-depth, not perfection: on our 50-entity benchmark, on-device Nano + rules caught 44/50 (35/50 rules-only). That is why Layer 3 verifies active masks, the Residual Risk panel flags remaining items, and outbound.json lets you verify every byte with SHA-256.',
    zh: '偵測採多層防禦而非完美無缺：公開 50 項基準中，本機 Nano + 規則攔截 44/50（純規則 35/50）。因此我們提供 Layer 3 預檢、殘餘風險面板、一鍵補遮與可自行雜湊驗證的 outbound.json。',
  },
  walkthroughSummary: {
    en: 'Interactive walkthrough: see what your device holds vs what the cloud sees',
    zh: '互動圖解：30 秒看懂 Split-Knowledge（裝置 vs 雲端各看到什麼）',
  },
  walkthroughDeviceLabel: { en: 'Your Device (Local)', zh: '你的裝置（本機）' },
  walkthroughCloudLabel: { en: 'What Cloud Gemini Sees', zh: 'Cloud Gemini 看到的內容' },
  step1Label: { en: '1. Raw Docs', zh: '1. 原始文件' },
  step1Local: {
    en: 'Contract: $48,000 (Elena Rostova) · Quote: $42,000 (Northstar Ventures LLC)',
    zh: '合約：$48,000（Elena Rostova）· 報價單：$42,000（Northstar Ventures LLC）',
  },
  step1Cloud: {
    en: '0 bytes sent — everything stays in browser memory.',
    zh: '0 位元組送出 — 全部留在瀏覽器記憶體中。',
  },
  step2Label: { en: '2. Local Tokens', zh: '2. 本機代號化' },
  step2Local: {
    en: 'Local Vault holds mapping: [MONEY_AMOUNT_1] ↔ $48,000 · [MONEY_AMOUNT_3] ↔ $42,000',
    zh: '本機金庫保存對應：[MONEY_AMOUNT_1] ↔ $48,000 · [MONEY_AMOUNT_3] ↔ $42,000',
  },
  step2Cloud: {
    en: '0 bytes sent yet — Layer 3 circuit breaker verifies 0 raw vault values remain.',
    zh: '尚未送出 — Layer 3 斷路器驗證無任何已啟用原始敏感值殘留。',
  },
  step3Label: { en: '3. Cloud Relations', zh: '3. 雲端關係推理' },
  step3Local: {
    en: 'Browser sends tokens + coarse band only (SHA-256 hashed).',
    zh: '瀏覽器僅送出代號與粗略區間（附 SHA-256 雜湊）。',
  },
  step3Cloud: {
    en: '[MONEY_AMOUNT_1] > [MONEY_AMOUNT_3] (diff 5–15%) · returns {{DIFF:[MONEY_AMOUNT_1]-[MONEY_AMOUNT_3]}}',
    zh: '[MONEY_AMOUNT_1] > [MONEY_AMOUNT_3]（差距 5–15%）· 回傳 {{DIFF:[MONEY_AMOUNT_1]-[MONEY_AMOUNT_3]}}',
  },
  step4Label: { en: '4. Local Math', zh: '4. 本機精算決策' },
  step4Local: {
    en: "Don't sign yet — fix first · Exact gap: $6,000 (12.5%) · Ready-to-send email restored locally.",
    zh: '先別簽 — 請先修正 · 精確差額：$6,000 (12.5%) · 本機還原可寄出回信。',
  },
  step4Cloud: {
    en: 'Never saw $48,000, $42,000, or $6,000.',
    zh: '從未看過 $48,000、$42,000 或 $6,000。',
  },
} satisfies Record<string, Msg>;
