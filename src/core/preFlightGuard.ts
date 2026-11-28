import type { PreFlightAssertion, PreFlightLeakMatch, SemanticRole, VaultMap } from '../types/privacy';
import { findAliases, normalizeForDetection, scanContextualPii, scanDeterministicPii } from './piiShield';

// Formats that can never legitimately appear raw in an outbound payload, regardless of toggles.
const hardBlockRoles: SemanticRole[] = [
  'EMAIL', 'BANK_ACCOUNT', 'SECRET_KEY', 'MEDICAL_ID', 'SENSITIVE_DATE', 'ADDRESS', 'PHONE',
];
const nameOrEmail: SemanticRole[] = ['EMAIL', 'PERSON_NAME', 'PARTY_CLIENT', 'PARTY_CONTRACTOR', 'ORGANIZATION'];

export function assertPayloadZeroLeak(
  sanitizedPayload: string, vault: VaultMap, disabledTokens?: Set<string>,
): PreFlightAssertion {
  const leaks: PreFlightLeakMatch[] = [];
  const { normalized: normalizedPayload } = normalizeForDetection(sanitizedPayload);
  const aliases = Array.from(findAliases(normalizedPayload), m => ({
    start: m.index!, end: m.index! + m[0].length,
  }));
  for (const entry of Object.values(vault.byOriginal)) {
    const { originalValue, token, role } = entry;
    if (!originalValue || disabledTokens?.has(token)) continue;
    const normOrig = normalizeForDetection(originalValue).normalized;
    if (!normOrig) continue;
    const flags = normOrig.length >= 4 && nameOrEmail.includes(role) ? 'giu' : 'gu';
    const literal = normOrig.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const match of normalizedPayload.matchAll(new RegExp(literal, flags))) {
      if (aliases.some(a => a.start <= match.index! && match.index! + match[0].length <= a.end)) continue;
      leaks.push({ source: 'vault_original_leak', reason: `Original value for ${token} remains in payload.`,
        matchedSnippet: match[0] });
      break;
    }
  }
  // Disabling a vault token exempts only that lookup. Independent format checks still run.
  for (const { value, role } of scanDeterministicPii(sanitizedPayload)) {
    if (hardBlockRoles.includes(role) ||
        (role === 'ID_NUMBER' && /^(?:\d{3}-\d{2}-\d{4}|[A-Z][12]\d{8})$/.test(value))) {
      leaks.push({ source: 'regex_pattern_leak', reason: `Raw ${role} pattern remains in payload.`, matchedSnippet: value });
    }
  }
  // Context-anchored names ("represented by Jane Doe", "Acme Corp ("Client")") are blocked even when
  // Nano never saw them, unless the user explicitly un-redacted that exact name.
  const allowedNames = new Set(Array.from(disabledTokens ?? [],
    token => vault.byToken[token]?.originalValue.toLowerCase()).filter(Boolean));
  for (const { value, role } of scanContextualPii(sanitizedPayload)) {
    if (allowedNames.has(value.toLowerCase())) continue;
    if (leaks.some(l => l.matchedSnippet.toLowerCase() === value.toLowerCase())) continue;
    leaks.push({ source: 'regex_pattern_leak', reason: `Unredacted ${role} remains in payload.`, matchedSnippet: value });
  }
  return { passed: leaks.length === 0, checkedAt: new Date().toISOString(), leaks,
    inspectedChars: sanitizedPayload.length };
}

export interface ResidualRiskWarning {
  kind: 'unmasked_number' | 'possible_name' | 'at_symbol';
  snippet: string;
  reason: string;
}

const structuralTermStop = /^(?:Net-\d+|\d+%|\d+\s*(?:days?|weeks?|months?|years?|hours?|business\s+days?))$/i;
const residualNameStop = new Set([
  'master services', 'services agreement', 'statement work', 'payment schedule', 'payment terms',
  'effective date', 'confidential information', 'intellectual property', 'governing law', 'united states',
  'new york', 'san francisco', 'privacy policy', 'scope work', 'fixed fee', 'late fee', 'total fee',
  'account owner', 'client representative', 'ordering physician', 'liability cap', 'force majeure',
  'non disclosure', 'dispute resolution', 'auto renewal', 'annual subscription', 'billing cycle',
]);

/**
 * Heuristic residual-risk scan (VB-054 / VB-055): surfaces remaining raw-looking numbers,
 * capitalized two-word names, or `@` fragments in an outbound payload so the user can review
 * and one-click mask them before sending. Distinct from Layer 3's deterministic verification.
 */
export function scanResidualRisks(sanitizedPayload: string): ResidualRiskWarning[] {
  const { normalized } = normalizeForDetection(sanitizedPayload);
  // Strip known alias tokens before heuristic scanning.
  const withoutAliases = normalized.replace(/\[(?:[A-Z_]+)_[1-9]\d*\]/g, ' ');
  const warnings: ResidualRiskWarning[] = [];
  const seen = new Set<string>();
  const push = (kind: ResidualRiskWarning['kind'], snippet: string, reason: string) => {
    const key = `${kind}:${snippet.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    warnings.push({ kind, snippet, reason });
  };

  for (const m of withoutAliases.matchAll(/\b\d{4,}(?:[.,]\d+)?\b/g)) {
    const snippet = m[0];
    if (structuralTermStop.test(snippet)) continue;
    push('unmasked_number', snippet, 'Remaining multi-digit number visible in outbound text.');
  }
  for (const m of withoutAliases.matchAll(/\b([A-Z][a-z]{2,}[ \t]+[A-Z][a-z]{2,})\b/g)) {
    const snippet = m[1];
    if (residualNameStop.has(snippet.toLowerCase())) continue;
    push('possible_name', snippet, 'Remaining capitalized two-word phrase may be an unmasked name or entity.');
  }
  for (const m of withoutAliases.matchAll(/\S+@\S+/g)) {
    push('at_symbol', m[0], 'Remaining @-containing fragment visible in outbound text.');
  }
  return warnings;
}
