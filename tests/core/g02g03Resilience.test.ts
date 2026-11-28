import { describe, expect, it } from 'vitest';
import { clampOnDeviceChars, REMOTE_CONFIG_KEYS } from '../../src/config/remoteConfig';
import { ClientRateLimiter } from '../../src/core/cloudResilience';
import { decideHybridRoute } from '../../src/core/hybridRouter';
import { SAMPLE_GOLDEN_AUDITS } from '../../src/data/sampleGoldenAudits';

describe('G02 & G03 resilience, RC hardening, and golden cache tone', () => {
  it('VB-035/VB-160/VB-087: exposes server template, version, and demo_cache_only RC keys', () => {
    expect(REMOTE_CONFIG_KEYS).toContain('use_server_prompt_template');
    expect(REMOTE_CONFIG_KEYS).toContain('template_version');
    expect(REMOTE_CONFIG_KEYS).toContain('demo_cache_only');
  });

  it('VB-034: router blocks unsanitized cloud payloads even if strictPiiBlockEnabled is false', () => {
    const decision = decideHybridRoute({
      task: 'deep_redline_audit',
      charLength: 500,
      hasImage: false,
      isOnline: true,
      nanoStatus: 'unavailable',
      userPreference: 'auto_hybrid',
      isPayloadSanitized: false,
      remoteConfig: {
        maxOnDeviceChars: 7500,
        cloudModelName: 'gemini-3.5-flash-lite',
        strictPiiBlockEnabled: false,
        configSource: 'remote',
      },
    });
    expect(decision.allowedToProceed).toBe(false);
  });

  it('VB-176: clamps abnormal Remote Config maxOnDeviceChars values', () => {
    expect(clampOnDeviceChars(-100)).toBe(7500);
    expect(clampOnDeviceChars(200)).toBe(1000);
    expect(clampOnDeviceChars(999_999)).toBe(32000);
    expect(clampOnDeviceChars(12000)).toBe(12000);
  });

  it('VB-019: cached golden contract email is firm first-person from the Contractor', () => {
    const email = SAMPLE_GOLDEN_AUDITS.sample_contract_bundle.playbook.readyToSendEmailSanitized;
    expect(email).toContain('I am reviewing');
    expect(email).not.toContain('We have reviewed');
    expect(email).toContain('[PARTY_CONTRACTOR_1]');
  });

  it('VB-043: ClientRateLimiter enforces 10 RPM window cleanly', () => {
    const limiter = new ClientRateLimiter(2, 60_000);
    expect(limiter.tryAcquire(1000).allowed).toBe(true);
    expect(limiter.tryAcquire(2000).allowed).toBe(true);
    const third = limiter.tryAcquire(3000);
    expect(third.allowed).toBe(false);
    expect(third.retryAfterMs).toBeGreaterThan(0);
    expect(limiter.tryAcquire(62_000).allowed).toBe(true);
  });
});
