import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hero } from '../../src/i18n/ui/hero';
import { inspector } from '../../src/i18n/ui/inspector';
import { runLocalAirlock } from '../../src/core';

/**
 * Public claims must be literally true. Contract terms such as "50%" and "Net-90" are sent to the cloud
 * on purpose, so no public text may say that numbers never leave. What stays on the device is the
 * protected set: names, amounts, dates (and IDs, accounts, addresses).
 */
const read = (file: string) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

describe('public claim wording', () => {
  it('VB-018: the hero lede names what stays on the device, in both languages', () => {
    expect(hero.lede.en).toContain('Names, amounts and dates stay on this device');
    expect(hero.lede.en).not.toMatch(/names and numbers/i);
    expect(hero.lede.zh).toContain('姓名、金額和日期留在這台裝置上');
    expect(hero.lede.zh).not.toContain('姓名和數字');
  });

  it('VB-020: the video script does not claim that the cloud never sees a number', () => {
    const script = read('DEMO_VIDEO_SCRIPT.md');
    expect(script).not.toMatch(/never sees a number/i);
    expect(script).toContain('It never sees a name or a dollar amount.');
    // The on-screen note says which numbers do stay readable, so the voiceover and the screen agree.
    expect(script).toMatch(/contract terms such as 50% and Net-90 stay readable/);
  });

  it('VB-014: the Payload Inspector legend separates protected categories from structural terms', () => {
    for (const word of ['People', 'organizations', 'addresses', 'IDs', 'money amounts', 'dates', 'account numbers']) {
      expect(inspector.legendProtectedBody.en).toContain(word);
    }
    for (const word of ['人名', '組織', '地址', '證號', '金額', '日期', '帳號']) {
      expect(inspector.legendProtectedBody.zh).toContain(word);
    }
    expect(inspector.legendStructuralLabel.en).toMatch(/kept readable on purpose/);
    // The legend matches what the airlock does: amounts and dates become tokens, terms stay readable.
    const { sanitizedText } = runLocalAirlock({
      documentId: 'legend',
      rawText: 'Fee of $48,000 due November 18, 2026: 50% deposit, balance Net-90, non-compete for 36 months.',
    });
    expect(sanitizedText).not.toContain('$48,000');
    expect(sanitizedText).not.toContain('November 18, 2026');
    for (const term of ['50%', 'Net-90', '36 months']) expect(sanitizedText).toContain(term);
  });

  describe('Devpost text', () => {
    const devpost = read('DEVPOST_SUBMISSION.md');

    it('VB-002: has no leftover TODO-style lines; every open field is one [[YC-FILL: ...]] marker', () => {
      expect(devpost).not.toMatch(/\bTODO\b|\bTBD\b|\bXXX\b|\[ \]/);
      const markers = devpost.match(/\[\[YC-FILL: [^\]]+\]\]/g) ?? [];
      // Freelancer test (A8), iOS device evidence (A5), video URL. Lower this as they are filled in.
      expect(markers.length).toBeLessThanOrEqual(3);
      expect(devpost.replace(/\[\[YC-FILL: [^\]]+\]\]/g, '')).not.toContain('YC-FILL: ');
      expect(devpost).not.toMatch(/numbers never leave|names and numbers|never sees a number/i);
    });

    it('VB-005 / VB-022: testing instructions give a no-setup path and an optional Nano path that match the UI', async () => {
      const section = devpost.slice(devpost.indexOf('## Testing instructions'), devpost.indexOf('## Limitations'));
      expect(section).toMatch(/Path A: any desktop Chrome/);
      expect(section).toMatch(/Path B: Gemini Nano on the device \(optional\)/);
      const { hero: h } = await import('../../src/i18n/ui/hero');
      const { decision } = await import('../../src/i18n/ui/decision');
      const { commandBar } = await import('../../src/i18n/ui/commandBar');
      const { nanoSetup } = await import('../../src/i18n/ui/nanoSetup');
      // Every control and label the judge is told to look for exists in the UI dictionary, word for word.
      for (const label of [
        h.runDemo.en, decision.verify.en, decision.cachedDemo.en, commandBar.nanoReady.en,
        inspector.downloadPayload.en, inspector.tryLeak.en, inspector.sanitizedHashLabel.en,
        nanoSetup.cloudTitle.en.replace(':', ''),
      ]) expect(section, label).toContain(label);
      // The flags are the same three the README lists.
      const readme = read('README.md');
      for (const flag of section.match(/chrome:\/\/flags\/#[\w-]+/g) ?? []) expect(readme).toContain(flag);
      expect(section.match(/chrome:\/\/flags\/#[\w-]+/g)).toHaveLength(3);
      expect(section).toContain('veilbench-outbound-payload.txt');
    });
  });
});
