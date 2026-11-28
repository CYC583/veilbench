/**
 * VB-137: Multi-tone negotiation reply variants (Firm / Friendly / Short) sharing the exact
 * same Local Vault tokens, computed on-device with zero extra cloud RPM calls.
 */
export type EmailTone = 'firm' | 'friendly' | 'short';

export function buildMultiToneReplies(baseSanitizedEmail: string): Record<EmailTone, string> {
  const trimmed = baseSanitizedEmail.trim();
  const lines = trimmed.split('\n').map((l) => l.trim()).filter(Boolean);
  const greeting = lines[0] ?? 'Hi,';
  const signOff = lines.length >= 2 ? lines.slice(-2).join('\n') : 'Best regards,';
  const bodyLines = lines.slice(1, Math.max(1, lines.length - 2));
  const coreParagraph = bodyLines[0] ?? trimmed;

  return {
    firm: trimmed,
    friendly: `${greeting}\n\nThanks so much for sending the documents over — I'm excited to move forward once we align on a couple of quick details.\n\n${bodyLines.join('\n\n') || trimmed}\n\nHappy to jump on a 5-minute call if helpful!\n\n${signOff}`,
    short: `${greeting}\n\nQuick note before signing: ${coreParagraph}\n\nCould you send an updated copy so we can sign right away?\n\n${signOff}`,
  };
}
