import { describe, expect, it } from 'vitest';
import { assertPayloadZeroLeak, runLocalAirlock } from '../../src/core';
import { buildPrintableBriefHtml } from '../../src/core/negotiationBrief';

/**
 * VB-142: Realistic public contract templates (MSA, Contractor SOW, Mutual NDA)
 * populated with synthetic PII to verify formatting resilience and Layer 3 zero-leak checks.
 */
const TEMPLATES = [
  {
    name: 'Open-Source Style Master Services Agreement',
    raw: [
      'MASTER SERVICES AGREEMENT',
      'Effective Date: November 18, 2026',
      'This Agreement is entered into between Northwind Studio ("Client") and Elena Rostova ("Contractor").',
      'Client Representative: Marcus Vance (marcus.vance@northwind.example, +1-415-555-0192)',
      'Address: 742 Market St, Suite 400, San Francisco, CA 94103',
      '1. Fees. Client shall pay Contractor $48,000 USD on Net-30 terms with a 50% upfront deposit.',
      '2. Intellectual Property. Assignment takes effect only upon full payment.',
    ].join('\n'),
    mustMask: ['Northwind Studio', 'Elena Rostova', 'Marcus Vance', 'marcus.vance@northwind.example', '$48,000', 'November 18, 2026'],
    mustKeep: ['Net-30', '50%'],
  },
  {
    name: 'Independent Contractor Statement of Work',
    raw: [
      'STATEMENT OF WORK #Q-2026-409',
      'Prepared for: José García | Vendor: Meridian Labs',
      'Delivery Date: 15 December 2026 | Total Contract Price: forty-two thousand dollars ($42,000)',
      'Portfolio Reference: https://github.com/jose-garcia/design-system',
      'Wire Routing: 021000021 | Account: 4829-1104-8821',
    ].join('\n'),
    mustMask: ['José García', 'Meridian Labs', 'Q-2026-409', '15 December 2026', 'jose-garcia/design-system', '021000021', '4829-1104-8821'],
    mustKeep: ['https://github.com/'],
  },
  {
    name: 'Traditional Chinese Mutual NDA & Quote',
    raw: [
      '保密協議暨專案報價單',
      '甲方：星辰數位股份有限公司（統一編號：87654321）',
      '乙方：林小雨（電話：0912-345-678）',
      '地址：臺北市信義區松仁路100號12樓',
      '簽約日期：民國115年4月15日，專案總價：新臺幣480,000元，付款條件 Net-30。',
    ].join('\n'),
    mustMask: ['星辰數位股份有限公司', '87654321', '林小雨', '0912-345-678', '臺北市信義區松仁路100號12樓', '民國115年4月15日', '新臺幣480,000元'],
    mustKeep: ['Net-30'],
  },
];

describe('VB-142 public contract templates & VB-139 printable brief', () => {
  it.each(TEMPLATES)('$name masks all sensitive fields and passes Layer 3', (tpl) => {
    const start = performance.now();
    const res = runLocalAirlock({ documentId: tpl.name, rawText: tpl.raw });
    const elapsedMs = performance.now() - start;

    for (const secret of tpl.mustMask) {
      expect(res.sanitizedText, secret).not.toContain(secret);
    }
    for (const structural of tpl.mustKeep) {
      expect(res.sanitizedText, structural).toContain(structural);
    }
    expect(assertPayloadZeroLeak(res.sanitizedText, res.vault).passed).toBe(true);
    expect(elapsedMs).toBeLessThan(500);
  });

  it('VB-139: generates a local-only printable HTML negotiation brief', () => {
    const res = runLocalAirlock({ documentId: 'd1', rawText: 'Contractor: Elena Rostova. Fee $48,000.' });
    const html = buildPrintableBriefHtml({
      card: {
        verdict: 'fix_first',
        basis: 'deep_audit',
        rule: 'fix_any_issue',
        counts: { high: 1, medium: 0, low: 0 },
        gap: { a: '[MONEY_AMOUNT_1]', b: '[MONEY_AMOUNT_2]', diff: 6000, pct: 12.5, amountText: '$6,000' },
        clausesToFix: [{ title: 'Fee mismatch for [PERSON_NAME_1]', severity: 'high' }],
      },
      vault: res.vault,
      emailSanitized: 'Dear [PERSON_NAME_1], please review [MONEY_AMOUNT_1].',
      proofHash: 'abcdef1234567890',
    });
    expect(html).toContain('VeilBench — Pre-Signature Negotiation Brief');
    expect(html).toContain('$6,000 (12.5%)');
    expect(html).toContain('Elena Rostova');
    expect(html).toContain('Not legal advice.');
  });
});
