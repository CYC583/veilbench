/**
 * VB-139: Pre-signature 1-page Negotiation Brief (local-only printable HTML/PDF).
 * Uses rehydrated values strictly inside the user's browser; never uploaded.
 */
import type { DecisionCard } from './decisionCard';
import type { VaultMap } from '../types/privacy';
import { rehydrateText } from './piiShield';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildPrintableBriefHtml(params: {
  card: DecisionCard;
  vault: VaultMap;
  emailSanitized?: string;
  proofHash?: string;
  generatedAt?: string;
}): string {
  const { card, vault, emailSanitized, proofHash, generatedAt = new Date().toISOString() } = params;
  const verdictLabel =
    card.verdict === 'walk_away'
      ? 'Walk away / Renegotiate'
      : card.verdict === 'fix_first'
        ? "Don't sign yet — fix first"
        : 'OK to sign';
  const clausesHtml = card.clausesToFix
    .map(
      (c) =>
        `<li><strong>[${escapeHtml(c.severity.toUpperCase())}]</strong> ${escapeHtml(rehydrateText(c.title, vault))}</li>`,
    )
    .join('');
  const emailHtml = emailSanitized
    ? `<section><h2>Ready-to-Send Reply (Restored Locally)</h2><pre>${escapeHtml(rehydrateText(emailSanitized, vault))}</pre></section>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>VeilBench Pre-Signature Negotiation Brief</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #141518; max-width: 720px; margin: 24px auto; padding: 0 16px; line-height: 1.5; }
    h1 { font-size: 20px; margin-bottom: 4px; }
    .meta { font-size: 12px; color: #5c626e; font-family: monospace; margin-bottom: 16px; }
    .verdict { border: 1px solid #0f766e; background: #f0fdfa; padding: 12px 16px; border-radius: 8px; margin-bottom: 16px; }
    pre { white-space: pre-wrap; background: #f8f9fa; border: 1px solid #e2e5ea; padding: 12px; border-radius: 6px; font-size: 13px; }
    @media print { body { margin: 0; } }
  </style>
</head>
<body>
  <h1>VeilBench — Pre-Signature Negotiation Brief</h1>
  <div class="meta">Generated locally: ${escapeHtml(generatedAt)}${proofHash ? ` · Outbound SHA-256: ${escapeHtml(proofHash.slice(0, 16))}…` : ''}</div>
  <div class="verdict">
    <strong>Verdict:</strong> ${escapeHtml(verdictLabel)}<br />
    ${card.gap ? `<strong>Detected Gap:</strong> ${escapeHtml(card.gap.amountText)} (${card.gap.pct}%)<br />` : ''}
    <strong>Findings:</strong> ${card.counts.high} high · ${card.counts.medium} medium · ${card.counts.low} low
  </div>
  <section>
    <h2>Clauses to Check Before Signing</h2>
    <ul>${clausesHtml || '<li>No blocking clauses flagged.</li>'}</ul>
  </section>
  ${emailHtml}
  <p class="meta">Generated on-device by VeilBench. Not legal advice.</p>
</body>
</html>`;
}
