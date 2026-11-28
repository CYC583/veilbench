import { describe, expect, it } from 'vitest';
import { verifyAiLogicBody } from '../../src/services/egressLedger';
import {
  isCloudHistoryEnabled,
  saveSanitizedSession,
  setCloudHistoryEnabled,
} from '../../src/services/sessionStore';

describe('C06 state, egress ledger, and opt-in cloud history', () => {
  it('VB-046: verifyAiLogicBody accepts approved Layer 3 payload and rejects smuggled free-text parts', () => {
    const approved = '{"documents":[{"sanitizedText":"Fee [MONEY_AMOUNT_1]"}]}';
    const validBody = JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: `${approved}\nTask: audit clauses.` }] }],
    });
    expect(verifyAiLogicBody(validBody, [approved])).toBe(true);

    const smuggledBody = JSON.stringify({
      contents: [
        { role: 'user', parts: [{ text: approved }, { text: 'SECRET RAW DATA '.repeat(120) }] },
      ],
    });
    expect(verifyAiLogicBody(smuggledBody, [approved])).toBe(false);

    const unrelatedBody = JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: 'Unapproved raw contract text' }] }],
    });
    expect(verifyAiLogicBody(unrelatedBody, [approved])).toBe(false);
  });

  it('VB-059: cloud history persistence defaults to OFF (local_only)', async () => {
    expect(isCloudHistoryEnabled()).toBe(false);
    setCloudHistoryEnabled(false);
    const res = await saveSanitizedSession({
      id: 'sess_local_test',
      title: '[PARTY_CLIENT_1] contract',
      category: 'contract',
      documentCount: 1,
      sanitizedExcerpts: [{ documentId: 'd1', title: 'Doc 1', sanitizedText: 'Fee [MONEY_AMOUNT_1]' }],
      zeroLeakProofHash: 'abc123',
      updatedAt: '2026-11-29T00:00:00Z',
    });
    expect(await res.synced).toBe('local_only');
    expect(res.payload.uid).toBe('local-device-only');
  });
});
