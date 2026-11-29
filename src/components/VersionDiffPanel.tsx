import { ChevronDown, ChevronUp, GitCompareArrows } from 'lucide-react';
import { useMemo, useState } from 'react';
import { computeLocalVersionDiff, type DiffRiskCategory, type DiffSeverity } from '../core/versionDiff';
import type { SupportedLocale, WorkbenchDocument } from '../types/audit';
import { UI, translator } from '../i18n/ui';

interface VersionDiffPanelProps {
  documents: WorkbenchDocument[];
  locale: SupportedLocale;
}

const categoryKey: Record<DiffRiskCategory, keyof typeof UI.versionDiff> = {
  payment_terms: 'catPayment',
  ip_ownership: 'catIp',
  liability_noncompete: 'catLiability',
  fee_or_date: 'catFeeDate',
  general_change: 'catGeneral',
};

const severityKey: Record<DiffSeverity, keyof typeof UI.versionDiff> = {
  high: 'sevHigh',
  medium: 'sevMedium',
  low: 'sevLow',
};

export function VersionDiffPanel({ documents, locale }: VersionDiffPanelProps) {
  const diff = useMemo(() => {
    if (documents.length < 2) return null;
    return computeLocalVersionDiff(documents[0], documents[1]);
  }, [documents]);
  const [expanded, setExpanded] = useState(() => (diff?.highRiskCount ?? 0) > 0);

  if (!diff || diff.hunks.length === 0) return null;
  const t = translator(locale);
  const visibleHunks = diff.hunks.slice(0, 8);

  return (
    <section
      data-testid="version-diff-panel"
      className="rounded-lg border border-[#E2E5EA] bg-[#FFFFFF] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <GitCompareArrows className="h-4 w-4 text-[#0F766E]" />
            <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-[#141518]">
              {t(UI.versionDiff.title)}
            </h2>
            <span className="rounded bg-[#F0FDFA] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0F766E]">
              {t(UI.versionDiff.badgeLocal)}
            </span>
          </div>
          <p className="mt-1 text-[12px] text-[#5C626E]">
            {t(UI.versionDiff.summary(diff.highRiskCount, diff.hunks.length, diff.baseTitle, diff.revisedTitle))}
          </p>
        </div>
        <button
          type="button"
          data-testid="toggle-version-diff-btn"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 rounded-md border border-[#E2E5EA] bg-[#F8F9FA] px-3 py-1.5 text-[12px] font-medium text-[#141518] hover:bg-[#F1F3F5]"
        >
          <span>{expanded ? t(UI.versionDiff.toggleHide) : t(UI.versionDiff.toggleShow)}</span>
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {expanded && (
        <div className="mt-3 space-y-2.5 border-t border-[#E2E5EA] pt-3">
          {visibleHunks.map((hunk) => (
            <div
              key={hunk.id}
              className={`rounded-md border p-3 text-[12px] ${
                hunk.severity === 'high'
                  ? 'border-[#BE123C]/25 bg-[#FFF1F2]/40'
                  : hunk.severity === 'medium'
                    ? 'border-[#B45309]/25 bg-[#FFFBEB]/60'
                    : 'border-[#E2E5EA] bg-[#F8F9FA]'
              }`}
            >
              <div className="mb-1.5 flex items-center gap-2 font-mono text-[10.5px] font-semibold">
                <span
                  className={`rounded px-1.5 py-0.5 ${
                    hunk.severity === 'high'
                      ? 'bg-[#BE123C] text-white'
                      : hunk.severity === 'medium'
                        ? 'bg-[#B45309] text-white'
                        : 'bg-[#5C626E] text-white'
                  }`}
                >
                  {t(UI.versionDiff[severityKey[hunk.severity]] as { en: string; zh: string })}
                </span>
                <span className="text-[#141518]">
                  {t(UI.versionDiff[categoryKey[hunk.category]] as { en: string; zh: string })}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {hunk.before && (
                  <div className="rounded border border-[#BE123C]/20 bg-[#FFFFFF] p-2">
                    <div className="mb-0.5 font-mono text-[10px] uppercase text-[#BE123C]">
                      − {t(UI.versionDiff.beforeLabel)}
                    </div>
                    <p className="font-mono text-[11.5px] leading-snug text-[#141518]">{hunk.before}</p>
                  </div>
                )}
                {hunk.after && (
                  <div className="rounded border border-[#0F766E]/25 bg-[#FFFFFF] p-2">
                    <div className="mb-0.5 font-mono text-[10px] uppercase text-[#0F766E]">
                      + {t(UI.versionDiff.afterLabel)}
                    </div>
                    <p className="font-mono text-[11.5px] leading-snug text-[#141518]">{hunk.after}</p>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
