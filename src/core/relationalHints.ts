/**
 * Split-Knowledge Reasoning: the cloud reasons over tokens and *relations*; the device keeps the facts
 * and does the math. Hints carry only vault tokens and coarse buckets — never a raw amount or date —
 * so they pass the Layer 3 circuit breaker unchanged.
 */
import type { VaultMap } from '../types/privacy';
import { rehydrateText } from './piiShield';

export type PctBucket = '<5%' | '5-15%' | '15-30%' | '>30%';
export type GapBucket = '<7d' | '7-30d' | '>30d';

export type RelationalHint =
  | { kind: 'money_compare'; a: string; b: string; relation: 'gt' | 'lt' | 'eq'; pctDiffBucket: PctBucket }
  /** Two amounts in different currencies: stated as such, never ranked against each other. */
  | { kind: 'money_incomparable'; a: string; b: string }
  | { kind: 'date_order'; a: string; b: string; relation: 'before' | 'after' | 'same'; gapBucket: GapBucket };

export const MAX_HINTS = 24;

/** null = the text names no currency (a bare "48k" or "480,000元"); it compares with any currency. */
export type MoneyCurrency = 'USD' | 'TWD' | 'EUR' | 'GBP' | 'JPY' | 'CNY' | null;
export interface ParsedMoney { amount: number; currency: MoneyCurrency }

const currencyMarks: ReadonlyArray<[Exclude<MoneyCurrency, null>, RegExp]> = [
  ['TWD', /NT\$|\b(?:TWD|NTD)\b|新[臺台]幣|台幣/i],
  ['CNY', /\b(?:CNY|RMB)\b|人民幣/i],
  ['EUR', /€|\bEUR\b|\beuros?\b/i],
  ['GBP', /£|\bGBP\b|\bpounds?\b/i],
  ['JPY', /¥|\bJPY\b/i],
  ['USD', /\$|\bUSD\b|\bdollars?\b|美金/i],
];
const currencyText = /NT\$|US\$|[$€£¥]|\b(?:USD|TWD|NTD|EUR|GBP|JPY|CNY|RMB)\b|\b(?:US\s+)?(?:dollars?|euros?|pounds?)\b|新[臺台]幣|台幣|人民幣|美金|元/gi;
const scales: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, b: 1e9, billion: 1e9 };

const wordValues: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
  twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

/** "forty-eight thousand five hundred" → 48500; null when any word is not a number word. */
function parseNumberWords(text: string): number | null {
  const words = text.toLowerCase().split(/[\s-]+/).filter(w => w && w !== 'and');
  if (!words.length) return null;
  let total = 0;
  let current = 0;
  for (const word of words) {
    if (word in wordValues) current += wordValues[word];
    else if (word === 'hundred') current = (current || 1) * 100;
    else if (word === 'thousand' || word === 'million' || word === 'billion') {
      total += (current || 1) * scales[word];
      current = 0;
    } else return null;
  }
  return total + current;
}

/**
 * Reads digits with "." and "," in either role (48,000.00 or 48.000,00). The last separator is the
 * decimal point when one or two digits follow it. A format that can be read two ways returns null, so
 * no relation is built from a guess.
 */
function parseSeparatedNumber(digits: string, currency: MoneyCurrency): number | null {
  if (!/^\d+(?:[.,]\d+)*$/.test(digits)) return null;
  const parts = digits.split(/[.,]/);
  const seps = digits.replace(/\d/g, '');
  if (!seps) return Number(digits);
  const tail = parts[parts.length - 1].length;
  const groupsOfThree = (from: number, to: number) => parts.slice(from, to).every(p => p.length === 3);
  const join = (intParts: string[], decimal = '') => Number(`${intParts.join('')}${decimal && `.${decimal}`}`);
  if (new Set(seps).size === 2) {
    // Both kinds: the last one is the decimal point and must be the only one of its kind.
    const last = seps[seps.length - 1];
    if (seps.indexOf(last) !== seps.length - 1 || tail > 2 || !groupsOfThree(1, -1)) return null;
    return join(parts.slice(0, -1), parts[parts.length - 1]);
  }
  if (seps.length > 1) return groupsOfThree(1, parts.length) ? join(parts) : null;
  if (tail === 3) {
    if (seps === ',') return join(parts);
    if (parts[0] === '0') return Number(digits); // 0.125
    return currency === 'EUR' ? join(parts) : null; // "1.234": one thousand or one point two three four
  }
  return seps === ',' && tail > 2 ? null : join([parts[0]], parts[1]);
}

