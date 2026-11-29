import { describe, expect, it } from 'vitest';
import {
  assertPayloadZeroLeak,
  computeLocalVersionDiff,
  createEmptyVault,
  runLocalAirlock,
} from '../../src/core';

describe('Grand Prize v2 upgrades', () => {
  it('masks general organization suffixes, role-attributed names, and structured reference IDs', () => {
    const raw =
      'Change requested by Mira Quillow for Fictional Oriole Workshop under reference FICT-ITIN-019. Reviewer Adra Testling approved USD 760.';
    const res = runLocalAirlock({ documentId: 'doc-1', rawText: raw, existingVault: createEmptyVault() });
    expect(res.sanitizedText).not.toContain('Mira Quillow');
    expect(res.sanitizedText).not.toContain('Fictional Oriole Workshop');
    expect(res.sanitizedText).not.toContain('FICT-ITIN-019');
    expect(res.sanitizedText).not.toContain('Adra Testling');
    expect(res.sanitizedText).not.toContain('USD 760');
  });

  it('catches high-risk silent edits in Contract v1 vs v2 purely on-device', () => {
    const v1 = {
      title: 'Draft v1.txt',
      rawText: [
        '1. Total Fixed Fee: $36,000 USD, payable 50% upfront and 50% Net-30 upon delivery.',
        '2. Intellectual Property: Client receives a license to final Deliverables upon full payment.',
        '3. Liability Cap: Contractor liability is capped at total fees actually paid.',
      ].join('\n'),
    };
    const v2 = {
      title: 'Final v2.txt',
      rawText: [
        '1. Total Fixed Fee: $30,000 USD, payable 100% Net-90 ONLY upon final written acceptance with no deposit.',
        '2. Intellectual Property: Contractor irrevocably assigns all right, title, and interest worldwide as work made for hire.',
        '3. Liability & Non-Compete: Contractor accepts unlimited personal liability for consequential damages.',
      ].join('\n'),
    };
    const diff = computeLocalVersionDiff(v1, v2);
    expect(diff.hunks.length).toBe(3);
    expect(diff.highRiskCount).toBe(3);
    expect(diff.hunks.map((h) => h.category)).toEqual(
      expect.arrayContaining(['payment_terms', 'ip_ownership', 'liability_noncompete'])
    );
  });

  it('blocks simulated Red-Team Sandbox attacks (raw API key and raw email+fee) in Layer 3', () => {
    const vault = createEmptyVault();
    const apiKeyAttack = assertPayloadZeroLeak('Clean text\nX-API-Key: sk-live-demo-9f8e7d6c5b4a3210', vault);
    expect(apiKeyAttack.passed).toBe(false);
    expect(apiKeyAttack.leaks.length).toBeGreaterThan(0);

    const emailAttack = assertPayloadZeroLeak('Clean text\nWire $48,000 to ceo@acme-client.example', vault);
    expect(emailAttack.passed).toBe(false);
    expect(emailAttack.leaks.length).toBeGreaterThan(0);
  });
});
