/**
 * VB-136: On-device Leak Lab — attacker re-identification resilience scorer.
 * Evaluates a sanitized outbound payload for clues an attacker could use to re-identify
 * people, companies, or amounts, returning a 0–100 Privacy Score (100 = no exposed clues).
 */
import { scanResidualRisks, type ResidualRiskWarning } from './preFlightGuard';

export interface LeakLabReport {
  privacyScore: number;
  grade: 'A' | 'B' | 'C' | 'D';
  exposedClues: ResidualRiskWarning[];
  summary: string;
}

export function evaluateLeakLab(sanitizedPayload: string): LeakLabReport {
  const exposedClues = scanResidualRisks(sanitizedPayload);
  const penalty = exposedClues.reduce((sum, w) => {
    if (w.kind === 'at_symbol') return sum + 25;
    if (w.kind === 'unmasked_number') return sum + 15;
    return sum + 10;
  }, 0);
  const privacyScore = Math.max(0, 100 - penalty);
  const grade: LeakLabReport['grade'] =
    privacyScore >= 90 ? 'A' : privacyScore >= 75 ? 'B' : privacyScore >= 55 ? 'C' : 'D';
  const summary =
    exposedClues.length === 0
      ? 'No obvious identifying clues remain in the outbound payload.'
      : `Found ${exposedClues.length} potential re-identification clue(s); review or mask before sending.`;
  return { privacyScore, grade, exposedClues, summary };
}
