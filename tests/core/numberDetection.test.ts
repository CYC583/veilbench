import { describe, expect, it } from 'vitest';
import {
  assertPayloadZeroLeak, buildRelationalHints, buildRelationalHintSet, computeLocalDiff, formatRelationalHints,
  parseCalendarDate, parseMoney, parseMoneyAmount, runLocalAirlock, buildDecisionCard,
} from '../../src/core';
import type { DeepAuditResult } from '../../src/types/audit';

const mask = (rawText: string) => runLocalAirlock({ documentId: 'doc', rawText });
const tokensOf = (rawText: string, role: string) =>
  Object.values(mask(rawText).vault.byToken).filter(e => e.role === role).map(e => e.originalValue);

describe('VB-047: amounts with a trailing currency or a k/M suffix', () => {
  it.each([
    ['The fee is 48,000 USD in total.', '48,000 USD'],
    ['The fee is USD 48000 in total.', 'USD 48000'],
    ['The fee is 48000 dollars in total.', '48000 dollars'],
    ['Budget: $48k, firm.', '$48k'],
    ['Budget: $1.5M, firm.', '$1.5M'],
    ['Budget: 1,500,000 TWD, firm.', '1,500,000 TWD'],
    ['Budget: 48k USD, firm.', '48k USD'],
    ['A fee of $2 million applies.', '$2 million'],
    ['The agreed fee is 48k for the project.', '48k'],
    ['Total price: 3.5M, payable in stages.', '3.5M'],
  ])('masks the whole amount in: %s', (text, amount) => {
    const r = mask(text);
    expect(r.sanitizedText).not.toContain(amount);
    expect(tokensOf(text, 'MONEY_AMOUNT')).toContain(amount);
    expect(assertPayloadZeroLeak(r.sanitizedText, r.vault).passed).toBe(true);
  });

  it('leaves contract terms and non-money numbers readable', () => {
    const text = 'Net-90 payment, 50% deposit, 36 months non-compete, 7 days notice, a 4K monitor, a 401k plan, 5 pounds of paper, section 12, invoice paid 30m ago, twenty pounds of gear, one hundred percent.';
    expect(mask(text).sanitizedText).toBe(text);
  });

  it('parses the new forms on the device', () => {
    expect(parseMoneyAmount('48,000 USD')).toBe(48000);
    expect(parseMoneyAmount('$48k')).toBe(48000);
    expect(parseMoneyAmount('$1.5M')).toBe(1_500_000);
    expect(parseMoneyAmount('$2 million')).toBe(2_000_000);
    expect(parseMoneyAmount('48000 dollars')).toBe(48000);
    expect(parseMoney('1,500,000 TWD')).toEqual({ amount: 1_500_000, currency: 'TWD' });
    expect(parseMoney('48k')).toEqual({ amount: 48000, currency: null });
  });
});

describe('VB-049: European number format', () => {
  it('masks the whole amount and reads its value correctly', () => {
    for (const amount of ['€48.000,00', '$1.234,56', 'EUR 1.234.567,89', '€48.000']) {
      const r = mask(`The fee is ${amount} in total.`);
      expect(r.sanitizedText, amount).toBe('The fee is [MONEY_AMOUNT_1] in total.');
    }
    expect(parseMoneyAmount('€48.000,00')).toBe(48000);
    expect(parseMoneyAmount('$1.234,56')).toBe(1234.56);
    expect(parseMoneyAmount('EUR 1.234.567,89')).toBe(1234567.89);
    expect(parseMoneyAmount('€48.000')).toBe(48000);
    expect(parseMoneyAmount('$48,000.00')).toBe(48000);
    expect(parseMoneyAmount('$0.125')).toBe(0.125);
  });

  it('produces no relation when the format cannot be decided (fail closed)', () => {
    // "$1.234" could be 1.234 or 1,234; "1,234.567" has three decimals.
    expect(parseMoneyAmount('$1.234')).toBeNull();
    expect(parseMoneyAmount('$1,234.567')).toBeNull();
    const { vault } = mask('Fee $1.234 against $48,000.');
    expect(buildRelationalHints(vault)).toEqual([]);
  });
});

