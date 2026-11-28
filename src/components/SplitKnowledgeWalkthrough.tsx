import { useState } from 'react';
import type { SupportedLocale } from '../types/audit';
import { UI, translator } from '../i18n/ui';

const STEPS = [
  { id: 'raw', label: UI.hero.step1Label, local: UI.hero.step1Local, cloud: UI.hero.step1Cloud },
  { id: 'tokens', label: UI.hero.step2Label, local: UI.hero.step2Local, cloud: UI.hero.step2Cloud },
  { id: 'relations', label: UI.hero.step3Label, local: UI.hero.step3Local, cloud: UI.hero.step3Cloud },
  { id: 'decision', label: UI.hero.step4Label, local: UI.hero.step4Local, cloud: UI.hero.step4Cloud },
] as const;

/**
 * VB-186: Interactive 4-step Split-Knowledge walkthrough so judges can click through
 * exactly what the device holds vs what Cloud Gemini sees at each step.
 */
export function SplitKnowledgeWalkthrough({ locale }: { locale: SupportedLocale }) {
  const [stepIdx, setStepIdx] = useState(2);
  const current = STEPS[stepIdx];
  const t = translator(locale);

  return (
    <details className="mt-3 rounded-md border border-[#E2E5EA] bg-[#FFFFFF] px-3 py-2 text-[12px]">
      <summary className="cursor-pointer font-medium text-[#141518]">
        {t(UI.hero.walkthroughSummary)}
      </summary>
      <div className="mt-3 space-y-2.5" data-testid="split-knowledge-walkthrough">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Split-Knowledge steps">
          {STEPS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={idx === stepIdx}
              onClick={() => setStepIdx(idx)}
              className={`rounded border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                idx === stepIdx
                  ? 'border-[#0F766E] bg-[#0F766E] text-[#FFFFFF]'
                  : 'border-[#E2E5EA] bg-[#F8F9FA] text-[#141518] hover:border-[#0F766E]/50'
              }`}
            >
              {t(s.label)}
            </button>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded border border-[#0F766E]/30 bg-[#F0FDFA] p-2.5">
            <div className="font-mono text-[10.5px] font-semibold uppercase text-[#0F766E]">
              {t(UI.hero.walkthroughDeviceLabel)}
            </div>
            <p className="mt-1 font-mono text-[11.5px] leading-snug text-[#141518]">
              {t(current.local)}
            </p>
          </div>
          <div className="rounded border border-[#1D4ED8]/25 bg-[#EFF6FF] p-2.5">
            <div className="font-mono text-[10.5px] font-semibold uppercase text-[#1D4ED8]">
              {t(UI.hero.walkthroughCloudLabel)}
            </div>
            <p className="mt-1 font-mono text-[11.5px] leading-snug text-[#141518]">
              {t(current.cloud)}
            </p>
          </div>
        </div>
      </div>
    </details>
  );
}
