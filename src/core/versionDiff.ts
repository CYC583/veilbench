import type { WorkbenchDocument } from '../types/audit';

export type DiffRiskCategory =
  | 'payment_terms'
  | 'ip_ownership'
  | 'liability_noncompete'
  | 'fee_or_date'
  | 'general_change';

export type DiffSeverity = 'high' | 'medium' | 'low';

export interface LocalDiffHunk {
  id: string;
  category: DiffRiskCategory;
  severity: DiffSeverity;
  before: string | null;
  after: string | null;
}

export interface LocalVersionDiff {
  baseTitle: string;
  revisedTitle: string;
  hunks: LocalDiffHunk[];
  highRiskCount: number;
  mediumRiskCount: number;
  unchangedCount: number;
}

const HIGH_PAYMENT_RE = /\b(?:net[- ]?(?:60|90|120)|no deposit|0% upfront|penalty|late fee|deducted automatically|upon final written acceptance)\b|尾款|違約金|不付訂金/i;
const PAYMENT_RE = /\b(?:net[- ]?\d+|deposit|upfront|payment|invoice|milestone|retainer)\b|付款|訂金|頭期款|發票/i;
const HIGH_IP_RE = /\b(?:irrevocably assigns|work made for hire|pre-existing|worldwide|perpetual|all right, title, and interest|background ip)\b|全面讓與|智慧財產權.*讓與|永久.*授權/i;
const IP_RE = /\b(?:intellectual property|ip|license|copyright|deliverables|ownership)\b|智慧財產|著作權|授權/i;
const HIGH_LIABILITY_RE = /\b(?:unlimited (?:personal )?liability|consequential damages|non-compete|indemnify|sole discretion|auto-?renew)\b|無限責任|競業禁止|自動續約|賠償/i;
const LIABILITY_RE = /\b(?:liability|indemnif|termination|warranty|dispute|governing law)\b|責任|終止|違約|爭議/i;
const FEE_OR_DATE_RE = /(?:[$€£¥]|USD|TWD|NTD|EUR|GBP|新[臺台]幣)\s*\d|\b\d+(?:,\d{3})+(?:\.\d{1,2})?\b|\b(?:20\d{2}-\d{2}-\d{2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/i;

function classifyHunk(before: string | null, after: string | null): { category: DiffRiskCategory; severity: DiffSeverity } {
  const combined = `${before ?? ''}\n${after ?? ''}`;
  const added = after ?? '';

  if (HIGH_IP_RE.test(added) || (IP_RE.test(combined) && HIGH_IP_RE.test(combined))) {
    return { category: 'ip_ownership', severity: 'high' };
  }
  if (HIGH_LIABILITY_RE.test(added) || (LIABILITY_RE.test(combined) && HIGH_LIABILITY_RE.test(combined))) {
    return { category: 'liability_noncompete', severity: 'high' };
  }
  if (HIGH_PAYMENT_RE.test(added) || (PAYMENT_RE.test(combined) && HIGH_PAYMENT_RE.test(combined))) {
    return { category: 'payment_terms', severity: 'high' };
  }
  if (FEE_OR_DATE_RE.test(combined)) {
    return { category: 'fee_or_date', severity: 'high' };
  }
  if (PAYMENT_RE.test(combined)) return { category: 'payment_terms', severity: 'medium' };
  if (IP_RE.test(combined)) return { category: 'ip_ownership', severity: 'medium' };
  if (LIABILITY_RE.test(combined)) return { category: 'liability_noncompete', severity: 'medium' };
  return { category: 'general_change', severity: 'low' };
}

function splitClauses(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 6);
}

function tokenize(line: string): Set<string> {
  return new Set(
    line
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2)
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  return inter / (a.size + b.size - inter);
}

/**
 * Computes a 100% on-device clause-level diff between two workspace documents
 * (e.g. Contract v1 vs v2, or Contract vs Quote) without sending a single byte to the cloud.
 */
export function computeLocalVersionDiff(
  docA: Pick<WorkbenchDocument, 'title' | 'rawText'>,
  docB: Pick<WorkbenchDocument, 'title' | 'rawText'>
): LocalVersionDiff {
  const linesA = splitClauses(docA.rawText);
  const linesB = splitClauses(docB.rawText);
  const normB = new Set(linesB.map((l) => l.toLowerCase()));
  const normA = new Set(linesA.map((l) => l.toLowerCase()));

  let unchangedCount = 0;
  const onlyA: string[] = [];
  for (const line of linesA) {
    if (normB.has(line.toLowerCase())) unchangedCount++;
    else onlyA.push(line);
  }
  const onlyB = linesB.filter((line) => !normA.has(line.toLowerCase()));

  const usedB = new Set<number>();
  const hunks: LocalDiffHunk[] = [];
  const tokensB = onlyB.map(tokenize);

  const clauseNum = (line: string): string | null => {
    const m = line.match(/^(\d+(?:\.\d+)?)\s*[.):]/);
    return m ? m[1] : null;
  };

  // Pair modified clauses greedily by clause number or token similarity so edits show side-by-side.
  for (let i = 0; i < onlyA.length; i++) {
    const lineA = onlyA[i];
    const numA = clauseNum(lineA);
    const tokA = tokenize(lineA);
    let bestIdx = -1;
    let bestScore = 0.14;
    for (let j = 0; j < onlyB.length; j++) {
      if (usedB.has(j)) continue;
      const numB = clauseNum(onlyB[j]);
      const score = (numA && numA === numB ? 0.5 : 0) + jaccard(tokA, tokensB[j]);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = j;
      }
    }
    if (bestIdx >= 0) {
      usedB.add(bestIdx);
      const lineB = onlyB[bestIdx];
      const { category, severity } = classifyHunk(lineA, lineB);
      hunks.push({ id: `mod-${i}-${bestIdx}`, category, severity, before: lineA, after: lineB });
    } else {
      const { category, severity } = classifyHunk(lineA, null);
      hunks.push({ id: `rem-${i}`, category, severity, before: lineA, after: null });
    }
  }

  for (let j = 0; j < onlyB.length; j++) {
    if (usedB.has(j)) continue;
    const lineB = onlyB[j];
    const { category, severity } = classifyHunk(null, lineB);
    hunks.push({ id: `add-${j}`, category, severity, before: null, after: lineB });
  }

  const severityOrder: Record<DiffSeverity, number> = { high: 0, medium: 1, low: 2 };
  hunks.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  return {
    baseTitle: docA.title,
    revisedTitle: docB.title,
    hunks,
    highRiskCount: hunks.filter((h) => h.severity === 'high').length,
    mediumRiskCount: hunks.filter((h) => h.severity === 'medium').length,
    unchangedCount,
  };
}
