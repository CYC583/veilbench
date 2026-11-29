import type { Msg, MsgFn } from './types';

/** Local Contract v1 vs v2 Redline Diff strings. */
export const versionDiff = {
  title: {
    en: 'On-Device Version & Clause Diff',
    zh: '本機條款差異與版本抓鬼（v1 vs v2）',
  },
  badgeLocal: {
    en: '100% ON-DEVICE DIFF · 0 BYTES SENT',
    zh: '100% 本機比對 · 送出 0 BYTES',
  },
  summary: (high: number, total: number, baseTitle: string, revisedTitle: string) => ({
    en: `${high} high-risk change${high === 1 ? '' : 's'} (${total} total) caught locally between "${baseTitle}" and "${revisedTitle}"`,
    zh: `已在本機抓出 ${high} 項高風險變動（共 ${total} 處差異）：「${baseTitle}」對照「${revisedTitle}」`,
  }),
  toggleShow: { en: 'Inspect local diff', zh: '展開條款差異' },
  toggleHide: { en: 'Hide local diff', zh: '收合條款差異' },
  beforeLabel: { en: 'Before (Doc 1)', zh: '修改前（文件 1）' },
  afterLabel: { en: 'After (Doc 2)', zh: '修改後（文件 2）' },
  catPayment: { en: 'Payment Terms', zh: '付款條件' },
  catIp: { en: 'IP Ownership', zh: '智財歸屬' },
  catLiability: { en: 'Liability / Non-Compete', zh: '責任／競業' },
  catFeeDate: { en: 'Fee / Date', zh: '金額／日期' },
  catGeneral: { en: 'Clause Edit', zh: '條款修訂' },
  sevHigh: { en: 'HIGH RISK', zh: '高風險' },
  sevMedium: { en: 'MEDIUM', zh: '中風險' },
  sevLow: { en: 'INFO', zh: '一般變更' },
} satisfies Record<string, Msg | MsgFn<never[]>>;
