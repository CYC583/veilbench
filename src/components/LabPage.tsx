import { useMemo, useState } from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { assertPayloadZeroLeak, runLocalAirlock, scanResidualRisks } from '../core';

const SAMPLE_PROBES: Array<{ label: string; text: string }> = [
  {
    label: 'Zero-width & Unicode name',
    text: 'Contractor: Elena\u200b Rostova\nContact: José García (https://github.com/elena-rostova/msa)',
  },
  {
    label: 'European & word amounts',
    text: 'Total contract price: forty-eight thousand dollars (€48.000,00) due 18 November 2026.',
  },
  {
    label: 'Chinese contract (繁中)',
    text: '甲方：北辰創投股份有限公司\n乙方：林小雨\n總報酬：新臺幣480,000元，請陳小明於民國115年4月15日前確認。',
  },
];

/**
 * VB-140: Interactive "Try to break me" detector playground.
 * Runs 100% locally in browser memory — zero cloud calls.
 */
export function LabPage() {
  const [input, setInput] = useState(SAMPLE_PROBES[0].text);
  const [issueDraft, setIssueDraft] = useState<string | null>(null);

  const result = useMemo(() => {
    const airlock = runLocalAirlock({ documentId: 'lab', rawText: input });
    const preFlight = assertPayloadZeroLeak(airlock.sanitizedText, airlock.vault);
    const residual = scanResidualRisks(airlock.sanitizedText);
    return { airlock, preFlight, residual };
  }, [input]);

  const handleReportMiss = () => {
    const template = [
      '### VeilBench Detector Miss Report (synthetic example only — no real PII)',
      '- **Category:** (name / amount / date / address / ID / URL)',
      '- **Synthetic sample (replace real values first):** `<synthetic example>`',
      `- **Masked count:** ${result.airlock.stats.totalDetected}`,
      `- **Residual warnings:** ${result.residual.length}`,
    ].join('\n');
    setIssueDraft(template);
  };

  return (
    <section className="mx-auto max-w-4xl space-y-4 p-6" data-testid="try-to-break-lab">
      <div>
        <h1 className="text-[20px] font-semibold text-[#141518]">Try to Break Me — Local Privacy Airlock Lab</h1>
        <p className="mt-1 text-[13px] text-[#5C626E]">
          Paste synthetic text below to test VeilBench&apos;s deterministic shield, Layer 3 circuit breaker, and residual risk scanner. Everything runs locally in your browser.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {SAMPLE_PROBES.map((probe) => (
          <button
            key={probe.label}
            type="button"
            onClick={() => setInput(probe.text)}
            className="rounded-md border border-[#E2E5EA] bg-[#FFFFFF] px-3 py-1.5 text-[12px] font-medium text-[#141518] hover:border-[#0F766E]"
          >
            {probe.label}
          </button>
        ))}
      </div>

      <textarea
        value={input}
        onChange={(e) => setInput(e.target.value)}
        rows={5}
        aria-label="Synthetic test text"
        className="w-full rounded-md border border-[#E2E5EA] bg-[#FFFFFF] p-3 font-mono text-[12.5px] text-[#141518]"
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-md border border-[#E2E5EA] bg-[#F8F9FA] p-3.5">
          <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] font-semibold uppercase text-[#141518]">
            <span>Sanitized Output</span>
            <span>{result.airlock.stats.totalDetected} masked</span>
          </div>
          <pre className="whitespace-pre-wrap font-mono text-[12px] text-[#141518]">{result.airlock.sanitizedText}</pre>
        </div>

        <div className="space-y-2 rounded-md border border-[#E2E5EA] bg-[#FFFFFF] p-3.5">
          <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase">
            {result.preFlight.passed ? (
              <>
                <ShieldCheck className="h-4 w-4 text-[#0F766E]" />
                <span className="text-[#0F766E]">Layer 3: Passed</span>
              </>
            ) : (
              <>
                <ShieldAlert className="h-4 w-4 text-[#BE123C]" />
                <span className="text-[#BE123C]">Layer 3: Blocked ({result.preFlight.leaks.length})</span>
              </>
            )}
          </div>
          <div className="text-[12px] text-[#5C626E]">
            Residual risk warnings: <strong>{result.residual.length}</strong>
          </div>
          {result.residual.length > 0 && (
            <ul className="list-disc pl-4 font-mono text-[11px] text-[#92400E]">
              {result.residual.map((w, i) => (
                <li key={i}>{w.snippet} ({w.kind})</li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={handleReportMiss}
            className="mt-2 rounded-md border border-[#0F766E]/40 px-3 py-1.5 text-[12px] font-medium text-[#0F766E] hover:bg-[#F0FDFA]"
          >
            Report a miss (generate local template)
          </button>
        </div>
      </div>

      {issueDraft && (
        <div className="rounded-md border border-[#E2E5EA] bg-[#F8F9FA] p-3">
          <div className="mb-1 font-mono text-[11px] font-semibold text-[#141518]">Local Issue Template (not sent automatically)</div>
          <pre className="whitespace-pre-wrap font-mono text-[11.5px] text-[#141518]">{issueDraft}</pre>
        </div>
      )}
    </section>
  );
}
