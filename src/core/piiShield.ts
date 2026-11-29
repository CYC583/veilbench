import type {
  AirlockResult, BoundingBoxNormalized, DetectionLayer, PiiEntity, RawNanoEntityCandidate,
  SemanticRole, VaultEntry, VaultMap,
} from '../types/privacy';

const roles: readonly SemanticRole[] = [
  'PARTY_CLIENT', 'PARTY_CONTRACTOR', 'PERSON_NAME', 'ORGANIZATION', 'EMAIL', 'PHONE', 'ADDRESS',
  'ID_NUMBER', 'BANK_ACCOUNT', 'MONEY_AMOUNT', 'MEDICAL_ID', 'SENSITIVE_DATE', 'SECRET_KEY', 'OTHER_PII',
];

const aliasPattern = new RegExp(`\\[(?:${roles.join('|')})_[1-9]\\d*\\]`, 'g');
const escapedLiteralPattern = new RegExp(`\\[\\[LITERAL:((?:${roles.join('|')})_[1-9]\\d*)\\]\\]`, 'g');
const zeroWidthChar = /[\u200b\u200c\u200d\u2060\ufeff]/;

export interface NormalizedTextMap {
  normalized: string;
  /** For each UTF-16 code unit in `normalized`, its start index in the original string. */
  origStart: number[];
  /** For each UTF-16 code unit in `normalized`, its exclusive end index in the original string. */
  origEnd: number[];
}

/**
 * Normalizes text with NFKC and strips zero-width characters (\u200b, \u200c, \u200d, \u2060, \ufeff)
 * while preserving exact UTF-16 offset mappings back to the original string (VB-053).
 */
export function normalizeForDetection(text: string): NormalizedTextMap {
  let normalized = '';
  const origStart: number[] = [];
  const origEnd: number[] = [];
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i)!;
    const step = cp > 0xffff ? 2 : 1;
    const ch = text.slice(i, i + step);
    if (!zeroWidthChar.test(ch)) {
      const nfkc = ch.normalize('NFKC');
      normalized += nfkc;
      for (let k = 0; k < nfkc.length; k++) {
        origStart.push(i);
        origEnd.push(i + step);
      }
    }
    i += step;
  }
  return { normalized, origStart, origEnd };
}

/** Strips combining diacritical marks and lowercases for accent-insensitive name matching (VB-051). */
function foldAccentsAndCase(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function findAliases(text: string) {
  if (typeof text !== 'string' || !text) return ''.matchAll(aliasPattern);
  return text.matchAll(aliasPattern);
}

export function createEmptyVault(): VaultMap {
  return { byOriginal: Object.create(null), byToken: Object.create(null), roleCounters: {} };
}

function readBox(value: unknown): BoundingBoxNormalized | undefined {
  if (!value || typeof value !== 'object') return;
  const { x, y, width, height } = value as BoundingBoxNormalized;
  if ([x, y, width, height].every(Number.isFinite) && width > 0 && height > 0) {
    return { x, y, width, height };
  }
}

export function parseNanoEntitiesDefensive(rawOutput: string): RawNanoEntityCandidate[] {
  if (typeof rawOutput !== 'string') return [];
  let start = 0;
  let depth = 0;
  let quoted = false;
  for (let i = 0; i < rawOutput.length; i++) {
    const char = rawOutput[i];
    if (depth === 0) {
      if (char !== '[' && char !== '{') continue;
      start = i;
      depth = 1;
    } else if (quoted && char === '\\') {
      i++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (!quoted) {
      if (char === '[' || char === '{') depth++;
      if (char === ']' || char === '}') depth--;
      if (depth === 0) {
        const candidates = parseCandidateList(rawOutput.slice(start, i + 1));
        if (candidates.length) return candidates;
      }
    }
  }
  return [];
}

function parseCandidateList(fragment: string): RawNanoEntityCandidate[] {
  try {
    // Consume whole JSON strings so comma repair never changes a quoted original value.
    const json = fragment.replace(/"(?:\\.|[^"\\])*"|,(?=\s*[}\]])/g,
      match => match === ',' ? '' : match);
    const parsed = JSON.parse(json);
    const items = Array.isArray(parsed) ? parsed : parsed?.entities ?? [parsed];
    if (!Array.isArray(items)) return [];
    return items.flatMap(item => {
      const value = typeof item?.value === 'string' ? item.value.trim() : '';
      if (value.length < 2) return [];
      const role = typeof item.role === 'string' ? item.role.trim().toUpperCase().replace(/[-\s]+/g, '_') : '';
      const bbox = readBox(item.bbox);
      return [{ value, role: roles.includes(role) ? role : 'OTHER_PII', ...(bbox && { bbox }) }];
    });
  } catch {
    return [];
  }
}

