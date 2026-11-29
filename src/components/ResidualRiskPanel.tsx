import { AlertCircle } from 'lucide-react';
import { scanResidualRisks, type ResidualRiskWarning } from '../core/preFlightGuard';
import type { SupportedLocale } from '../types/audit';
import type { SemanticRole } from '../types/privacy';
import { UI, translator } from '../i18n/ui';

interface ResidualRiskPanelProps {
  sanitizedPayload: string;
  locale: SupportedLocale;
  onMaskTerm?: (value: string, role: SemanticRole) => void;
  onMaskAll?: (items: Array<{ value: string; role: SemanticRole }>) => void;
}

function suggestedRole(kind: ResidualRiskWarning['kind']): SemanticRole {
  if (kind === 'possible_name') return 'PERSON_NAME';
  if (kind === 'at_symbol') return 'EMAIL';
  return 'OTHER_PII';
}

/**
 * VB-055: Displays heuristic residual-risk items still visible in the sanitized outbound payload
 * (remaining 4+ digit numbers, Title Case phrases, or @ fragments) with optional one-click masking.
 */
export function ResidualRiskPanel({ sanitizedPayload, locale, onMaskTerm, onMaskAll }: ResidualRiskPanelProps) {
  const warnings = scanResidualRisks(sanitizedPayload).slice(0, 12);
  if (warnings.length === 0) return null;
  const t = translator(locale);

  return (
    <div
      data-testid="residual-risk-panel"
      className="rounded-md border border-[#B45309]/30 bg-[#FFFBEB] p-3 text-[12px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#92400E]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{t(UI.inspector.residualTitle(warnings.length))}</span>
        </div>
        {onMaskAll && warnings.length > 0 && (
          <button
            type="button"
            data-testid="mask-all-residual-btn"
            onClick={() => onMaskAll(warnings.map((w) => ({ value: w.snippet, role: suggestedRole(w.kind) })))}
            className="rounded bg-[#92400E] px-2.5 py-1 font-mono text-[10.5px] font-semibold text-[#FFFFFF] hover:bg-[#78350F]"
          >
            {t(UI.inspector.residualMaskAll(warnings.length))}
          </button>
        )}
      </div>
      <p className="mt-1 text-[11.5px] leading-snug text-[#78350F]">
        {t(UI.inspector.residualHint)}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {warnings.map((w, idx) => (
          <span
            key={`${w.kind}-${w.snippet}-${idx}`}
            className="inline-flex items-center gap-1.5 rounded border border-[#B45309]/35 bg-[#FFFFFF] px-2 py-0.5 font-mono text-[11px] text-[#78350F]"
          >
            <span className="underline decoration-[#D97706] decoration-2 underline-offset-2">{w.snippet}</span>
            {onMaskTerm && (
              <button
                type="button"
                onClick={() => onMaskTerm(w.snippet, suggestedRole(w.kind))}
                className="rounded bg-[#92400E] px-1.5 py-0.5 text-[10px] font-medium text-[#FFFFFF] hover:bg-[#78350F]"
              >
                {t(UI.inspector.residualMaskBtn)}
              </button>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}
