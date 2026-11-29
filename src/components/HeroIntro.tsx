import { ArrowRight, Cloud, Cpu, PlayCircle } from 'lucide-react';
import type { SupportedLocale } from '../types/audit';
import { UI, translator } from '../i18n/ui';
import { SplitKnowledgeWalkthrough } from './SplitKnowledgeWalkthrough';

export interface HeroIntroProps {
  locale: SupportedLocale;
  disabled: boolean;
  onRunDemo: () => void;
  onTryOwn: () => void;
}

/**
 * A9 · First screen. Leads with the decision and the money, not with "masking": redaction is one step on
 * the route, shown with where each step runs.
 */
export function HeroIntro({ locale, disabled, onRunDemo, onTryOwn }: HeroIntroProps) {
  const t = translator(locale);
  const route = [
    { where: 'ON_DEVICE', cloud: false, text: UI.hero.routeTokenize },
    { where: 'IN_CLOUD', cloud: true, text: UI.hero.routeCloud },
    { where: 'ON_DEVICE', cloud: false, text: UI.hero.routeDecide },
  ];

  return (
    <section
      className="rounded-xl border border-[#0F766E]/20 bg-gradient-to-br from-[#FFFFFF] via-[#FAFFFE] to-[#F0FDFA]/75 px-5 py-6 shadow-[0_1px_3px_rgba(15,23,42,0.06),0_12px_32px_rgba(15,118,110,0.07)] sm:px-8 sm:py-8"
      aria-labelledby="hero-title"
    >
      <p className="inline-flex items-center rounded-full border border-[#0F766E]/25 bg-[#F0FDFA] px-3 py-1 font-mono text-[11px] font-medium leading-normal tracking-wide text-[#0F766E]">
        {t(UI.hero.eyebrow)}
      </p>
      <h1 id="hero-title" className="mt-3 max-w-[24ch] text-[30px] font-bold leading-[1.15] tracking-tight text-[#141518] sm:text-[42px]">
        {t(UI.hero.title)}
      </h1>
      <p className="mt-3 max-w-[64ch] text-[15px] leading-relaxed text-[#3B414B]">
        {t(UI.hero.lede)}
      </p>
      <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
        <button
          type="button"
          data-testid="hero-run-demo"
          disabled={disabled}
          onClick={onRunDemo}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-6 text-[15px] font-semibold leading-normal text-[#FFFFFF] shadow-[0_2px_8px_rgba(15,118,110,0.28)] transition-all hover:bg-[#0D655E] hover:shadow-[0_4px_14px_rgba(15,118,110,0.34)] active:translate-y-px disabled:opacity-50"
        >
          <PlayCircle className="h-5 w-5 shrink-0" />
          <span>{t(UI.hero.runDemo)}</span>
        </button>
        <button
          type="button"
          onClick={onTryOwn}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-5 text-[15px] font-medium leading-normal text-[#141518] transition-colors hover:border-[#0F766E]/50 hover:bg-[#F8FAFC]"
        >
          <span>{t(UI.hero.tryOwn)}</span>
          <ArrowRight className="h-4 w-4 shrink-0" />
        </button>
      </div>

      <ol className="mt-6 grid gap-2.5 md:grid-cols-3">
        {route.map((step, i) => (
          <li key={i} className="flex items-start gap-3 rounded-lg border border-[#E2E5EA] bg-[#FFFFFF]/90 px-3.5 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F1F5F9] font-mono text-[11px] font-semibold text-[#475569]">{i + 1}</span>
            <div className="min-w-0">
              <span className={`inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold uppercase leading-normal ${step.cloud ? 'text-[#1D4ED8]' : 'text-[#0F766E]'}`}>
                {step.cloud ? <Cloud className="h-3 w-3 shrink-0" /> : <Cpu className="h-3 w-3 shrink-0" />}
                <span>{step.where}</span>
              </span>
              <p className="mt-1 break-words text-[12.5px] leading-relaxed text-[#141518]">{t(step.text)}</p>
            </div>
          </li>
        ))}
      </ol>

      {/* VB-063 / VB-064: Visual Split-Knowledge preview & measured evidence strip */}
      <div className="mt-4 grid gap-2.5 rounded-lg border border-[#E2E5EA] bg-[#F8FAFC] p-3 sm:grid-cols-3" data-testid="hero-evidence-strip">
        <div className="rounded-md border border-[#E2E5EA] bg-[#FFFFFF] px-3.5 py-2.5">
          <div className="font-mono text-[12px] font-semibold leading-normal text-[#0F766E]">{t(UI.hero.evidenceZeroTitle)}</div>
          <div className="mt-0.5 text-[12px] leading-relaxed text-[#5C626E]">{t(UI.hero.evidenceZeroSub)}</div>
        </div>
        <div className="rounded-md border border-[#E2E5EA] bg-[#FFFFFF] px-3.5 py-2.5">
          <div className="font-mono text-[12px] font-semibold leading-normal text-[#0F766E]">{t(UI.hero.evidenceBenchTitle)}</div>
          <div className="mt-0.5 text-[12px] leading-relaxed text-[#5C626E]">{t(UI.hero.evidenceBenchSub)}</div>
        </div>
        <div className="rounded-md border border-[#E2E5EA] bg-[#FFFFFF] px-3.5 py-2.5">
          <div className="font-mono text-[12px] font-semibold leading-normal text-[#1D4ED8]">{t(UI.hero.evidenceMathTitle)}</div>
          <div className="mt-0.5 text-[12px] leading-relaxed text-[#5C626E]">{t(UI.hero.evidenceMathSub)}</div>
        </div>
      </div>

      {/* VB-186: Interactive 4-step Split-Knowledge walkthrough */}
      <SplitKnowledgeWalkthrough locale={locale} />

      {/* VB-069: Honest limits disclosure */}
      <details className="mt-3 rounded-md border border-[#E2E5EA] bg-[#FFFFFF] px-3 py-2 text-[12px] text-[#3B414B]">
        <summary className="cursor-pointer font-medium text-[#141518]">
          {t(UI.hero.limitsSummary)}
        </summary>
        <p className="mt-1.5 leading-relaxed text-[#5C626E]">
          {t(UI.hero.limitsBody)}
        </p>
      </details>

      <p className="mt-3 text-[12px] text-[#5C626E]">
        {t(UI.hero.disclaimer)}
      </p>
    </section>
  );
}
