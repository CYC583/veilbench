import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hero } from '../../src/i18n/ui/hero';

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
});
