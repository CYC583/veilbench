/**
 * A1 · Sign-or-fix decision card. Turns the audit into one pre-signature decision.
 *
 * Everything here runs on-device and is deterministic: the cloud only ever returned tokens and
 * {{DIFF:[A]-[B]}} placeholders; the verdict rule and the exact money gap are computed locally from the
 * vault. The rule is shown on the card so the user can see why it said what it said.
 */
import type { DeepAuditResult, RiskSeverity, TriageResult } from '../types/audit';
import type { VaultMap } from '../types/privacy';
import { buildRelationalHints, computeLocalDiff, findDiffPlaceholders, type LocalDiff } from './relationalHints';

export type DecisionVerdict = 'sign' | 'fix_first' | 'walk_away';

export interface DecisionCard {
  verdict: DecisionVerdict;
  /** 'deep_audit' = full cross-document audit; 'triage' = preliminary first verdict. */
  basis: 'deep_audit' | 'triage';
  /** The largest exact money gap the audit points at, computed on-device. */
  gap: LocalDiff | null;
  /** Redlined clauses (or triage flags), most severe first. Tokenized; re-hydrate for display. */
  clausesToFix: Array<{ title: string; severity: RiskSeverity }>;
  counts: { high: number; medium: number; low: number };
  /** Which rule produced the verdict (stable id for i18n). */
  rule: 'walk_away_many_high' | 'walk_away_large_gap' | 'fix_any_issue' | 'sign_no_issue';
}

/**
 * Gaps of 30% or more of the larger amount, or 3+ high-severity cross-document contradictions, mean
 * "walk away". Redlines are not counted here: they usually restate the same conflict as a clause fix.
 */
export const WALK_AWAY_GAP_PCT = 30;
export const WALK_AWAY_HIGH_COUNT = 3;

/** Models often prefix clause titles with their own numbering ("3. LIABILITY"); drop it after sorting. */
function stripNumbering(title: string): string {
  if (typeof title !== 'string') return '';
  return title.replace(/^\s*(?:\d+|[A-Z])[.)]\s+/, '').trim() || title;
}

const severityRank: Record<RiskSeverity, number> = { high: 0, medium: 1, low: 2 };

/**
 * Fallback local gap from relational hints when the cloud omitted or malformed {{DIFF:[A]-[B]}} (VB-038).
 * Prefers cross-document comparable money pairs and ignores deposit/rate vs total pairs.
 */
export function fallbackGapFromVault(vault: VaultMap): LocalDiff | null {
  let best: LocalDiff | null = null;
  for (const hint of buildRelationalHints(vault)) {
    if (hint.kind !== 'money_compare') continue;
    const entryA = vault.byToken[hint.a];
    const entryB = vault.byToken[hint.b];
    if (!entryA || !entryB) continue;
    if (entryA.firstSeenDocumentId === entryB.firstSeenDocumentId) continue;
    const kinds = [entryA.moneyKind, entryB.moneyKind];
    if (kinds.includes('part') && kinds.includes('total')) continue;
    const d = computeLocalDiff(hint.a, hint.b, vault);
    if (d && d.diff !== 0 && (!best || Math.abs(d.diff) > Math.abs(best.diff))) best = d;
  }
  return best;
}

/** Deterministic local gap sentence when the model omits a {{DIFF:...}} placeholder (VB-038). */
export function formatLocalGapSentence(gap: LocalDiff, vault: VaultMap): string {
  const aVal = vault.byToken[gap.a]?.originalValue ?? gap.a;
  const bVal = vault.byToken[gap.b]?.originalValue ?? gap.b;
  return `Detected a ${gap.amountText} (${gap.pct}%) difference between ${aVal} and ${bVal}.`;
}

