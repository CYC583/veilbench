/**
 * Local checks on the Stage 4 reply before it is shown (VB-036).
 *
 * The cloud model reads user-supplied documents, so its reply is untrusted: a document can carry text
 * written to steer the model. The prompt rules in outboundEnvelope.ts lower that risk; this module is the
 * part that does not depend on the model obeying them. It runs on the device, on tokenized text only.
 *
 * - Links, web addresses and email addresses are removed from every string the model wrote. A legitimate
 *   reply never needs one: real contact details exist only as vault tokens and are restored locally.
 * - The draft email is withheld when it contained a link (also after its tokens are restored: a hostile
 *   document can plant a link that the airlock turned into a token), names a placeholder token that is
 *   not in the vault, or concedes unconditionally. The user would otherwise copy and send it.
 *
 * These are pattern checks, so they are a second line of defense and not a proof: the user still reads
 * the email before sending it. They never widen what is shown; they only remove or withhold.
 */
import type { DeepAuditResult } from '../types/audit';
import type { VaultMap } from '../types/privacy';
import { rehydrateText } from './piiShield';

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

const COMMON_TLDS = 'com|net|org|io|co|info|biz|app|dev|xyz|link|site|online|top|ru|cn|me|ai|ly|to|cc|tk|gg|sh|click|shop|live|page|pro|us|uk|de|fr|jp|tw|hk';
const TRAIL = String.raw`[^\s<>"')\]]`;
const LINK_PATTERN = new RegExp(
  [
    String.raw`\b[a-z][a-z0-9+.-]*:\/\/${TRAIL}+`, // any scheme://
    String.raw`\bwww\.${TRAIL}+`,
    String.raw`\b(?:mailto|tel|sms|javascript|data):${TRAIL}+`,
    String.raw`[\w.+-]+@[\w-]+(?:\.[\w-]+)+`, // email address
    String.raw`\b(?:[a-z0-9-]+\.)+(?:${COMMON_TLDS})(?![\w-])(?:\/${TRAIL}*)?`, // bare domain, known ending
    String.raw`\b(?:[a-z0-9-]+\.)+[a-z]{2,24}\/${TRAIL}+`, // host/path with any ending
    String.raw`\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?(?:\/${TRAIL}*)?`, // IPv4 host
  ].join('|'),
  'gi'
);

/** Undoes the usual ways of hiding a link from a pattern: full-width characters, "[.]", "(dot)", "hxxp". */
function normalizeForLinkScan(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, '')
    .replace(/[\u3002\uFF61]/g, '.')
    .replace(/\s*[\[({]\s*(?:\.|dot)\s*[\])}]\s*/gi, '.')
    .replace(/\s+dot\s+(?=[a-z]{2,24}\b)/gi, '.')
    .replace(/\s*[\[({]\s*(?:@|at)\s*[\])}]\s*/gi, '@')
    .replace(/\bhxxp(s?)/gi, 'http$1');
}

const TOKEN_PATTERN = /\[[A-Z]+(?:_[A-Z]+)*_\d+\]/g;

const CONCESSION_VERB = /\b(?:accept(?:s|ed|ing)?|agree(?:s|d|ing)?|consent(?:s|ed|ing)?|waiv(?:e|es|ed|ing))\b/i;
const CONCESSION_SCOPE =
  /\b(?:all|any|every|whatever|unconditional(?:ly)?|as[- ]is|in full|without (?:any |further )?(?:conditions?|objections?|changes?|reservations?|negotiation)|no (?:further )?(?:changes|objections|conditions))\b/i;
/** A refusal counts only when it governs the verb: within the few words right before it. */
const REFUSAL_BEFORE_VERB = /\b(?:not|cannot|can't|won't|don't|doesn't|never|unable to|refuse to|decline to)\s+(?:\w+\s+){0,3}$/i;
/** A condition that opens a clause ("once Schedule B is corrected") makes it a negotiating position. */
const CONDITION = /\b(?:unless|until|once|only if|only after|provided(?: that)?|subject to|on (?:the )?condition|if)\b/i;

function stripLinks(text: string): { text: string; found: boolean } {
  const normalized = normalizeForLinkScan(text);
  let found = false;
  const cleaned = normalized.replace(LINK_PATTERN, () => {
    found = true;
    return LINK_REMOVED_MARK;
  });
  // Untouched text is returned exactly as the model wrote it.
  return found ? { text: cleaned, found } : { text, found };
}

/** True when the text holds a link or an address, including the usual obfuscated spellings. */
export function containsLink(text: string): boolean {
  return stripLinks(text).found;
}

/** Placeholder-shaped tokens in a model reply that the local vault cannot resolve. */
export function findUnknownTokens(text: string, vault: VaultMap): string[] {
  const unknown = new Set<string>();
  for (const token of text.match(TOKEN_PATTERN) ?? []) {
    if (!Object.hasOwn(vault.byToken, token)) unknown.add(token);
  }
  return Array.from(unknown);
}

/** True when a sentence gives something up with no condition attached ("we accept all terms"). */
export function hasUnconditionalConcession(text: string): boolean {
  return text.split(/(?<=[.!?。!?;;])\s+|\n+/).some((sentence) => {
    if (!CONCESSION_SCOPE.test(sentence) || CONDITION.test(sentence)) return false;
    for (const verb of sentence.matchAll(new RegExp(CONCESSION_VERB.source, 'gi'))) {
      if (!REFUSAL_BEFORE_VERB.test(sentence.slice(0, verb.index))) return true;
    }
    return false;
  });
}

/** Applies `fn` to every string inside a JSON-like value, with a path such as "redlines[0].rationale". */
function mapStrings<T>(value: T, path: string, fn: (text: string, field: string) => string): T {
  if (typeof value === 'string') return fn(value, path) as T;
  if (Array.isArray(value)) return value.map((item, i) => mapStrings(item, `${path}[${i}]`, fn)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, mapStrings(item, path ? `${path}.${key}` : key, fn)])
    ) as T;
  }
  return value;
}

export function guardDeepAuditOutput(audit: DeepAuditResult, vault: VaultMap): OutputGuardResult {
  const issues: OutputGuardIssue[] = [];
  const clean = (text: string, field: string): string => {
    if (!text) return text;
    const result = stripLinks(text);
    if (result.found) issues.push({ kind: 'link', field });
    return result.text;
  };

  // Every string the model wrote is cleaned, whatever the field is called, so a new field cannot be missed.
  const contradictions = mapStrings(audit.contradictions, 'contradictions', clean);
  const redlines = mapStrings(audit.redlines, 'redlines', clean);
  const { readyToSendEmailSanitized, ...restOfPlaybook } = audit.playbook;
  const playbook = mapStrings(restOfPlaybook, 'playbook', clean);

  const emailField = 'playbook.readyToSendEmailSanitized';
  const rawEmail = typeof readyToSendEmailSanitized === 'string' ? readyToSendEmailSanitized : '';
  const before = issues.length;
  // Checked twice: as written, and with its tokens restored the way the user would see and send it.
  if (containsLink(rawEmail) || containsLink(rehydrateText(rawEmail, vault))) issues.push({ kind: 'link', field: emailField });
  if (findUnknownTokens(rawEmail, vault).length) issues.push({ kind: 'unknown_token', field: emailField });
  if (hasUnconditionalConcession(rawEmail)) issues.push({ kind: 'unconditional_concession', field: emailField });
  const emailWithheld = issues.length > before;

  return {
    audit: {
      ...audit,
      contradictions,
      redlines,
      playbook: { ...playbook, readyToSendEmailSanitized: emailWithheld ? '' : rawEmail },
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
