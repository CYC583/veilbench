import { useEffect, useMemo, useState } from 'react';
import { Check, Cloud, Copy, Cpu, Database, Flame, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import type { DecisionCard as DecisionCardModel } from '../core/decisionCard';
import { scanClauseRiskHeatmap } from '../core/clauseHeatmap';
import { buildMultiToneReplies, type EmailTone } from '../core/emailVariants';
import { pctBucket } from '../core/relationalHints';
import { UI, translator } from '../i18n/ui';
import type { AppCheckUiStatus } from '../config/firebase';
import type { ResultOriginBadge } from '../types/hybrid';
import type { DeepAuditResult, SupportedLocale, TriageResult, WorkbenchDocument } from '../types/audit';
import type { ParallelRunState } from '../state/useWorkbenchStore';

export interface DecisionCardProps {
  card: DecisionCardModel | null;
  documents?: WorkbenchDocument[];
  triage: TriageResult | null;
  deepAudit: DeepAuditResult | null;
  parallelRun: ParallelRunState | null;
  triageRunning: boolean;
  deepRunning: boolean;
  isBusy: boolean;
  appCheckStatus?: AppCheckUiStatus;
  locale: SupportedLocale;
  rehydrateLocal: (sanitized: string) => string;
  onRunDecision: () => void;
  onVerify: () => void;
}

const VERDICT = {
  fix_first: {
    en: "Don't sign yet — fix first", zh: '先別簽：先談再簽',
    tone: 'border-[#B45309]/40 bg-[#FFFBEB] text-[#92400E]',
  },
  walk_away: {
    en: 'Walk away', zh: '建議不要簽',
    tone: 'border-[#BE123C]/40 bg-[#FFF1F2] text-[#9F1239]',
  },
  sign: {
    en: 'OK to sign', zh: '可以簽',
    tone: 'border-[#0F766E]/40 bg-[#F0FDFA] text-[#0F766E]',
  },
} as const;

const RULE = {
  fix_any_issue: {
    en: 'Rule (on-device): any high- or medium-severity finding, or a money gap, must be fixed before signing.',
    zh: '規則（裝置端）：只要有高／中風險項目或金額落差，就先修改再簽。',
  },
  walk_away_large_gap: {
    en: 'Rule (on-device): a money gap of 30% or more of the larger amount means walk away.',
    zh: '規則（裝置端）：金額落差達較大金額的 30% 以上，建議不要簽。',
  },
  walk_away_many_high: {
    en: 'Rule (on-device): 3 or more high-severity conflicts between the documents means walk away.',
    zh: '規則（裝置端）：文件之間有 3 項以上高風險矛盾，建議不要簽。',
  },
  sign_no_issue: {
    en: 'Rule (on-device): no high- or medium-severity finding and no money gap.',
    zh: '規則（裝置端）：沒有高／中風險項目，也沒有金額落差。',
  },
} as const;

const dot = { high: 'bg-[#BE123C]', medium: 'bg-[#B45309]', low: 'bg-[#5C626E]' } as const;

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`;
}

/** A2 timer row: ticks while running, freezes at the measured wall-clock time. */
function TimerRow(props: {
  icon: 'device' | 'cloud';
  label: string;
  ms: number | null;
  running: boolean;
  startedAt: number | null;
  source: string | null;
  waitingLabel: string;
  replayedLabel: string;
}) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!props.running) return;
    const id = window.setInterval(() => setNow(performance.now()), 100);
    return () => window.clearInterval(id);
  }, [props.running]);
  const isCached = props.source === 'CACHED';
  const value = isCached
    ? props.replayedLabel
    : props.ms !== null
      ? seconds(props.ms)
      : props.running && props.startedAt !== null ? seconds(Math.max(0, now - props.startedAt)) : '—';
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <span className="inline-flex min-w-0 items-center gap-1.5 text-[12.5px] text-[#141518]">
        {isCached
          ? <Database className="h-3.5 w-3.5 shrink-0 text-[#B45309]" />
          : (props.source ? props.source !== 'IN_CLOUD' : props.icon === 'device')
            ? <Cpu className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
            : <Cloud className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />}
        <span className="truncate">{props.label}</span>
      </span>
      <span className="shrink-0 font-mono text-[12px] tabular-nums text-[#141518]">
        {value}
        <span className="ml-2 text-[10.5px] uppercase text-[#5C626E]">
          {props.ms !== null || isCached ? props.source ?? '' : props.running ? props.waitingLabel : ''}
        </span>
      </span>
    </div>
  );
}

/**
 * A1 · The pre-signature decision. First thing a user (and a judge) sees after the run:
 * verdict, exact money gap computed on-device, clauses to fix, the email, and a way to verify.
 */
export function DecisionCard(props: DecisionCardProps) {
  const t = translator(props.locale);
  const [copied, setCopied] = useState(false);
  const [emailTone, setEmailTone] = useState<EmailTone>('firm');
  const { card, deepAudit, parallelRun } = props;
  const running = props.triageRunning || props.deepRunning;

  const heatmapSpans = useMemo(() => {
    const rawCombined = (props.documents ?? []).map((d) => d.rawText).join('\n');
    if (!rawCombined) return [];
    const seen = new Set<string>();
    return scanClauseRiskHeatmap(rawCombined).filter((s) => {
      const k = `${s.category}:${s.matchedText.toLowerCase()}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [props.documents]);

  const safetyScore = useMemo(() => {
    const highHeat = heatmapSpans.filter((s) => s.severity === 'high').length;
    const medHeat = heatmapSpans.filter((s) => s.severity === 'medium').length;
    const highClauses = card?.clausesToFix.filter((c) => c.severity === 'high').length ?? 0;
    const gapPenalty = card?.gap ? Math.min(25, Math.round(card.gap.pct * 1.4)) : 0;
    return Math.max(12, Math.min(98, 100 - highHeat * 18 - medHeat * 10 - highClauses * 8 - gapPenalty));
  }, [card, heatmapSpans]);

  if (!card && !running) {
    return (
      <section
        data-testid="decision-cta"
        className="flex flex-col gap-3 rounded-md border border-[#0F766E]/30 bg-[#FFFFFF] p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div>
          <p className="text-[15px] font-semibold text-[#141518]">
            {t(UI.decision.ctaTitle)}
          </p>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#5C626E]">
            {t(UI.decision.ctaBody)}
          </p>
        </div>
        <button
          type="button"
          data-testid="run-decision"
          disabled={props.isBusy}
          onClick={props.onRunDecision}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-md bg-[#0F766E] px-4 text-[13.5px] font-medium text-[#FFFFFF] active:translate-y-px disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" />
          {t(UI.decision.ctaButton)}
        </button>
      </section>
    );
  }

  const verdict = card ? VERDICT[card.verdict] : null;
  const baseEmail = deepAudit?.playbook.readyToSendEmailSanitized
    ? props.rehydrateLocal(deepAudit.playbook.readyToSendEmailSanitized)
    : '';
  const toneReplies = baseEmail ? buildMultiToneReplies(baseEmail) : null;
  const email = toneReplies ? toneReplies[emailTone] : '';
  const isCached = Boolean(deepAudit?.cachedParts?.length);
  const gap = card?.gap ?? null;

  const originBadge: ResultOriginBadge | null = isCached
    ? 'cached_sample'
    : deepAudit?.inferenceSource === 'IN_CLOUD' || props.triage?.inferenceSource === 'IN_CLOUD'
      ? 'cloud'
      : deepAudit?.inferenceSource === 'ON_DEVICE' || props.triage?.inferenceSource === 'ON_DEVICE'
        ? 'on_device'
        : card
          ? 'local_rules'
          : null;

  const originMeta: Record<ResultOriginBadge, { msg: typeof UI.decision.originCloud; tone: string }> = {
    cloud: { msg: UI.decision.originCloud, tone: 'border-[#1D4ED8]/30 bg-[#EFF6FF] text-[#1D4ED8]' },
    on_device: { msg: UI.decision.originOnDevice, tone: 'border-[#0F766E]/30 bg-[#F0FDFA] text-[#0F766E]' },
    local_rules: { msg: UI.decision.originLocalRules, tone: 'border-[#475569]/30 bg-[#F1F5F9] text-[#475569]' },
    cached_sample: { msg: UI.decision.originCachedSample, tone: 'border-[#B45309]/40 bg-[#FFFBEB] text-[#92400E]' },
  };

  const copyEmail = async () => {
    if (!email) return;
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      data-testid="decision-card"
      aria-live="polite"
      className="overflow-hidden rounded-md border border-[#E2E5EA] bg-[#FFFFFF]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E5EA] px-4 py-2.5">
        <span className="font-mono text-[11px] uppercase tracking-wide text-[#5C626E]">
          {t(UI.decision.beforeYouSign)}
        </span>
        <span className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] uppercase text-[#5C626E]">
          <span>
            {card?.basis === 'deep_audit'
              ? t(UI.decision.basisFinal)
              : props.deepRunning
                ? t(UI.decision.basisDeepRunning)
                : t(UI.decision.firstVerdict)}
          </span>
          {originBadge && (
            <span
              data-testid="decision-origin-badge"
              className={`rounded-sm border px-1.5 py-0.5 font-semibold ${originMeta[originBadge].tone}`}
            >
              {t(originMeta[originBadge].msg)}
            </span>
          )}
        </span>
      </div>

      {props.appCheckStatus === 'failed' && (
        <div
          data-testid="cloud-degraded-notice"
          className="border-b border-[#E2E5EA] bg-[#F8F9FA] px-4 py-2 text-[12px] text-[#475569]"
        >
          {t(UI.decision.cloudUnavailableLocal)}
        </div>
      )}

      <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          {verdict && card ? (
            <div>
              <p
                data-testid="decision-verdict"
                className={`inline-flex rounded-md border px-3 py-1.5 text-[19px] font-semibold leading-tight sm:text-[22px] ${verdict.tone}`}
              >
                {t(verdict)}
              </p>
              <p className="mt-2 text-[12px] leading-relaxed text-[#5C626E]">
                {t(RULE[card.rule])}
              </p>
            </div>
          ) : (
            <p className="text-[15px] text-[#5C626E]">
              {t(UI.decision.workingOnVerdict)}
            </p>
          )}

          {gap ? (
            <div data-testid="decision-gap" className="rounded-md border border-[#E2E5EA] bg-[#F8F9FA] px-3.5 py-3">
              <p className="text-[12px] text-[#5C626E]">
                {t(UI.decision.moneyDisagree)}
              </p>
              <p className="mt-0.5 font-mono text-[26px] font-semibold leading-tight tabular-nums text-[#141518]">
                {gap.amountText}
                <span className="ml-2 text-[15px] font-normal text-[#5C626E]">({gap.pct.toFixed(1)}%)</span>
              </p>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[#5C626E]">
                {props.rehydrateLocal(gap.a)} vs {props.rehydrateLocal(gap.b)} ·{' '}
                {t(UI.decision.gapExplain(gap.a, gap.diff > 0 ? '>' : '<', gap.b, pctBucket(gap.pct)))}
              </p>
            </div>
          ) : props.deepRunning ? (
            <p className="text-[12.5px] text-[#5C626E]">
              {t(UI.decision.gapPending)}
            </p>
          ) : null}

          {heatmapSpans.length > 0 && (
            <div
              data-testid="clause-risk-heatmap"
              className="rounded-md border border-[#E2E5EA] bg-[#F8F9FA] p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#141518]">
                  <Flame className="h-3.5 w-3.5 text-[#BE123C]" />
                  <span>{t(UI.decision.safetyScoreLabel)}</span>
                </span>
                <span
                  data-testid="safety-score-value"
                  className={`font-mono text-[13px] font-bold tabular-nums ${
                    safetyScore < 45 ? 'text-[#BE123C]' : safetyScore < 75 ? 'text-[#B45309]' : 'text-[#0F766E]'
                  }`}
                >
                  {safetyScore} / 100
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E2E5EA]">
                <div
                  className={`h-full rounded-full transition-all ${
                    safetyScore < 45 ? 'bg-[#BE123C]' : safetyScore < 75 ? 'bg-[#D97706]' : 'bg-[#0F766E]'
                  }`}
                  style={{ width: `${safetyScore}%` }}
                />
              </div>
              <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-[#5C626E]">
                {t(UI.decision.heatmapTitle)}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {heatmapSpans.slice(0, 6).map((span) => (
                  <span
                    key={span.id}
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10.5px] font-medium ${
                      span.severity === 'high'
                        ? 'border border-[#BE123C]/30 bg-[#FFF1F2] text-[#9F1239]'
                        : 'border border-[#B45309]/30 bg-[#FFFBEB] text-[#92400E]'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot[span.severity]}`} aria-hidden />
                    <span className="leading-normal">{t({ en: span.label, zh: span.labelZh })}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {card && card.clausesToFix.length > 0 && (
            <div>
              <p className="text-[12px] font-medium text-[#141518]">
                {card.basis === 'deep_audit'
                  ? t(UI.decision.clausesToFix(card.clausesToFix.length))
                  : t(UI.decision.risksFlagged(card.clausesToFix.length))}
              </p>
              <ul className="mt-1.5 space-y-1">
                {card.clausesToFix.slice(0, 4).map((c, i) => (
                  <li key={`${c.title}-${i}`} className="flex items-start gap-2 text-[13px] leading-snug text-[#141518]">
                    <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${dot[c.severity]}`} aria-hidden />
                    <span className="min-w-0 break-words">{props.rehydrateLocal(c.title)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="min-w-0 space-y-3">
          {parallelRun && (
            <div className="rounded-md border border-[#E2E5EA] px-3 py-1.5" data-testid="parallel-timers">
              <TimerRow
                icon="device"
                label={t(UI.decision.timerFirstVerdict)}
                ms={parallelRun.triageMs}
                running={props.triageRunning}
                startedAt={parallelRun.startedAt}
                source={parallelRun.triageSource}
                waitingLabel={t(UI.decision.timerRunning)}
                replayedLabel={t(UI.decision.replayed)}
              />
              <TimerRow
                icon="cloud"
                label={t(UI.decision.timerCloud)}
                ms={parallelRun.deepMs}
                running={props.deepRunning}
                startedAt={parallelRun.startedAt}
                source={parallelRun.deepSource}
                waitingLabel={t(UI.decision.timerRunning)}
                replayedLabel={t(UI.decision.replayed)}
              />
            </div>
          )}

          {email ? (
            <div className="rounded-md border border-[#E2E5EA]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E5EA] px-3 py-1.5">
                <p className="text-[12px] font-medium text-[#141518]">
                  {t(UI.decision.emailTitle)}
                </p>
                <div className="inline-flex rounded border border-[#E2E5EA] bg-[#F8F9FA] p-0.5 text-[11px]" role="group">
                  {(['firm', 'friendly', 'short'] as const).map((tone) => (
                    <button
                      key={tone}
                      type="button"
                      data-testid={`email-tone-${tone}`}
                      onClick={() => setEmailTone(tone)}
                      className={`rounded px-2 py-0.5 font-medium transition-colors ${
                        emailTone === tone
                          ? 'bg-[#0F766E] text-white'
                          : 'text-[#5C626E] hover:text-[#141518]'
                      }`}
                    >
                      {tone === 'firm'
                        ? t(UI.decision.toneFirm)
                        : tone === 'friendly'
                          ? t(UI.decision.toneFriendly)
                          : t(UI.decision.toneShort)}
                    </button>
                  ))}
                </div>
              </div>
              <p className="max-h-[132px] overflow-y-auto whitespace-pre-wrap px-3 py-2 text-[12.5px] leading-relaxed text-[#141518]">
                {email}
              </p>
              <div className="flex flex-wrap gap-2 border-t border-[#E2E5EA] px-3 py-2">
                <button
                  type="button"
                  onClick={() => void copyEmail()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#E2E5EA] px-3 text-[12.5px] font-medium text-[#141518] sm:min-h-[32px]"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-[#0F766E]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? t(UI.decision.copied) : t(UI.decision.copy)}
                </button>
                <a
                  href={`mailto:?subject=${encodeURIComponent('Contract review before signing')}&body=${encodeURIComponent(email)}`}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#E2E5EA] px-3 text-[12.5px] font-medium text-[#141518] sm:min-h-[32px]"
                >
                  <Mail className="h-3.5 w-3.5" />
                  {t(UI.decision.openInMail)}
                </a>
              </div>
            </div>
          ) : null}

          <button
            type="button"
            data-testid="decision-verify"
            onClick={props.onVerify}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-[#0F766E]/40 bg-[#F0FDFA] px-3 text-[13px] font-medium text-[#0F766E] sm:min-h-[36px]"
          >
            <ShieldCheck className="h-4 w-4" />
            {t(UI.decision.verify)}
          </button>
        </div>
      </div>
    </section>
  );
}