function largestGap(texts: string[], vault: VaultMap, allowVaultFallback = false): LocalDiff | null {
  let best: LocalDiff | null = null;
  let sawPlaceholder = false;
  const seen = new Set<string>();
  for (const text of texts) {
    for (const [a, b] of findDiffPlaceholders(text)) {
      sawPlaceholder = true;
      const key = `${a}|${b}`;
      if (seen.has(key)) continue;
      seen.add(key);
      // A deposit, rate or penalty against a whole price is expected to differ: it is not a gap.
      const kinds = [vault.byToken[a]?.moneyKind, vault.byToken[b]?.moneyKind];
      if (kinds.includes('part') && kinds.includes('total')) continue;
      const d = computeLocalDiff(a, b, vault);
      if (d && (!best || Math.abs(d.diff) > Math.abs(best.diff))) best = d;
    }
  }
  if (!sawPlaceholder && allowVaultFallback) return fallbackGapFromVault(vault);
  return best;
}

function decide(
  counts: DecisionCard['counts'],
  highContradictions: number,
  gap: LocalDiff | null
): Pick<DecisionCard, 'verdict' | 'rule'> {
  if (highContradictions >= WALK_AWAY_HIGH_COUNT) return { verdict: 'walk_away', rule: 'walk_away_many_high' };
  if (gap && gap.pct >= WALK_AWAY_GAP_PCT) return { verdict: 'walk_away', rule: 'walk_away_large_gap' };
  if (counts.high + counts.medium > 0 || gap) return { verdict: 'fix_first', rule: 'fix_any_issue' };
  return { verdict: 'sign', rule: 'sign_no_issue' };
}

export function buildDecisionCard(params: {
  triage: TriageResult | null;
  deepAudit: DeepAuditResult | null;
  vault: VaultMap;
}): DecisionCard | null {
  const { triage, deepAudit, vault } = params;

  if (deepAudit) {
    const contradictions = Array.isArray(deepAudit.contradictions) ? deepAudit.contradictions : [];
    const redlines = Array.isArray(deepAudit.redlines) ? deepAudit.redlines : [];
    const playbook = deepAudit.playbook;
    if (contradictions.length || redlines.length || playbook?.executiveSummary) {
      const counts = { high: 0, medium: 0, low: 0 };
      for (const f of [...contradictions, ...redlines]) {
        if (f?.severity && f.severity in counts) counts[f.severity] += 1;
      }
      const texts = [
        ...contradictions.flatMap(c => [c?.description, c?.recommendation]),
        playbook?.executiveSummary,
        ...(Array.isArray(playbook?.counterpartyPushback)
          ? playbook.counterpartyPushback.map(p => p?.recommendedResponse)
          : []),
        playbook?.readyToSendEmailSanitized,
      ].filter((s): s is string => typeof s === 'string' && s.length > 0);
      const gap = largestGap(texts, vault, contradictions.length > 0);
      const clausesToFix = [...redlines]
        .sort((x, y) => (severityRank[x.severity] ?? 2) - (severityRank[y.severity] ?? 2))
        .map(r => ({ title: stripNumbering(r.clauseTitle), severity: r.severity }));
      const highContradictions = contradictions.filter(c => c.severity === 'high').length;
      return { ...decide(counts, highContradictions, gap), basis: 'deep_audit', gap, clausesToFix, counts };
    }
  }

  if (triage) {
    const counts = { high: 0, medium: 0, low: 0 };
    for (const f of triage.flags) counts[f.severity] += 1;
    if (triage.overallRisk !== 'low' && counts.high + counts.medium === 0) counts[triage.overallRisk] += 1;
    // A first verdict never says "walk away": that needs the full cross-document audit.
    const verdict: DecisionVerdict = counts.high + counts.medium > 0 ? 'fix_first' : 'sign';
    return {
      verdict, rule: verdict === 'sign' ? 'sign_no_issue' : 'fix_any_issue', basis: 'triage', gap: null,
      clausesToFix: [...triage.flags]
        .sort((x, y) => severityRank[x.severity] - severityRank[y.severity])
        .map(f => ({ title: stripNumbering(f.title), severity: f.severity })),
      counts,
    };
  }
  return null;
}
