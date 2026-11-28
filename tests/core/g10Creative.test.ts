import { describe, expect, it } from 'vitest';
import { scanClauseRiskHeatmap } from '../../src/core/clauseHeatmap';
import { buildMultiToneReplies } from '../../src/core/emailVariants';
import { evaluateLeakLab } from '../../src/core/leakLab';

describe('G10 creative features (Clause Heatmap, Leak Lab, Multi-Tone Replies)', () => {
  it('VB-138: highlights high-risk clauses directly on original contract text', () => {
    const text = 'Contractor accepts unlimited personal liability, assigns pre-existing IP, agrees to a 36-month non-compete, and 100% payable Net-90 with auto-renewal.';
    const spans = scanClauseRiskHeatmap(text);
    const categories = spans.map((s) => s.category);
    expect(categories).toEqual(expect.arrayContaining([
      'unlimited_liability', 'broad_ip', 'non_compete', 'slow_payment', 'auto_renewal',
    ]));
  });

  it('VB-136: Leak Lab scores clean tokenized payloads at 100 (Grade A) and penalizes exposed clues', () => {
    const clean = evaluateLeakLab('Between [PARTY_CLIENT_1] and [PARTY_CONTRACTOR_1] for [MONEY_AMOUNT_1] (50%, Net-30).');
    expect(clean.privacyScore).toBe(100);
    expect(clean.grade).toBe('A');

    const leaky = evaluateLeakLab('Contact Jane Roe at jane@corp.io about order 998877.');
    expect(leaky.privacyScore).toBeLessThan(70);
    expect(leaky.exposedClues.length).toBeGreaterThanOrEqual(3);
  });

  it('VB-137: builds Firm, Friendly, and Short reply variants preserving all tokens', () => {
    const base = 'Dear [PERSON_NAME_1],\n\nPlease align [MONEY_AMOUNT_1] vs [MONEY_AMOUNT_3].\n\nBest regards,\n[PARTY_CONTRACTOR_1]';
    const variants = buildMultiToneReplies(base);
    expect(variants.firm).toBe(base);
    expect(variants.friendly).toContain('[MONEY_AMOUNT_1]');
    expect(variants.friendly).toContain('Thanks so much');
    expect(variants.short).toContain('Quick note before signing');
    expect(variants.short).toContain('[PARTY_CONTRACTOR_1]');
  });
});
