/**
 * VB-138: On-device clause risk heatmap scanner.
 * Highlights high-risk contract patterns directly on the original text with zero cloud calls.
 */
export interface ClauseRiskSpan {
  id: string;
  category: 'unlimited_liability' | 'broad_ip' | 'non_compete' | 'slow_payment' | 'auto_renewal';
  severity: 'high' | 'medium';
  label: string;
  start: number;
  end: number;
  matchedText: string;
}

const RISK_PATTERNS: Array<{
  category: ClauseRiskSpan['category'];
  severity: ClauseRiskSpan['severity'];
  label: string;
  pattern: RegExp;
}> = [
  {
    category: 'unlimited_liability',
    severity: 'high',
    label: 'Unlimited personal liability',
    pattern: /\b(?:unlimited\s+(?:personal\s+)?liability|indemnify\s+without\s+cap|無上限賠償|無限責任)\b/gi,
  },
  {
    category: 'broad_ip',
    severity: 'high',
    label: 'Broad / pre-existing IP assignment',
    pattern: /\b(?:pre-?existing\s+(?:intellectual\s+property|IP|tools)|all\s+prior\s+inventions|既有智慧財產權)\b/gi,
  },
  {
    category: 'non_compete',
    severity: 'high',
    label: 'Long non-compete restriction',
    pattern: /\b(?:\d{2,}\s*[- ]?months?\s+non-?compete|non-?compete\s+(?:for\s+)?(?:24|36|48)\s+months?|競業禁止)\b/gi,
  },
  {
    category: 'slow_payment',
    severity: 'medium',
    label: 'Slow payment window (Net-60/90)',
    pattern: /\b(?:Net[- ]?(?:60|90|120)|100%\s+payable\s+Net[- ]?90)\b/gi,
  },
  {
    category: 'auto_renewal',
    severity: 'medium',
    label: 'Auto-renewal lock-in',
    pattern: /\b(?:automatically\s+renew(?:s|ed)?|auto-?renewal|自動續約)\b/gi,
  },
];

export function scanClauseRiskHeatmap(text: string): ClauseRiskSpan[] {
  const spans: ClauseRiskSpan[] = [];
  let idx = 0;
  for (const rule of RISK_PATTERNS) {
    for (const m of text.matchAll(rule.pattern)) {
      if (m.index === undefined) continue;
      spans.push({
        id: `heat_${++idx}`,
        category: rule.category,
        severity: rule.severity,
        label: rule.label,
        start: m.index,
        end: m.index + m[0].length,
        matchedText: m[0],
      });
    }
  }
  return spans.sort((a, b) => a.start - b.start);
}
