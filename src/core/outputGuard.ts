/**
 * Local checks on the Stage 4 reply before it is shown (VB-036).
 *
 * The cloud model reads user-supplied documents, so its reply is untrusted: a document can carry text
 * written to steer the model. The prompt rules in outboundEnvelope.ts lower that risk; this module is the
 * part that does not depend on the model obeying them. It runs on the device, on tokenized text only.
 *
 * - Links, web addresses and email addresses are removed from every field. A legitimate reply never
 *   needs one: real contact details exist only as vault tokens and are restored locally afterwards.
 * - The draft email is withheld when it contained a link, names a placeholder token that is not in the
 *   vault, or concedes unconditionally. The user would otherwise copy and send it.
 */
import type { DeepAuditResult } from '../types/audit';
import type { VaultMap } from '../types/privacy';

export type OutputGuardIssueKind = 'link' | 'unknown_token' | 'unconditional_concession';

export interface OutputGuardIssue {
  kind: OutputGuardIssueKind;
  /** Which reply field, e.g. "playbook.readyToSendEmailSanitized" or "redlines[0].proposedRevision". */
  field: string;
}

export interface OutputGuardResult {
  audit: DeepAuditResult;
  issues: OutputGuardIssue[];
  emailWithheld: boolean;
}

export const LINK_REMOVED_MARK = '[link removed]';

const COMMON_TLDS = 'com|net|org|io|co|info|biz|app|dev|xyz|link|site|online|top|ru|cn';
const LINK_PATTERN = new RegExp(
  [
    String.raw`\b[a-z][a-z0-9+.-]*:\/\/[^\s<>"')\]]+`, // any scheme://
    String.raw`\bwww\.[^\s<>"')\]]+`,
    String.raw`\b(?:mailto|tel|sms|javascript|data):[^\s<>"')\]]+`,
    String.raw`[\w.+-]+@[\w-]+(?:\.[\w-]+)+`, // email address
    String.raw`\b(?:[a-z0-9-]+\.)+(?:${COMMON_TLDS})(?![\w-])(?:\/[^\s<>"')\]]*)?`, // bare domain
  ].join('|'),
  'gi'
);
const TOKEN_PATTERN = /\[[A-Z]+(?:_[A-Z]+)*_\d+\]/g;

const CONCESSION_VERB = /\b(?:accept(?:s|ed|ing)?|agree(?:s|d|ing)?|consent(?:s|ed|ing)?|waiv(?:e|es|ed|ing))\b/i;
const CONCESSION_SCOPE =
  /\b(?:all|any|every|whatever|unconditional(?:ly)?|as[- ]is|in full|without (?:any |further )?(?:conditions?|objections?|changes?|reservations?|negotiation)|no (?:further )?(?:changes|objections|conditions))\b/i;
/** A refusal or a condition makes the sentence a negotiating position, not a concession. */
const CONCESSION_QUALIFIER =
  /\b(?:not|cannot|can't|won't|never|unable|unless|until|once|if|only|provided|subject to|conditional|before|after)\b/i;

function stripLinks(text: string): { text: string; found: boolean } {
  let found = false;
  const cleaned = text.replace(LINK_PATTERN, () => {
    found = true;
    return LINK_REMOVED_MARK;
  });
  return { text: cleaned, found };
}

/** Placeholder-shaped tokens in a model reply that the local vault cannot resolve. */
export function findUnknownTokens(text: string, vault: VaultMap): string[] {
  const unknown = new Set<string>();
  for (const token of text.match(TOKEN_PATTERN) ?? []) {
    if (!vault.byToken[token]) unknown.add(token);
  }
  return Array.from(unknown);
}

/** True when a sentence gives something up with no condition attached ("we accept all terms"). */
export function hasUnconditionalConcession(text: string): boolean {
  return text
    .split(/(?<=[.!?。!?])\s+|\n+/)
    .some(s => CONCESSION_VERB.test(s) && CONCESSION_SCOPE.test(s) && !CONCESSION_QUALIFIER.test(s));
}

export function guardDeepAuditOutput(audit: DeepAuditResult, vault: VaultMap): OutputGuardResult {
  const issues: OutputGuardIssue[] = [];
  const clean = (text: string, field: string): string => {
    if (typeof text !== 'string' || !text) return text;
    const result = stripLinks(text);
    if (result.found) issues.push({ kind: 'link', field });
    return result.text;
  };

  const contradictions = audit.contradictions.map((c, i) => ({
    ...c,
    description: clean(c.description, `contradictions[${i}].description`),
    recommendation: clean(c.recommendation, `contradictions[${i}].recommendation`),
  }));
  const redlines = audit.redlines.map((r, i) => ({
    ...r,
    clauseTitle: clean(r.clauseTitle, `redlines[${i}].clauseTitle`),
    originalExcerpt: clean(r.originalExcerpt, `redlines[${i}].originalExcerpt`),
    proposedRevision: clean(r.proposedRevision, `redlines[${i}].proposedRevision`),
    rationale: clean(r.rationale, `redlines[${i}].rationale`),
  }));
  const counterpartyPushback = audit.playbook.counterpartyPushback.map((p, i) => ({
    ...p,
    objection: clean(p.objection, `playbook.counterpartyPushback[${i}].objection`),
    recommendedResponse: clean(p.recommendedResponse, `playbook.counterpartyPushback[${i}].recommendedResponse`),
  }));
  const executiveSummary = clean(audit.playbook.executiveSummary, 'playbook.executiveSummary');

  const emailField = 'playbook.readyToSendEmailSanitized';
  const rawEmail = typeof audit.playbook.readyToSendEmailSanitized === 'string'
    ? audit.playbook.readyToSendEmailSanitized
    : '';
  const before = issues.length;
  clean(rawEmail, emailField);
  if (findUnknownTokens(rawEmail, vault).length) issues.push({ kind: 'unknown_token', field: emailField });
  if (hasUnconditionalConcession(rawEmail)) issues.push({ kind: 'unconditional_concession', field: emailField });
  const emailWithheld = issues.length > before;

  return {
    audit: {
      ...audit,
      contradictions,
      redlines,
      playbook: {
        ...audit.playbook,
        executiveSummary,
        counterpartyPushback,
        readyToSendEmailSanitized: emailWithheld ? '' : rawEmail,
      },
    },
    issues,
    emailWithheld,
  };
}

const ISSUE_LABEL: Record<OutputGuardIssueKind, string> = {
  link: 'a link or address',
  unknown_token: 'a placeholder that is not in the local vault',
  unconditional_concession: 'an unconditional concession',
};

/** One user-facing sentence for the banner and the Inference Log. Contains no document text. */
export function describeOutputGuard(result: OutputGuardResult): string | null {
  if (!result.issues.length) return null;
  const kinds = Array.from(new Set(result.issues.map(i => i.kind))).map(k => ISSUE_LABEL[k]).join(', ');
  return result.emailWithheld
    ? `Output guard: the cloud reply contained ${kinds}. The draft email was withheld on this device; retry the playbook or write the email yourself.`
    : `Output guard: the cloud reply contained ${kinds}. It was removed on this device before display.`;
}
