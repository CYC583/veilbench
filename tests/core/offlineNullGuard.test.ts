import { describe, expect, it } from 'vitest';
import {
  buildDecisionCard,
  countLocalMathPlaceholders,
  findAliases,
  findDiffPlaceholders,
  rehydrateText,
  rehydrateWithLocalMath,
  runLocalAirlock,
} from '../../src/core';
import type { DeepAuditResult } from '../../src/types/audit';

describe('Offline / partial model response null-safety regression', () => {
  it('never throws matchAll/replace TypeError when an offline Nano response omits string fields', () => {
    const { vault } = runLocalAirlock({ documentId: 'd1', rawText: 'Total fee $48,000.' });
    expect(findDiffPlaceholders(undefined as unknown as string)).toEqual([]);
    expect(countLocalMathPlaceholders(undefined as unknown as string)).toBe(0);
    expect(rehydrateWithLocalMath(undefined as unknown as string, vault)).toBe('');
    expect(rehydrateText(undefined as unknown as string, vault)).toBe('');
    expect(Array.from(findAliases(undefined as unknown as string))).toEqual([]);

    // Simulates an offline Nano Stage 4 object with missing/undefined nested fields.
    const partialAudit = {
      contradictions: [
        { id: 'c1', docATitle: 'A', docBTitle: 'B', severity: 'high', description: undefined, recommendation: undefined },
      ],
      redlines: [
        { id: 'r1', clauseTitle: undefined, severity: 'high', originalExcerpt: '', proposedRevision: '', rationale: '' },
      ],
      playbook: {
        executiveSummary: undefined,
        counterpartyPushback: [{ objection: 'x', recommendedResponse: undefined }],
        readyToSendEmailSanitized: undefined,
      },
      inferenceSource: 'ON_DEVICE',
      generatedAt: '2026-11-29T00:00:00Z',
    } as unknown as DeepAuditResult;

    const card = buildDecisionCard({ triage: null, deepAudit: partialAudit, vault });
    expect(card).not.toBeNull();
    expect(card!.verdict).toBe('fix_first');
  });
});