describe('VB-057: amounts in different currencies are not compared', () => {
  const { vault } = mask('Contract total NT$1,500,000. Quote total $48,000. Deposit US$24,000.');
  const [twd, usd, usDeposit] = ['NT$1,500,000', '$48,000', 'US$24,000'].map(v => vault.byOriginal[v].token);

  it('says they are not comparable instead of sending a false gt/lt', () => {
    const hints = buildRelationalHints(vault);
    expect(hints).toContainEqual({ kind: 'money_incomparable', a: twd, b: usd });
    expect(hints.some(h => h.kind === 'money_compare' && [h.a, h.b].includes(twd))).toBe(false);
    // "$" and "US$" are the same currency and are still compared.
    expect(hints).toContainEqual({ kind: 'money_compare', a: usd, b: usDeposit, relation: 'gt', pctDiffBucket: '>30%' });
    expect(formatRelationalHints(hints)).toContain(`- ${twd} and ${usd} are in different currencies (not comparable)`);
  });

  it('does no local math across currencies', () => {
    expect(computeLocalDiff(twd, usd, vault)).toBeNull();
    expect(computeLocalDiff(usd, usDeposit, vault)?.diff).toBe(24000);
  });
});

describe('VB-048: amounts written in words', () => {
  it('masks the words together with the figure in brackets as one token', () => {
    const r = mask('The fee is forty-eight thousand dollars ($48,000), due on signing.');
    expect(r.sanitizedText).toBe('The fee is [MONEY_AMOUNT_1], due on signing.');
    expect(parseMoneyAmount('forty-eight thousand dollars ($48,000)')).toBe(48000);
  });

  it.each([
    ['forty-eight thousand dollars', 48000],
    ['Forty Eight Thousand Five Hundred Dollars', 48500],
    ['one million two hundred thousand US dollars', 1_200_000],
    ['six thousand and fifty euros', 6050],
    ['ninety-nine dollars', 99],
  ])('masks and reads "%s"', (words, value) => {
    expect(mask(`Pay ${words} now.`).sanitizedText).toBe('Pay [MONEY_AMOUNT_1] now.');
    expect(parseMoneyAmount(words)).toBe(value);
  });

  it('does not relate words and a bracket figure that disagree', () => {
    expect(parseMoneyAmount('forty-eight thousand dollars ($42,000)')).toBeNull();
  });
});

describe('VB-050: more date formats', () => {
  it.each([
    '18 November 2026', '18th November 2026', '18 Nov 2026', 'November 18 2026', 'November 18th, 2026',
    '11/18/2026', '18/11/2026', '18.11.2026', '18-11-2026', '2026/11/18',
  ])('masks %s', (date) => {
    const r = mask(`Signed on ${date} by both parties.`);
    expect(r.sanitizedText).toBe('Signed on [SENSITIVE_DATE_1] by both parties.');
    expect(assertPayloadZeroLeak(r.sanitizedText, r.vault).passed).toBe(true);
  });

  it('reads the unambiguous ones and refuses to guess day/month order', () => {
    const day = Date.UTC(2026, 10, 18);
    for (const d of ['18 November 2026', '18th November 2026', 'November 18th, 2026', '11/18/2026', '18/11/2026', '18.11.2026', '18-11-2026', '2026/11/18']) {
      expect(parseCalendarDate(d), d).toBe(day);
    }
    expect(parseCalendarDate('03/04/2026')).toBeNull(); // 3 April or 4 March
    expect(parseCalendarDate('31/02/2026')).toBeNull(); // not a real date
  });

  it('leaves version numbers, ratios and clause numbers readable', () => {
    const text = 'See section 4.2.1, ratio 1/2, version 10.2, and 24/7 support for 36 months.';
    expect(mask(text).sanitizedText).toBe(text);
  });
});

describe('VB-106: government ID variants', () => {
  it.each([
    ['SSN: 987654321', '987654321'], ['SSN 987 65 4321', '987 65 4321'],
    ['Social Security Number: 987-65-4321', '987-65-4321'], ['Social Security No. 987654321', '987654321'],
    ['身分證字號：A123456789', 'A123456789'],
  ])('masks %s', (text, id) => {
    expect(mask(`${text}.`).sanitizedText).not.toContain(id);
  });

  it('does not mask a bare nine-digit number without the label', () => {
    expect(mask('Order 987654321 shipped.').sanitizedText).toBe('Order 987654321 shipped.');
  });
});

