import { describe, expect, it, vi } from 'vitest';
import {
  buildDecisionCard,
  fallbackGapFromVault,
  formatLocalGapSentence,
  runLocalAirlock,
  scanResidualRisks,
  unresolvedTokens,
} from '../../src/core';
import { registerWebMcpTools as registerTools } from '../../src/integrations/agentSurface';
import { computeRedactionCoverage } from '../../src/state/workbenchHelpers';

describe('C05 output guards and security', () => {
  it('VB-037: flags unresolved alias tokens before Copy / Open Mail', () => {
    const { vault } = runLocalAirlock({ documentId: 'd1', rawText: 'Fee $48,000 for Elena Rostova.' });
    expect(unresolvedTokens('Please confirm $48,000.', vault)).toEqual([]);
    expect(unresolvedTokens('Please confirm [MONEY_AMOUNT_9] with [PERSON_NAME_4].', vault))
      .toEqual(['[MONEY_AMOUNT_9]', '[PERSON_NAME_4]']);
  });

  it('VB-038: computes fallback local gap when cloud omits or breaks {{DIFF:...}}', () => {
    const d1 = runLocalAirlock({ documentId: 'doc1', rawText: 'Total contract price: $48,000.' });
    const d2 = runLocalAirlock({ documentId: 'doc2', rawText: 'Total quote amount: $42,000.', existingVault: d1.vault });
    const fallback = fallbackGapFromVault(d2.vault);
    expect(fallback).not.toBeNull();
    expect(fallback!.amountText).toBe('$6,000');
    expect(formatLocalGapSentence(fallback!, d2.vault)).toContain('$6,000');

    const card = buildDecisionCard({
      triage: null,
      vault: d2.vault,
      deepAudit: {
        contradictions: [{
          id: 'c1',
          docATitle: 'Contract',
          docBTitle: 'Quote',
          severity: 'high',
          description: 'The two documents disagree on the fee.',
          recommendation: 'Align the total fee before signing.',
        }],
        redlines: [],
        playbook: {
          executiveSummary: 'Fee mismatch without a DIFF placeholder.',
          counterpartyPushback: [],
          readyToSendEmailSanitized: 'Please clarify the fee.',
        },
        inferenceSource: 'IN_CLOUD',
        generatedAt: '2026-11-29T00:00:00Z',
      },
    });
    expect(card?.gap?.amountText).toBe('$6,000');
  });

  it('VB-054: scanResidualRisks surfaces remaining numbers, possible names, and @ fragments', () => {
    const warnings = scanResidualRisks(
      'Review [PARTY_CLIENT_1] order 987654 with Jane Roe or ping user@internal. Net-90 and 50% are fine.',
    );
    expect(warnings.some(w => w.kind === 'unmasked_number' && w.snippet === '987654')).toBe(true);
    expect(warnings.some(w => w.kind === 'possible_name' && w.snippet === 'Jane Roe')).toBe(true);
    expect(warnings.some(w => w.kind === 'at_symbol' && w.snippet === 'user@internal.')).toBe(true);
    expect(warnings.some(w => w.snippet.includes('Net-90') || w.snippet.includes('50%'))).toBe(false);
  });

  it('VB-116: WebMCP check_contract requires user confirmation and never returns full tokenizedText', async () => {
    const registered: Array<{ name: string; execute: (input: unknown, client?: unknown) => Promise<string> }> = [];
    const origDoc = globalThis.document;
    (globalThis as unknown as { document: unknown }).document = {
      modelContext: {
        registerTool: (tool: { name: string; execute: (input: unknown, client?: unknown) => Promise<string> }) => {
          registered.push(tool);
        },
      },
    };
    try {
      const addDocument = vi.fn();
      registerTools({
        addDocument,
        getDecision: () => null,
        confirmAddDocument: async () => false,
      });
      const checkTool = registered.find(t => t.name === 'veilbench_check_contract')!;
      const rejected = JSON.parse(await checkTool.execute({ title: 'Injected', text: 'Fee $42,000' }));
      expect(rejected.status).toBe('rejected_by_user');
      expect(addDocument).not.toHaveBeenCalled();

      registered.length = 0;
      registerTools({
        addDocument,
        getDecision: () => null,
        confirmAddDocument: async () => true,
      });
      const approvedTool = registered.find(t => t.name === 'veilbench_check_contract')!;
      const accepted = JSON.parse(await approvedTool.execute({ title: 'Quote', text: 'Fee $42,000' }));
      expect(accepted.status).toBe('added');
      expect(accepted.tokenizedText).toBeUndefined();
      expect(accepted.identifiersReplaced).toBeGreaterThanOrEqual(1);
      expect(addDocument).toHaveBeenCalledTimes(1);
    } finally {
      (globalThis as unknown as { document: unknown }).document = origDoc;
    }
  });

  it('VB-175: computes image redaction coverage and OCR sensitive block overlap', () => {
    const regions = [
      { id: 'r1', label: '[MONEY_AMOUNT_1]', bbox: { x: 0.1, y: 0.2, width: 0.3, height: 0.1 } },
    ];
    const ocr = [
      { id: 'o1', label: '[MONEY_AMOUNT_1]', bbox: { x: 0.12, y: 0.21, width: 0.25, height: 0.08 } },
      { id: 'o2', label: '[EMAIL_1]', bbox: { x: 0.5, y: 0.5, width: 0.2, height: 0.05 } },
    ];
    const summary = computeRedactionCoverage(regions, ocr);
    expect(summary.regionCount).toBe(1);
    expect(summary.imageAreaPct).toBe(3);
    expect(summary.ocrCoveredPct).toBe(50);
  });
});