const currencyCode = String.raw`(?:USD|TWD|NTD|EUR|GBP|JPY|CNY|RMB)`;
// 48,000 / 48.000,00 / 1.5 — thousands groups in either style, then at most two decimals.
const moneyNumber = String.raw`\d+(?:[.,]\d{3})*(?:[.,]\d{1,2})?(?!\d)`;
const moneyScale = String.raw`(?:[kmb]\b|[ \t]+(?:thousand|million|billion)\b)`;
const standaloneNumber = String.raw`(?<![\w.,$€£¥])(?:\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)`;
const currencyWord = String.raw`(?:US[ \t]+)?(?:dollars?|euros?|pounds?(?![ \t]+(?:of|per|weight)\b))`;
const numberWord = String.raw`(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion)`;
const monthName = String.raw`(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)`;
const dayOfMonth = String.raw`(?:0?[1-9]|[12]\d|3[01])`;
const prefixedMoney = String.raw`(?:NT\$|US\$|[$€£¥]|\b${currencyCode})[ \t]*${moneyNumber}${moneyScale}?`;

// Capture group 1, when present, isolates the sensitive value from its context label.
const patterns: ReadonlyArray<[SemanticRole, RegExp]> = [
  ['EMAIL', /[A-Z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,63}\b/gi],
  ['SECRET_KEY', /\b(?:sk-[\w-]{8,}|AIza[\w-]{12,}|ghp_[A-Za-z0-9]{8,})/g],
  ['MEDICAL_ID', /\bMRN-\d{4,}\b/gi],
  ['ID_NUMBER', /\b(?:\d{3}-\d{2}-\d{4}|[A-Z][12]\d{8}|[A-Z]{1,2}\d{7,8}|INV-\d{4}-\d{3,})\b/g],
  ['BANK_ACCOUNT', /\b[A-Z]{2}\d{2}(?:[A-Z0-9]{11,30}|(?:[ -][A-Z0-9]{4}){2,7}(?:[ -][A-Z0-9]{1,4})?)\b/g],
  ['BANK_ACCOUNT', /\b(?:acct|account|routing)(?:\s+(?:number|no\.?))?[ \t]*[:#]?[ \t]*(\d(?:[ -]?\d){7,17})\b/gi],
  ['BANK_ACCOUNT', /(?<!\d)\b\d{4}(?:[ -]?\d{4}){3}\b(?!\d)/g],
  // Horizontal whitespace only: a trailing "USD" must never swallow the next line's list number.
  ['MONEY_AMOUNT', new RegExp(prefixedMoney, 'gi')],
  ['OTHER_PII', /(?<![\w.])(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}(?!\w|\.\d)/g],
  ['SENSITIVE_DATE', /\b(?:DOB|(?:date of )?birth(?:\s*date)?)\s*[:=]?\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})\b/gi],
  // Calendar dates are HIPAA Safe Harbor identifiers; T-6 relational hints keep their ordering for the cloud.
  ['SENSITIVE_DATE', /\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?[ \t]+\d{1,2},[ \t]*\d{4}\b/g],
  ['SENSITIVE_DATE', /\b(?:19|20)\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])\b/g],
  ['ADDRESS', /\b\d{1,6}[ \t]+(?:[A-Z][a-z]+[ \t]+){1,4}(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Lane|Ln|Dr|Drive|Way|Ct|Court)\.?(?:,[ \t]*(?:Apt|Suite|Ste|Unit)\.?[ \t]*\w+)?(?:,[ \t]*[A-Z][a-zA-Z .]+)?(?:,[ \t]*[A-Z]{2}[ \t]+\d{5}(?:-\d{4})?)?/g],
  ['ID_NUMBER', /\b(?:Q|PO|SOW)-\d{4}-\d{2,}\b/g],
  ['PHONE', /(?<![\w+])(?:\+\d{1,3}[ .-]?(?:\(\d{1,4}\)|\d{1,4})(?:[ .-]?\d){5,10}|(?:\(\d{3}\)[ .-]?|\d{3}[ .-])\d{3}[ .-]\d{4}|(?:\(0[2-8]\) ?|0[2-8]-)\d{3,4}-\d{4}|09\d{2}[- ]?\d{3}[- ]?\d{3})\b/g],
  // Traditional / Simplified Chinese documents (no \b: word boundaries do not apply to CJK).
  ['MONEY_AMOUNT', /(?:新[臺台]幣|台幣|人民幣|美金)[ \t]*\d[\d,]*(?:\.\d+)?(?:[ \t]*萬)?(?:[ \t]*元)?|(?<![\d,.])\d[\d,]*(?:\.\d+)?[ \t]*萬?元/g],
  ['SENSITIVE_DATE', /(?:民國[ \t]*)?\d{2,4}[ \t]*年[ \t]*\d{1,2}[ \t]*月[ \t]*\d{1,2}[ \t]*日/g],
  ['ID_NUMBER', /(?:統一編號|統編)[ \t]*[:：]?[ \t]*(\d{8})(?!\d)/g],
  // New formats are appended, never inserted: earlier patterns keep their match order and token numbers.
  // Amount in words, with the figure in brackets when present: one value, one token.
  ['MONEY_AMOUNT', new RegExp(String.raw`\b${numberWord}(?:[ \t-]+(?:and[ \t]+)?${numberWord})*[ \t]+${currencyWord}\b(?:[ \t]*\([ \t]*${prefixedMoney}[ \t]*\))?`, 'gi')],
  // Trailing currency: 48,000 USD, 48k USD, 48000 dollars, 2 million euros.
  ['MONEY_AMOUNT', new RegExp(String.raw`${standaloneNumber}(?:[ \t]?[km])?[ \t]?${currencyCode}\b|${standaloneNumber}(?:[ \t]+(?:thousand|million|billion))?[ \t]+${currencyWord}\b`, 'gi')],
  // No currency at all ("the fee is 48k"): only next to a money word, so "4K monitor" and "401k" stay readable.
  // Case matters here: "k"/"K" and a capital "M" only, so "paid 30m ago" (minutes) is left alone.
  ['MONEY_AMOUNT', /\b(?:[Ff]ees?|[Pp]rice|[Bb]udget|[Ss]alary|[Rr]ate|[Cc]osts?|[Tt]otal|[Aa]mount|[Dd]eposit|[Rr]etainer|[Pp]ayment|[Pp]aid|[Pp]ay|[Ww]orth|[Cc]harged?|[Ii]nvoiced?|[Qq]uoted?)\b[^.\n\d]{0,24}?(?<![\w.,$€£¥])(\d{1,3}(?:\.\d{1,2})?[kKM])\b/g],
  ['SENSITIVE_DATE', new RegExp(String.raw`\b${dayOfMonth}(?:st|nd|rd|th)?[ \t]+(?:of[ \t]+)?${monthName}\.?,?[ \t]+\d{4}\b`, 'g')],
  ['SENSITIVE_DATE', new RegExp(String.raw`\b${monthName}\.?[ \t]+${dayOfMonth}(?:st|nd|rd|th)?,?[ \t]+\d{4}\b`, 'g')],
  // Numeric dates: 11/18/2026, 18.11.2026, 18-11-2026, 2026/11/18. The year must be 19xx or 20xx.
  ['SENSITIVE_DATE', new RegExp(String.raw`(?<![\w/.-])(?:${dayOfMonth}/${dayOfMonth}/|${dayOfMonth}\.${dayOfMonth}\.|${dayOfMonth}-${dayOfMonth}-)(?:19|20)\d{2}(?![\w/-]|\.\d)`, 'g')],
  ['SENSITIVE_DATE', new RegExp(String.raw`(?<![\w/.-])(?:19|20)\d{2}/(?:0?[1-9]|1[0-2])/${dayOfMonth}(?![\w/-]|\.\d)`, 'g')],
  // A nine-digit number is an SSN only next to its label; a bare one could be an order number.
  ['ID_NUMBER', /\b(?:SSN|Social Security(?:[ \t]+(?:Number|No\.?|#))?)[ \t]*[:#]?[ \t]*(\d{3}[ -]?\d{2}[ -]?\d{4})\b/gi],
  // Addresses with no street-type word: a unit followed by number and street name, and PO boxes.
  ['ADDRESS', /\b(?:Unit|Apt\.?|Apartment|Suite|Ste\.?|Flat|Room|Rm\.?)[ \t]*#?[ \t]*[A-Za-z0-9-]{1,6},[ \t]*\d{1,6}[ \t]+[A-Z][a-z]+(?:[ \t]+[A-Z][a-z]+){0,3}/g],
  ['ADDRESS', /\b[Pp]\.?[ \t]?[Oo]\.?[ \t]*[Bb]ox[ \t]+\d{1,7}\b/g],
  // VB-052: URLs (preserve domain, mask identifying path) and social @handles.
  ['OTHER_PII', /(?<![\w@])(?:https?:\/\/)?(?:www\.)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|org|net|io|dev|app|co|me|ai|edu|gov|tw|uk|de|fr|jp|ca|au|info|biz)\/([A-Za-z0-9._~:/?#[\]@!$&'()*+,;=%-]*[A-Za-z0-9_~/%=-])/gi],
  ['OTHER_PII', /(?<![\w.+-])(@[A-Za-z0-9_][A-Za-z0-9_.-]{1,30}[A-Za-z0-9_])(?![\w.@])/g],
  // Structured hyphenated reference / itinerary / order IDs (e.g. REF-ITIN-019, CASE-2026-004).
  ['ID_NUMBER', /\b(?:[A-Z]{2,6}-){2}\d{3,8}\b/g],
];

/**
 * Scans URLs and social handles with configurable strategy (VB-052):
 * - 'path_only' (default): keeps the public domain readable and masks the identifying path.
 * - 'full': masks the entire URL including domain.
 */
export function scanUrlPii(text: string, mode: 'path_only' | 'full' = 'path_only'): RawNanoEntityCandidate[] {
  const { normalized } = normalizeForDetection(text);
  const urlRe = /(?<![\w@])((?:https?:\/\/)?(?:www\.)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|org|net|io|dev|app|co|me|ai|edu|gov|tw|uk|de|fr|jp|ca|au|info|biz)\/([A-Za-z0-9._~:/?#[\]@!$&'()*+,;=%-]*[A-Za-z0-9_~/%=-]))/gi;
  const out: RawNanoEntityCandidate[] = [];
  for (const m of normalized.matchAll(urlRe)) {
    out.push({ role: 'OTHER_PII', value: mode === 'full' ? m[1] : m[2] });
  }
  return out;
}

const partAfter = /^[ \t]*(?:deposit|retainer|upfront|up-front|advance|per[ -]|\/|each\b|an?[ \t]+(?:hour|day|week|month|year)\b)/i;
const moneyContext = /(deposit|retainer|advance|upfront|up-front|down[- ]payment|instal?lments?|milestone|balance|remaining|penalt(?:y|ies)|late fee|interest|per[ -](?:hour|day|week|month|year)|hourly|daily|monthly|capped|\bcap\b|liabilit|訂金|定金|頭期款|尾款|違約金|每月|時薪)|(total|fixed fee|engagement fee|contract (?:price|value|sum|amount)|purchase price|總價|總金額|總計|合計|總額)/gi;

/**
 * What an amount is, read from the words around it on the device: the whole price ("total") or a piece
 * of it such as a deposit, a rate or a penalty ("part"). The decision card uses this so that a deposit
 * against a total is never treated as a disagreement between two documents.
 */
function moneyKindAt(text: string, start: number, end: number): 'total' | 'part' | undefined {
  const lineEnd = text.indexOf('\n', end);
  if (partAfter.test(text.slice(end, Math.min(end + 24, lineEnd < 0 ? text.length : lineEnd)))) return 'part';
  const lineStart = text.lastIndexOf('\n', start - 1) + 1;
  let before = text.slice(Math.max(lineStart, start - 70), start);
  const sentence = Math.max(before.lastIndexOf('. '), before.lastIndexOf('; '), before.lastIndexOf('。'));
  if (sentence >= 0) before = before.slice(sentence + 1);
  let kind: 'total' | 'part' | undefined;
  for (const match of before.matchAll(moneyContext)) kind = match[1] ? 'part' : 'total';
  return kind;
}

export function scanDeterministicPii(text: string): RawNanoEntityCandidate[] {
  const { normalized } = normalizeForDetection(text);
  const candidates: RawNanoEntityCandidate[] = [];
  for (const [role, pattern] of patterns) {
    for (const match of normalized.matchAll(pattern)) candidates.push({ role, value: match[1] ?? match[0] });
  }
  return candidates;
}

// Layer 2b: contextual rules that find parties, people and organizations without Gemini Nano.
// Order matters: defined-term party roles win over generic PERSON_NAME / ORGANIZATION labels.
const capWord = `[\\p{Lu}][\\p{L}\\d&'.-]*`;
const personWord = `[\\p{Lu}][\\p{Ll}'-]+`;
const personName = `${personWord}(?:[ \\t]+[\\p{Lu}]\\.)?(?:[ \\t]+${personWord}){1,2}`;
const orgSuffix = `(?:LLC|L\\.L\\.C\\.|Inc\\.?|INC\\.?|Incorporated|Ltd\\.?|LTD\\.?|Limited|Corp\\.?|CORP\\.?|Corporation|GmbH|PLC|LLP)`;
const softOrgSuffix = `(?:Studios?|Labs?|Agency|Partners|Group|Associates|Consulting|Ventures|Holdings|Solutions|Technologies|Collective|Foundation|Institute|Clinic|Hospital|Workshops?|Works|Cooperative|Co-op|Assembly|Guild|Enterprises?|Systems|Industries)`;
const cjkOrgSuffix = `(?:股份有限公司|有限公司|有限責任公司|企業社|工作室|事務所|商行|公司)`;
const cjkName = `[\\u4e00-\\u9fff]{2,4}`;
const cjkParty = `[\\u4e00-\\u9fff][\\u4e00-\\u9fffA-Za-z0-9]{1,20}?${cjkOrgSuffix}|${cjkName}(?![\\u4e00-\\u9fff])`;
// Common Chinese surnames for unlabeled CJK person names (VB-051).
const cjkSurname = `[陳林黃張李王吳劉蔡楊許鄭謝郭洪曾邱廖賴周徐蘇葉莊呂江何蕭羅高潘簡朱鍾游彭詹胡施沈余盧梁趙顏柯翁魏孫戴范方宋鄧杜傅侯曹薛丁卓阮馬董溫唐藍石蔣古紀姚連馮歐程湯黃田康姜汪白鄒尤巫鐘黎涂龔嚴韓袁金童陸夏柳邵]`;
const cjkStopwords = new Set([
  '公司', '合約', '契約', '條款', '費用', '金額', '日期', '地址', '電話', '姓名', '甲方', '乙方',
  '雙方', '本約', '付款', '報價', '發票', '服務', '專案', '交付', '驗收', '保密', '智慧', '財產',
  '方式', '方案', '方法', '方面', '高於', '高度', '高低', '高效', '黃金', '白金', '金融', '金額',
  '周圍', '週期', '時間', '日期', '何時', '何處', '林立', '張貼', '陳述', '謝絕', '許久', '許多',
  '葉片', '莊嚴', '高昂', '彭湃', '胡亂', '沈默', '余額', '餘額', '趙國', '顏色', '方才', '方式',
  '安定', '安全', '安排', '白紙', '白名單', '石頭', '古人', '紀錄', '連續', '程序', '湯品', '田地',
  '健康', '康復', '陸地', '夏季', '嚴格', '嚴重', '嚴禁', '金錢', '金流', '童話', '柳樹', '藍圖',
]);
// Common two-word capitalized phrases that are NOT person names (VB-051).
const latinNameStopwords = new Set([
  'master services', 'services agreement', 'service agreement', 'statement work', 'payment schedule',
  'payment terms', 'effective date', 'confidential information', 'intellectual property', 'governing law',
  'united states', 'new york', 'san francisco', 'los angeles', 'hong kong', 'silicon valley',
  'north america', 'european union', 'terms conditions', 'privacy policy', 'scope work',
  'work order', 'purchase order', 'change order', 'project scope', 'project timeline',
  'fixed fee', 'late fee', 'hourly rate', 'total fee', 'total amount', 'contract price',
  'client representative', 'account owner', 'ordering physician', 'medical record', 'clinical lab',
  'lab report', 'blood test', 'reference range', 'test results', 'enterprise renewal',
  'annual subscription', 'billing cycle', 'auto renewal', 'termination clause', 'liability cap',
  'force majeure', 'non disclosure', 'indemnification clause', 'dispute resolution', 'best regards',
  'kind regards', 'warm regards', 'thank you', 'dear sir', 'dear madam', 'to whom',
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
]);
const contextualPatterns: ReadonlyArray<[SemanticRole, RegExp]> = [
  ['PARTY_CLIENT', new RegExp(`(${capWord}(?:[ \\t]+${capWord}){0,5})[ \\t]*\\([ \\t]*["“](?:Client|Customer|Company|Buyer|Licensee)["”]`, 'gu')],
  ['PARTY_CONTRACTOR', new RegExp(`(${capWord}(?:[ \\t]+${capWord}){0,5})[ \\t]*\\([ \\t]*["“](?:Contractor|Consultant|Vendor|Supplier|Provider|Licensor|Seller)["”]`, 'gu')],
  ['PERSON_NAME', new RegExp(`\\b(?:Client Representative|Representative|[Rr]epresented by|Contractor|Patient|Account Owner|Attention|Attn|Ordering (?:MD|Physician)|[Ss]igned by|[Pp]repared for|[Rr]equested by|[Rr]eviewed by|[Aa]pproved by|[Aa]ssigned to|[Aa]sk for|Beneficiary|Passenger|Reviewer|On-call engineer|From|Sender|Recipient)[ \\t]*:?[ \\t]+(?:Dr\\.[ \\t]+)?(${personName})`, 'gu')],
  ['PERSON_NAME', new RegExp(`\\b(?:Referral|Order|Claim|Booking)[ \\t]+[A-Z0-9-]{4,}[ \\t]+for[ \\t]+(?:Dr\\.[ \\t]+)?(${personName})`, 'gu')],
  ['PERSON_NAME', new RegExp(`\\bDr\\.[ \\t]+(${personName.replace('{1,2}', '{0,2}')})`, 'gu')],
  ['ORGANIZATION', new RegExp(`\\b([\\p{Lu}][\\p{L}&'-]*(?:[ \\t]+[\\p{Lu}][\\p{L}&'-]*){0,4}[ \\t]+${orgSuffix})(?![\\p{L}])`, 'gu')],
  // Labeled street addresses: the value must contain a digit and ends at a column separator or line end.
  ['ADDRESS', /\b(?:Address|Addr\.|Residence|Mailing Address)[ \t]*:[ \t]*([^\n|]*?\d[^\n|]*?)(?=[ \t]*(?:\||\n|$))/g],
  // Chinese contracts: 甲方 is usually the client and 乙方 the contractor.
  ['PARTY_CLIENT', new RegExp(`甲方[ \\t]*[:：][ \\t]*(${cjkParty})`, 'g')],
  ['PARTY_CONTRACTOR', new RegExp(`乙方[ \\t]*[:：][ \\t]*(${cjkParty})`, 'g')],
  ['PERSON_NAME', new RegExp(`(?:姓名|聯絡人|联系人|負責人|负责人|代表人|法定代理人|簽約人|签约人|立約人|病患|患者|收件人|承辦人|經辦人)[ \\t]*[:：][ \\t]*(${cjkName})(?![\\u4e00-\\u9fff])`, 'g')],
  ['ORGANIZATION', new RegExp(`([\\u4e00-\\u9fff]{2,12}${cjkOrgSuffix})`, 'g')],
  ['ADDRESS', /[\u4e00-\u9fff]{2}[市縣县](?:[\u4e00-\u9fff]{1,3}[區区鄉乡鎮镇市])?[\u4e00-\u9fff\d]{1,12}?(?:路|街|大道)(?:[一二三四五六七八九十\d]+段)?(?:\d+巷)?(?:\d+弄)?\d+(?:之\d+)?號(?:\d+樓(?:之\d+)?)?/g],
  // VB-108: Organizations without LLC/Inc via soft suffixes, party labels, or "between X and Y".
  ['ORGANIZATION', new RegExp(`\\b([\\p{Lu}][\\p{L}&'-]*(?:[ \\t]+[\\p{Lu}][\\p{L}&'-]*){0,3}[ \\t]+${softOrgSuffix})\\b`, 'gu')],
  ['ORGANIZATION', new RegExp(`\\b(?:Client|Vendor|Agency|Company|Organization|Prepared by)[ \\t]*:[ \\t]*(${capWord}(?:[ \\t]+${capWord}){1,4})(?=[ \\t]*(?:[,|\\n(]|$))`, 'gu')],
  ['ORGANIZATION', new RegExp(`\\bbetween[ \\t]+(${capWord}(?:[ \\t]+${capWord}){1,3})[ \\t]+and[ \\t]+(${capWord}(?:[ \\t]+${capWord}){1,3})`, 'gu')],
  // VB-051: Email sign-off names (including accented Unicode names like José García, Zoë Vance).
  ['PERSON_NAME', new RegExp(`(?:Best regards|Kind regards|Warm regards|Sincerely|Regards|Thanks|Cheers),?[ \\t]*\\n+[ \\t]*(${personName})`, 'gu')],
];

/** Context-anchored names, parties and organizations (case-insensitive equivalence is handled by locate). */
export function scanContextualPii(text: string): RawNanoEntityCandidate[] {
  const { normalized } = normalizeForDetection(text);
  const candidates: RawNanoEntityCandidate[] = [];
  const seen = new Set<string>();
  const add = (role: SemanticRole, raw: string) => {
    const value = raw.trim();
    const key = foldAccentsAndCase(value);
    const minLength = /[\u4e00-\u9fff]/.test(value) ? 2 : 3;
    if (value.length < minLength || value.includes('[') || seen.has(key)) return;
    if (role === 'PERSON_NAME' && (latinNameStopwords.has(key) || cjkStopwords.has(value))) return;
    for (const existing of seen) {
      if (existing.includes(key)) return;
    }
    seen.add(key);
    candidates.push({ role, value });
  };
  for (const [role, pattern] of contextualPatterns) {
    for (const match of normalized.matchAll(pattern)) {
      if (match[1] !== undefined) add(role, match[1]);
      if (match[2] !== undefined) add(role, match[2]);
      if (match[1] === undefined) add(role, match[0]);
    }
  }
  // VB-051: Unlabeled accented Latin two-word names (e.g. "José García", "Zoë Vance") with diacritics.
  const accentedNameRe = new RegExp(`\\b(${personWord}[ \\t]+${personWord})\\b`, 'gu');
  for (const match of normalized.matchAll(accentedNameRe)) {
    const value = match[1];
    if (/[^\x00-\x7f]/.test(value)) add('PERSON_NAME', value);
  }
  // VB-051: Unlabeled CJK names (common surname + 1-2 CJK chars after punctuation/whitespace/preposition).
  const unlabeledCjkRe = new RegExp(`(?:^|[\\s，。、；：（）()「」『』,.;:!?請由向給與和同經])(${cjkSurname}[\\u4e00-\\u9fff]{1,2})(?=[\\s，。、；：（）()「」『』,.;:!?]|(?:先生|小姐|女士|醫師|律師|經理|代表|簽署|同意|表示|負責|確認|審核|提交|$))`, 'gm');
  for (const match of normalized.matchAll(unlabeledCjkRe)) {
    const value = match[1];
    if (!cjkStopwords.has(value)) add('PERSON_NAME', value);
  }
  return candidates;
}

const caseInsensitiveRoles: readonly SemanticRole[] = ['EMAIL', 'PERSON_NAME', 'PARTY_CLIENT', 'PARTY_CONTRACTOR', 'ORGANIZATION'];

/** Names, parties and emails of 4+ chars also match all-caps / lower-case variants (e.g. document headers). */
export function matchesCaseInsensitively(role: SemanticRole, value: string): boolean {
  return value.length >= 4 && caseInsensitiveRoles.includes(role);
}

/** Every distinct casing of `value` that occurs in `text` (case-insensitive scan, exact slices). */
export function casingsInText(text: string, value: string): string[] {
  const needle = value.toLowerCase();
  if (!needle || needle.length !== value.length) return [];
  const lowered = text.toLowerCase();
  if (lowered.length !== text.length) return [];
  const found = new Set<string>();
  for (let at = lowered.indexOf(needle); at >= 0; at = lowered.indexOf(needle, at + 1)) {
    found.add(text.slice(at, at + value.length));
  }
  return [...found];
}

interface Span<T> { start: number; end: number; candidate: T }

// Claim longest literal spans first, even when a shorter value starts earlier.
// Matching via normalizeForDetection catches zero-width/NFKC obfuscation (VB-053) and accent variants (VB-051)
// while mapping every span back to exact UTF-16 offsets in the original text.
function locate<T extends { value: string; role?: SemanticRole }>(text: string, candidates: T[]): Span<T>[] {
  const { normalized, origStart, origEnd } = normalizeForDetection(text);
  const occupied = new Uint8Array(text.length);
  const spans: Span<T>[] = [];
  const lowered = normalized.toLowerCase();
  const foldable = lowered.length === normalized.length;
  // Build an accent-folded view with 1:1 offset mapping to `normalized` when lengths align.
  let accentFolded = '';
  const accentToNormStart: number[] = [];
  const accentToNormEnd: number[] = [];
  for (let i = 0; i < normalized.length; i++) {
    const folded = foldAccentsAndCase(normalized[i]);
    accentFolded += folded;
    for (let k = 0; k < folded.length; k++) {
      accentToNormStart.push(i);
      accentToNormEnd.push(i + 1);
    }
  }
  for (const candidate of [...candidates].sort((a, b) => b.value.length - a.value.length)) {
    const rawVal = candidate.value;
    if (!rawVal) continue;
    const normVal = normalizeForDetection(rawVal).normalized;
    if (!normVal) continue;
    const { role } = candidate;
    const isNameLike = role !== undefined && matchesCaseInsensitively(role, normVal);
    if (isNameLike && accentFolded.length > 0) {
      const needle = foldAccentsAndCase(normVal);
      if (needle) {
        let start = accentFolded.indexOf(needle);
        while (start >= 0) {
          const end = start + needle.length;
          const nStart = accentToNormStart[start];
          const nEnd = accentToNormEnd[end - 1];
          const oStart = origStart[nStart];
          const oEnd = origEnd[nEnd - 1];
          if (!occupied.subarray(oStart, oEnd).includes(1)) {
            occupied.fill(1, oStart, oEnd);
            spans.push({ start: oStart, end: oEnd, candidate });
            start = accentFolded.indexOf(needle, end);
          } else {
            start = accentFolded.indexOf(needle, start + 1);
          }
        }
        continue;
      }
    }
    const fold = foldable && isNameLike && normVal.toLowerCase().length === normVal.length;
    const haystack = fold ? lowered : normalized;
    const needle = fold ? normVal.toLowerCase() : normVal;
    let start = haystack.indexOf(needle);
    while (start >= 0) {
      const end = start + needle.length;
      const oStart = origStart[start];
      const oEnd = origEnd[end - 1];
      if (!occupied.subarray(oStart, oEnd).includes(1)) {
        occupied.fill(1, oStart, oEnd);
        spans.push({ start: oStart, end: oEnd, candidate });
        start = haystack.indexOf(needle, end);
      } else {
        start = haystack.indexOf(needle, start + 1);
      }
    }
  }
  return spans.sort((a, b) => a.start - b.start);
}

function substitute<T>(text: string, spans: Span<T>[], token: (candidate: T) => string): string {
  const pieces: string[] = [];
  let end = 0;
  for (const span of spans) {
    pieces.push(text.slice(end, span.start), token(span.candidate));
    end = span.end;
  }
  return pieces.join('') + text.slice(end);
}

interface Candidate extends RawNanoEntityCandidate { layer: DetectionLayer }

export function runLocalAirlock(params: {
  documentId: string; rawText: string; nanoCandidates?: RawNanoEntityCandidate[]; existingVault?: VaultMap;
  /** Terms the user asked to always mask (Human-in-the-loop); vaulted like Nano findings, layer user_manual. */
  manualCandidates?: RawNanoEntityCandidate[];
}): AirlockResult {
  const { documentId, rawText, nanoCandidates = [], existingVault, manualCandidates = [] } = params;
  const vault = createEmptyVault();
  const candidates = new Map<string, Candidate>();
  if (existingVault) {
    Object.assign(vault.roleCounters, existingVault.roleCounters);
    for (const entry of Object.values(existingVault.byOriginal)) {
      vault.byOriginal[entry.originalValue] = vault.byToken[entry.token] = { ...entry };
      candidates.set(entry.originalValue, { value: entry.originalValue, role: entry.role, layer: 'deterministic_regex' });
    }
  }
  const external: Array<[RawNanoEntityCandidate, DetectionLayer]> = [
    ...nanoCandidates.map(c => [c, 'gemini_nano'] as [RawNanoEntityCandidate, DetectionLayer]),
    ...manualCandidates.map(c => [c, 'user_manual'] as [RawNanoEntityCandidate, DetectionLayer]),
  ];
  for (const [candidate, layer] of external) {
    const trimmed = candidate.value.trim();
    if (trimmed.length < 2) continue;
    candidates.set(trimmed, { ...candidate, value: trimmed, layer });
    // `locate` is literal for short values, so add every other casing that actually occurs in the text
    // ("ada" and "ADA" for "Ada"); each one is vaulted, none is dropped.
    if (!matchesCaseInsensitively(candidate.role, trimmed)) {
      for (const variant of casingsInText(rawText, trimmed)) {
        if (!candidates.has(variant)) candidates.set(variant, { ...candidate, value: variant, layer });
      }
    }
  }
  for (const candidate of scanDeterministicPii(rawText)) {
    const prior = candidates.get(candidate.value);
    const specificFormat = prior?.role === 'OTHER_PII' || ['EMAIL', 'BANK_ACCOUNT', 'SECRET_KEY', 'MEDICAL_ID'].includes(candidate.role);
    if (!prior || (prior.role !== candidate.role && specificFormat)) {
      candidates.set(candidate.value, { ...prior, ...candidate, layer: 'deterministic_regex' });
    }
  }
  // Contextual names only fill gaps: a Nano or vault entry for the same name (any casing) keeps its role/token.
  const knownNames = new Set(Array.from(candidates.values(),
    c => matchesCaseInsensitively(c.role, c.value) ? c.value.toLowerCase() : c.value));
  for (const candidate of scanContextualPii(rawText)) {
    const key = candidate.value.toLowerCase();
    if (knownNames.has(key) || knownNames.has(candidate.value)) continue;
    knownNames.add(key);
    candidates.set(candidate.value, { ...candidate, layer: 'deterministic_regex' });
  }

  // VB-119: Escape literal alias-like strings that collide with existingVault tokens so forged tokens
  // in a later document cannot be rehydrated into another document's sensitive value.
  const workingText = existingVault
    ? rawText.replace(aliasPattern, token => (existingVault.byToken[token] ? `[[LITERAL:${token.slice(1, -1)}]]` : token))
    : rawText;

  const spans = locate(workingText, [...candidates.values()]);
  const counts = new Map<Candidate, number>();
  for (const { candidate } of spans) counts.set(candidate, (counts.get(candidate) ?? 0) + 1);
  for (const candidate of candidates.values()) {
    if (candidate.bbox && !counts.has(candidate)) counts.set(candidate, 1);
  }
  const moneyKinds = new Map<Candidate, Set<'total' | 'part'>>();
  for (const { candidate, start, end } of spans) {
    if (candidate.role !== 'MONEY_AMOUNT') continue;
    const kind = moneyKindAt(workingText, start, end);
    if (kind) moneyKinds.set(candidate, (moneyKinds.get(candidate) ?? new Set()).add(kind));
  }
  const reserved = new Set(Array.from(findAliases(workingText), match => match[0]));
  const entities: PiiEntity[] = [];
  for (const [candidate, count] of counts) {
    const { value, role, layer, bbox } = candidate;
    let entry: VaultEntry | undefined = vault.byOriginal[value];
    if (!entry) {
      let number = vault.roleCounters[role] ?? 0;
      let token: string;
      do { token = `[${role}_${++number}]`; } while (reserved.has(token) || vault.byToken[token]);
      vault.roleCounters[role] = number;
      entry = { token, role, originalValue: value, firstSeenDocumentId: documentId, occurrences: 0 };
      vault.byOriginal[value] = vault.byToken[token] = entry;
    }
    entry.occurrences += count;
    // One clear reading sets the label; an amount used both ways gets none.
    const kinds = new Set(moneyKinds.get(candidate));
    if (entry.moneyKind) kinds.add(entry.moneyKind);
    if (kinds.size === 1) entry.moneyKind = [...kinds][0];
    else if (kinds.size > 1) delete entry.moneyKind;
    entities.push({ id: `${documentId}:${entry.token}`, documentId, originalValue: value, token: entry.token,
      role: entry.role, layer, enabled: true, ...(bbox && { bbox: { ...bbox } }) });
  }
  const sanitizedText = substitute(workingText, spans, c => vault.byOriginal[c.value].token);
  const byRegex = entities.filter(e => e.layer === 'deterministic_regex').length;
  return { documentId, sanitizedText, entities, vault, stats: {
    totalDetected: entities.length, byNano: entities.length - byRegex, byRegex,
    rawChars: rawText.length, sanitizedChars: sanitizedText.length,
  } };
}

export function applyRedactionWithToggles(rawText: string, entities: PiiEntity[]): string {
  const active = entities.filter(e => e.enabled).map(e => ({ value: e.originalValue, token: e.token, role: e.role }));
  return substitute(rawText, locate(rawText, active), e => e.token);
}

/**
 * Replaces every value already in the vault (and any fresh deterministic/contextual finding) with its
 * token. Used for metadata such as document titles, which never pass through the per-document airlock.
 */
export function redactWithVault(text: string, vault: VaultMap): string {
  return runLocalAirlock({ documentId: 'metadata', rawText: text, existingVault: vault }).sanitizedText;
}

export function rehydrateText(sanitizedText: string, vault: VaultMap): string {
  if (typeof sanitizedText !== 'string' || !sanitizedText) return '';
  const restored = sanitizedText.replace(/\[[^\[\]]+\]/g, token => vault.byToken[token]?.originalValue ?? token);
  return restored.replace(escapedLiteralPattern, (_m, inner) => `[${inner}]`);
}

/**
 * Returns every alias-shaped token (e.g. [MONEY_AMOUNT_9]) remaining unresolved in `text` (VB-037).
 * Call before Copy or Open Mail so the user is warned before sending a draft with a broken token.
 */
export function unresolvedTokens(text: string, vault?: VaultMap): string[] {
  const found = new Set<string>();
  for (const match of findAliases(text)) {
    const token = match[0];
    if (!vault || !vault.byToken[token]) found.add(token);
  }
  return [...found];
}