/** Amount and currency of a vault value, computed on the device. null = not a number we can trust. */
export function parseMoney(value: string): ParsedMoney | null {
  // "forty-eight thousand dollars ($48,000)": words and figure must agree.
  const bracketed = value.match(/^([^()]*?)\s*\(\s*([^()]+?)\s*\)$/);
  if (bracketed) {
    const words = parseMoney(bracketed[1]);
    const figure = parseMoney(bracketed[2]);
    return words && figure && words.amount === figure.amount ? { amount: figure.amount, currency: figure.currency ?? words.currency } : null;
  }
  const currency = currencyMarks.find(([, mark]) => mark.test(value))?.[0] ?? null;
  let body = value.replace(currencyText, ' ').trim();
  if (!body) return null;
  if (!/\d/.test(body)) {
    const amount = parseNumberWords(body);
    return amount === null ? null : { amount, currency };
  }
  let scale = 1;
  // Chinese amounts: 48萬元 (萬 = 10,000).
  if (/萬/.test(body)) { scale = 10_000; body = body.replace(/萬/g, ''); }
  const suffix = body.match(/\s*(k|m|b|thousand|million|billion)$/i);
  if (suffix) { scale *= scales[suffix[1].toLowerCase()]; body = body.slice(0, suffix.index); }
  const number = parseSeparatedNumber(body.replace(/\s/g, ''), currency);
  if (number === null) return null;
  const amount = number * scale;
  return Number.isFinite(amount) ? { amount, currency } : null;
}

export function parseMoneyAmount(value: string): number | null {
  return parseMoney(value)?.amount ?? null;
}

function sameCurrency(a: MoneyCurrency, b: MoneyCurrency): boolean {
  return a === null || b === null || a === b;
}

function utcDate(year: number, month: number, day: number): number | null {
  const t = Date.UTC(year, month - 1, day);
  const d = new Date(t);
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day ? t : null;
}

