import { describe, expect, it } from 'vitest';
import { signOutboundHash, verifySignedReceipt } from '../../src/core/signedReceipt';

describe('VB-184 ECDSA signed outbound receipt', () => {
  it('signs an outbound SHA-256 hash and verifies offline, rejecting tampering', async () => {
    const receipt = await signOutboundHash('a'.repeat(64));
    expect(receipt.schema).toBe('veilbench.signed-receipt.v1');
    expect(receipt.disclaimer).toContain('not remote hardware attestation');
    expect(await verifySignedReceipt(receipt)).toBe(true);

    // Tampering with the payload hash invalidates the signature.
    expect(await verifySignedReceipt({ ...receipt, payloadSha256: 'b'.repeat(64) })).toBe(false);
  });
});
