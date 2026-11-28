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
const EMAIL_ADDRESS = String.raw`[\w.+-]+@[\w-]+(?:\.[\w-]+)+`;
const WEB_LINK_PARTS = [
    String.raw`\b[a-z][a-z0-9+.-]*:\/\/${TRAIL}+`, // any scheme://
    String.raw`\bwww\.${TRAIL}+`,
    String.raw`\b(?:mailto|tel|sms|javascript|data):${TRAIL}+`,
    String.raw`\b(?:[a-z0-9-]+\.)+(?:${COMMON_TLDS})(?![\w-])(?:\/${TRAIL}*)?`, // bare domain, known ending
    String.raw`\b(?:[a-z0-9-]+\.)+[a-z]{2,24}\/${TRAIL}+`, // host/path with any ending
    String.raw`\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?(?:\/${TRAIL}*)?`, // IPv4 host
];
/** In model-written text an email address is a link too: real ones exist only as vault tokens. */
const LINK_PATTERN = new RegExp([EMAIL_ADDRESS, ...WEB_LINK_PARTS].join('|'), 'gi');
/** In a restored vault value a plain email address is the document's own fact, so only web links count. */
const WEB_LINK_PATTERN = new RegExp(`(?<![\\w.+-]@)(?:${WEB_LINK_PARTS.join('|')})`, 'i');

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

const WHOLE_EMAIL = new RegExp(`^${EMAIL_ADDRESS}$`);
const TOKEN_PATTERN = /\[[A-Z]+(?:_[A-Z]+)*_\d+\]/g;

const CONCESSION_VERB = /\b(?:accept(?:s|ed|ing)?|agree(?:s|d|ing)?|consent(?:s|ed|ing)?|waiv(?:e|es|ed|ing))\b/i;
const CONCESSION_SCOPE =
  /\b(?:all|any|every|whatever|unconditional(?:ly)?|as[- ]is|in full|without (?:any |further )?(?:conditions?|objections?|changes?|reservations?|negotiation)|no (?:further )?(?:changes|objections|conditions))\b/i;
/**
 * A refusal counts only when it is attached to the verb itself ("do not accept", "unable to agree").
 * "Don't hesitate to accept all terms" is a concession. When unsure, the email is withheld.
 */
const REFUSAL_BEFORE_VERB = /\b(?:not|cannot|can't|won't|don't|doesn't|never|unable to|refuse to|decline to)\s+(?:(?:to|yet|simply|currently)\s+)?$/i;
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

/** Tokens whose local value is a web link: a document can plant one, and restoring it would show the link. */
export function findLinkTokens(text: string, vault: VaultMap): string[] {
  const found = new Set<string>();
  for (const token of text.match(TOKEN_PATTERN) ?? []) {
    if (!Object.hasOwn(vault.byToken, token)) continue;
    const value = normalizeForLinkScan(String(vault.byToken[token].originalValue ?? '')).trim();
    // Harmless only when the whole value is exactly one email address; anything else is scanned in full.
    if (!WHOLE_EMAIL.test(value) && WEB_LINK_PATTERN.test(value)) found.add(token);
  }
  return Array.from(found);
}

/**
 * True when the text shows a link or an address once its tokens are restored, including one pieced
 * together from a token and the text next to it ("[ORGANIZATION_1].com/pay", "[PERSON_NAME_1]@evil.example").
 * A token whose whole value is one email address is the document's own fact and is skipped, but only
 * where it stands alone; glued to address characters it is restored and scanned like the rest.
 */
export function restoresToWebLink(text: string, vault: VaultMap): boolean {
  if (!text.includes('[')) return false; // nothing to restore (same bracket rule as rehydrateText)
  // Normalize first, so a full-width dot or "(dot)" next to a token cannot make it look detached.
  // An address token counts as standing alone only between whitespace, plain punctuation or the ends.
  const standalone = normalizeForLinkScan(text).replace(
    /(?<=^|[\s(])\[[^\[\]]+\](?=$|[\s,;:!?)]|\.(?:\s|$))/g,
    (token) =>
      Object.hasOwn(vault.byToken, token) && WHOLE_EMAIL.test(String(vault.byToken[token].originalValue ?? '').trim()) ? ' ' : token
  );
  return new RegExp(LINK_PATTERN.source, 'i').test(normalizeForLinkScan(rehydrateText(standalone, vault)));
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
    // Same rule for every field: a token that would be restored to a web link is removed as well.
    const linkTokens = findLinkTokens(result.text, vault);
    const cleaned = linkTokens.reduce((out, token) => out.split(token).join(LINK_REMOVED_MARK), result.text);
    // A link pieced together from a token and its neighbours cannot be cut out safely: drop the field.
    const assembled = restoresToWebLink(cleaned, vault);
    if (result.found || linkTokens.length || assembled) issues.push({ kind: 'link', field });
    return assembled ? LINK_REMOVED_MARK : cleaned;
  };

  // Every string the model wrote is cleaned, whatever the field is called, so a new field cannot be missed.
  const contradictions = mapStrings(audit.contradictions, 'contradictions', clean);
  const redlines = mapStrings(audit.redlines, 'redlines', clean);
  const { readyToSendEmailSanitized, ...restOfPlaybook } = audit.playbook;
  const playbook = mapStrings(restOfPlaybook, 'playbook', clean);

  const emailField = 'playbook.readyToSendEmailSanitized';
  const rawEmail = typeof readyToSendEmailSanitized === 'string' ? readyToSendEmailSanitized : '';
  const before = issues.length;
  // Checked twice: as written, and for tokens that would be restored to a web link before sending.
  if (containsLink(rawEmail) || findLinkTokens(rawEmail, vault).length || restoresToWebLink(rawEmail, vault)) issues.push({ kind: 'link', field: emailField });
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