export function parseCalendarDate(value: string): number | null {
  // 2026年3月1日 or 民國115年3月1日 (ROC year + 1911).
  const cjk = value.match(/^(民國)?\s*(\d{2,4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日$/);
  if (cjk) {
    const year = Number(cjk[2]) + (cjk[1] || Number(cjk[2]) < 1000 ? 1911 : 0);
    const t = Date.UTC(year, Number(cjk[3]) - 1, Number(cjk[4]));
    return Number.isFinite(t) ? t : null;
  }
  const iso = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (iso) return utcDate(+iso[1], +iso[2], +iso[3]);
  const numeric = value.match(/^(\d{1,2})([/.-])(\d{1,2})\2(\d{4})$/);
  if (numeric) {
    const [a, b, year] = [+numeric[1], +numeric[3], +numeric[4]];
    // One of the two numbers above 12 settles the order. With "/" and both at most 12 the text can be
    // read as day/month or month/day, so no date is returned; "." and "-" are read as day first.
    if (a > 12 || b > 12) return a > 12 ? utcDate(year, b, a) : utcDate(year, a, b);
    return numeric[2] === '/' && a !== b ? null : utcDate(year, b, a);
  }
  // "18th of November 2026", "November 18th, 2026".
  const words = value.replace(/(\d)(?:st|nd|rd|th)\b/gi, '$1').replace(/\bof\s+/i, '');
  const t = Date.parse(`${words} UTC`);
  return Number.isFinite(t) ? t : null;
}

export function pctBucket(pct: number): PctBucket {
  if (pct < 5) return '<5%';
  if (pct < 15) return '5-15%';
  if (pct < 30) return '15-30%';
  return '>30%';
}

function gapBucket(days: number): GapBucket {
  if (days < 7) return '<7d';
  if (days <= 30) return '7-30d';
  return '>30d';
}

export interface RelationalHintSet {
  /** At most MAX_HINTS relations, in stable token order. */
  hints: RelationalHint[];
  /** How many relations exist before the limit. */
  total: number;
}

/**
 * Deterministic, value-free relations between vault tokens (stable order: by token number).
 * When there are more than MAX_HINTS, pairs from two different documents are kept first, then the
 * largest differences: those are the ones a cross-document audit needs. Nothing is dropped silently:
 * `total` says how many there were.
 */
export function buildRelationalHintSet(vault: VaultMap): RelationalHintSet {
  const entries = Object.values(vault.byToken).sort((x, y) => x.token.localeCompare(y.token, 'en', { numeric: true }));
  const money = entries.flatMap(e => {
    const parsed = e.role === 'MONEY_AMOUNT' ? parseMoney(e.originalValue) : null;
    return parsed === null ? [] : [{ token: e.token, doc: e.firstSeenDocumentId, ...parsed }];
  });
  const dates = entries.flatMap(e => {
    const t = e.role === 'SENSITIVE_DATE' ? parseCalendarDate(e.originalValue) : null;
    return t === null ? [] : [{ token: e.token, doc: e.firstSeenDocumentId, t }];
  });
  const ranked: Array<{ hint: RelationalHint; crossDocument: boolean; weight: number }> = [];
  for (let i = 0; i < money.length; i++) {
    for (let j = i + 1; j < money.length; j++) {
      const { token: a, amount: x } = money[i];
      const { token: b, amount: y } = money[j];
      const crossDocument = money[i].doc !== money[j].doc;
      if (!sameCurrency(money[i].currency, money[j].currency)) {
        ranked.push({ hint: { kind: 'money_incomparable', a, b }, crossDocument, weight: 0 });
        continue;
      }
      const pct = (Math.abs(x - y) / (Math.max(x, y) || 1)) * 100;
      ranked.push({ hint: { kind: 'money_compare', a, b, relation: x > y ? 'gt' : x < y ? 'lt' : 'eq', pctDiffBucket: pctBucket(pct) },
        crossDocument, weight: pct });
    }
  }
  for (let i = 0; i < dates.length; i++) {
    for (let j = i + 1; j < dates.length; j++) {
      const { token: a, t: x } = dates[i];
      const { token: b, t: y } = dates[j];
      const days = Math.abs(x - y) / 86_400_000;
      ranked.push({ hint: { kind: 'date_order', a, b, relation: x < y ? 'before' : x > y ? 'after' : 'same', gapBucket: gapBucket(days) },
        crossDocument: dates[i].doc !== dates[j].doc, weight: Math.min(days / 3.65, 100) });
    }
  }
  const total = ranked.length;
  if (total <= MAX_HINTS) return { hints: ranked.map(r => r.hint), total };
  const kept = ranked
    .map((r, index) => ({ ...r, index }))
    .sort((x, y) => Number(y.crossDocument) - Number(x.crossDocument) || y.weight - x.weight || x.index - y.index)
    .slice(0, MAX_HINTS)
    .sort((x, y) => x.index - y.index);
  return { hints: kept.map(r => r.hint), total };
}

export function buildRelationalHints(vault: VaultMap): RelationalHint[] {
  return buildRelationalHintSet(vault).hints;
}

const relationText = { gt: '>', lt: '<', eq: '=', before: 'is before', after: 'is after', same: 'is the same day as' };

function formatHint(h: RelationalHint): string {
  if (h.kind === 'money_compare') return `- ${h.a} ${relationText[h.relation]} ${h.b} (difference ${h.pctDiffBucket} of the larger amount)`;
  if (h.kind === 'money_incomparable') return `- ${h.a} and ${h.b} are in different currencies (not comparable)`;
  return `- ${h.a} ${relationText[h.relation]} ${h.b} (gap ${h.gapBucket})`;
}

/** `total` (from buildRelationalHintSet) adds a line when the limit left some relations out. */
export function formatRelationalHints(hints: RelationalHint[], total = hints.length): string {
  if (hints.length === 0) return '';
  const lines = hints.map(formatHint);
  if (total > hints.length) {
    lines.unshift(`(${hints.length} of ${total} relations are listed: pairs from different documents first, then the largest differences.)`);
  }
  return [
    'LOCALLY COMPUTED RELATIONS (exact values never leave the device):',
    ...lines,
    'When an exact monetary difference matters, write the placeholder {{DIFF:[TOKEN_A]-[TOKEN_B]}};',
    'the user\'s browser computes it locally. Never guess real amounts.',
  ].join('\n');
}

/** The relations block for a vault, as sent: built, limited and labeled in one step. */
export function formatVaultRelations(vault: VaultMap): string {
  const { hints, total } = buildRelationalHintSet(vault);
  return formatRelationalHints(hints, total);
}

const diffPattern = /\{\{DIFF:(\[[A-Z_]+_\d+\])-(\[[A-Z_]+_\d+\])\}\}/g;

function formatLikeSource(amount: number, sample: string): string {
  if (/元/.test(sample)) {
    const prefix = sample.match(/新[臺台]幣|台幣|人民幣|美金/)?.[0] ?? '';
    return `${prefix}${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })}元`;
  }
  const symbol = sample.match(/NT\$|US\$|[$€£¥]/)?.[0] ?? '';
  const code = symbol ? '' : sample.match(/\b(?:USD|TWD|EUR|GBP)\b/i)?.[0];
  const body = amount.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return symbol ? `${symbol}${body}` : code ? `${code} ${body}` : body;
}

/**
 * Local re-hydration with on-device math: {{DIFF:[A]-[B]}} becomes "$6,000 (12.5%)" computed from the
 * vault, then every token is restored. Unknown or non-numeric tokens are left untouched.
 */
export interface LocalDiff {
  a: string;
  b: string;
  /** Signed a − b, computed on-device from the vault. */
  diff: number;
  /** |a − b| as a percentage of the larger amount. */
  pct: number;
  /** e.g. "$6,000" — formatted like the source amount. */
  amountText: string;
}

/** Exact money difference between two vault tokens, computed locally; null if either is not a number. */
export function computeLocalDiff(a: string, b: string, vault: VaultMap): LocalDiff | null {
  const ea = vault.byToken[a];
  const eb = vault.byToken[b];
  const pa = ea ? parseMoney(ea.originalValue) : null;
  const pb = eb ? parseMoney(eb.originalValue) : null;
  // No math across currencies: NT$1,500,000 minus $48,000 is not a number anyone can use.
  if (!pa || !pb || !sameCurrency(pa.currency, pb.currency) || Math.max(pa.amount, pb.amount) === 0) return null;
  const [x, y] = [pa.amount, pb.amount];
  const diff = x - y;
  return { a, b, diff, pct: (Math.abs(diff) / Math.max(x, y)) * 100,
    amountText: formatLikeSource(Math.abs(diff), ea.originalValue) };
}

/** Every {{DIFF:[A]-[B]}} placeholder in a text, as token pairs. */
export function findDiffPlaceholders(text: string): Array<[string, string]> {
  if (typeof text !== 'string' || !text) return [];
  return Array.from(text.matchAll(diffPattern), m => [m[1], m[2]] as [string, string]);
}

export function rehydrateWithLocalMath(text: string, vault: VaultMap): string {
  if (typeof text !== 'string' || !text) return '';
  const withMath = text.replace(diffPattern, (match, a: string, b: string) => {
    const d = computeLocalDiff(a, b, vault);
    return d ? `${d.diff < 0 ? '-' : ''}${d.amountText} (${d.pct.toFixed(1)}%)` : match;
  });
  return rehydrateText(withMath, vault);
}

export function countLocalMathPlaceholders(text: string): number {
  if (typeof text !== 'string' || !text) return 0;
  return Array.from(text.matchAll(diffPattern)).length;
}