describe('VB-107: addresses without a street-type word', () => {
  it.each([
    'Unit 4B, 77 Mission', 'Suite 500, 1200 Harbor Point', 'PO Box 4821', 'P.O. Box 77',
    '台北市信義區松仁路100號', '新北市板橋區文化路一段188巷7號5樓',
  ])('masks %s', (address) => {
    const r = mask(`Send notices to ${address}\nThank you.`);
    expect(r.sanitizedText).not.toContain(address);
    expect(Object.values(r.vault.byToken).some(e => e.role === 'ADDRESS')).toBe(true);
  });
});

describe('VB-056: the 24-relation limit keeps the most useful pairs and says so', () => {
  it('prefers cross-document pairs and larger differences, and reports the totals', () => {
    let vault;
    const amounts = (base: number) => Array.from({ length: 5 }, (_, i) => `$${(base + i * 1000).toLocaleString('en-US')}`).join(', ');
    vault = runLocalAirlock({ documentId: 'contract', rawText: `Fees: ${amounts(40_000)}.` }).vault;
    vault = runLocalAirlock({ documentId: 'quote', rawText: `Fees: ${amounts(90_000)}.`, existingVault: vault }).vault;
    const set = buildRelationalHintSet(vault);
    expect(set.total).toBe(45);
    expect(set.hints).toHaveLength(24);
    const docOf = (token: string) => vault!.byToken[token].firstSeenDocumentId;
    // 25 cross-document pairs exist; every one of the 24 kept is cross-document.
    expect(set.hints.every(h => docOf(h.a) !== docOf(h.b))).toBe(true);
    const text = formatRelationalHints(set.hints, set.total);
    expect(text).toContain('24 of 45 relations are listed');
    expect(assertPayloadZeroLeak(text, vault).passed).toBe(true);
  });

  it('says nothing about a limit when every relation fits', () => {
    const { vault } = mask('Fee $48,000, quote $42,000.');
    const set = buildRelationalHintSet(vault);
    expect(set).toMatchObject({ total: 1 });
    expect(formatRelationalHints(set.hints, set.total)).not.toContain('relations are listed');
  });
});

describe('VB-058: a deposit against a total is not a negotiating gap', () => {
  const audit = (diff: string): DeepAuditResult => ({
    contradictions: [{ id: 'c1', docATitle: 'A', docBTitle: 'B', severity: 'high', description: `Mismatch of ${diff}.`, recommendation: 'Fix.' }],
    redlines: [], playbook: { executiveSummary: 'Review.', counterpartyPushback: [], readyToSendEmailSanitized: '' },
    inferenceSource: 'IN_CLOUD', generatedAt: '',
  });

  it('labels amounts from their context and ignores deposit-versus-total pairs', () => {
    let vault = runLocalAirlock({ documentId: 'msa', rawText: 'The total fixed fee is $48,000. A 50% deposit of $24,000 is due on signing.' }).vault;
    vault = runLocalAirlock({ documentId: 'quote', rawText: 'Quote total: $42,000.', existingVault: vault }).vault;
    const [total, deposit, quote] = ['$48,000', '$24,000', '$42,000'].map(v => vault.byOriginal[v]);
    expect([total.moneyKind, deposit.moneyKind, quote.moneyKind]).toEqual(['total', 'part', 'total']);

    // The model points at total-vs-deposit (50%): not a gap, so no "walk away" and no gap on the card.
    const wrong = buildDecisionCard({ triage: null, deepAudit: audit(`{{DIFF:${total.token}-${deposit.token}}}`), vault });
    expect(wrong?.gap).toBeNull();
    expect(wrong?.verdict).toBe('fix_first');

    // Total-vs-total is still the gap, and wins even when the deposit pair is mentioned too.
    const right = buildDecisionCard({ triage: null,
      deepAudit: audit(`{{DIFF:${total.token}-${deposit.token}}} and {{DIFF:${total.token}-${quote.token}}}`), vault });
    expect(right?.gap).toMatchObject({ diff: 6000 });
    expect(right?.verdict).toBe('fix_first');
  });

  it('still walks away on a large gap between two totals', () => {
    const { vault } = mask('Contract total: $100,000. Quote total: $60,000.');
    const [a, b] = ['$100,000', '$60,000'].map(v => vault.byOriginal[v].token);
    const card = buildDecisionCard({ triage: null, deepAudit: audit(`{{DIFF:${a}-${b}}}`), vault });
    expect(card).toMatchObject({ verdict: 'walk_away', rule: 'walk_away_large_gap' });
  });
});
