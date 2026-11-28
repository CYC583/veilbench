/**
 * VB-184: Session-scoped WebCrypto ECDSA (P-256) signed receipt for outbound SHA-256 hashes.
 *
 * Honest scope: this proves that a given outbound payload hash was signed by the same browser
 * session key (consistency proof), NOT remote hardware attestation.
 */

export interface SignedOutboundReceipt {
  schema: 'veilbench.signed-receipt.v1';
  algorithm: 'ECDSA-P256-SHA256';
  payloadSha256: string;
  signedAt: string;
  publicKeyJwk: JsonWebKey;
  signatureBase64: string;
  disclaimer: string;
}

let sessionKeyPairPromise: Promise<CryptoKeyPair> | null = null;

function getSessionKeyPair(): Promise<CryptoKeyPair> {
  if (!sessionKeyPairPromise) {
    sessionKeyPairPromise = crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      false, // private key is non-extractable
      ['sign', 'verify'],
    );
  }
  return sessionKeyPairPromise;
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function canonicalMessage(payloadSha256: string, signedAt: string): Uint8Array<ArrayBuffer> {
  const encoded = new TextEncoder().encode(`veilbench.signed-receipt.v1|${payloadSha256}|${signedAt}`);
  const out = new Uint8Array(new ArrayBuffer(encoded.byteLength));
  out.set(encoded);
  return out;
}

export async function signOutboundHash(payloadSha256: string): Promise<SignedOutboundReceipt> {
  const pair = await getSessionKeyPair();
  const signedAt = new Date().toISOString();
  const data = canonicalMessage(payloadSha256, signedAt);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, data);
  const publicKeyJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return {
    schema: 'veilbench.signed-receipt.v1',
    algorithm: 'ECDSA-P256-SHA256',
    payloadSha256,
    signedAt,
    publicKeyJwk,
    signatureBase64: toBase64(sig),
    disclaimer: 'Session-consistency signature generated in-browser; not remote hardware attestation.',
  };
}

export async function verifySignedReceipt(receipt: SignedOutboundReceipt): Promise<boolean> {
  try {
    const pubKey = await crypto.subtle.importKey(
      'jwk',
      receipt.publicKeyJwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    const data = canonicalMessage(receipt.payloadSha256, receipt.signedAt);
    const sig = fromBase64(receipt.signatureBase64);
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pubKey, sig, data);
  } catch {
    return false;
  }
}
