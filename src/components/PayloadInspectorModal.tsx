import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Fingerprint,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useRef, useState, useSyncExternalStore } from 'react';
import { useDialogA11y } from './useDialogA11y';
import { ResidualRiskPanel } from './ResidualRiskPanel';
import { getEgressEntries, subscribeEgress, type EgressEntry } from '../services/egressLedger';
import type { PreFlightAssertion, SemanticRole, VaultMap, ZeroLeakProof } from '../types/privacy';
import type { SupportedLocale, WorkbenchDocument } from '../types/audit';
import {
  DEEP_AUDIT_TASK_ANALYSIS,
  DEEP_AUDIT_TASK_PLAYBOOK,
  assertPayloadZeroLeak,
  redactWithVault,
} from '../core';
import { localizeRuntimeMessage } from '../i18n/runtimeMessages';
import { UI, translator } from '../i18n/ui';

/** Contract terms that stay readable in the outbound text (they are not in a protected category). */
const STRUCTURAL_TERM_EXAMPLES = ['50%', 'Net-90', '36 months'];

interface PayloadInspectorModalProps {
  isOpen: boolean;
  documents: WorkbenchDocument[];
  combinedSanitizedPayload: string;
  /** Used to show titles exactly as tokenized in the outbound envelope (file names can embed IDs). */
  vault: VaultMap;
  preFlight: PreFlightAssertion | null;
  zeroLeakProof: ZeroLeakProof | null;
  isBusy: boolean;
  locale: SupportedLocale;
  onClose: () => void;
  onApproveAndEscalate: () => void;
  /** Q-2: un-redacts one token so the user can watch Layer 3 block the escalation live. */
  onTryLeak?: () => void;
  onRestoreRedactions?: () => void;
  onMaskTerm?: (value: string, role: SemanticRole) => void;
  onMaskAll?: (items: Array<{ value: string; role: SemanticRole }>) => void;
}

export function PayloadInspectorModal({
  isOpen,
  documents,
  combinedSanitizedPayload,
  vault,
  preFlight,
  zeroLeakProof,
  isBusy,
  locale,
  onClose,
  onApproveAndEscalate,
  onTryLeak,
  onRestoreRedactions,
  onMaskTerm,
  onMaskAll,
}: PayloadInspectorModalProps) {
  // Hooks must run before the early return below.
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [showRawHash, setShowRawHash] = useState(false);
  const [simulatedAssertion, setSimulatedAssertion] = useState<PreFlightAssertion | null>(null);
  const ledger = useSyncExternalStore(subscribeEgress, getEgressEntries, getEgressEntries);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  useDialogA11y(dialogRef, isOpen, onClose);
  if (!isOpen) return null;

  const t = translator(locale);
  const activePreFlight = simulatedAssertion ?? preFlight;
  const passed = Boolean(activePreFlight?.passed);
  const redactedImages = documents.filter((d) => Boolean(d.redactedImageDataUrl));

  const runSimulatedAttack = (injectedSnippet: string) => {
    const poisoned = `${combinedSanitizedPayload}\n${injectedSnippet}`;
    setSimulatedAssertion(assertPayloadZeroLeak(poisoned, vault));
    scrollBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141518]/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={t(UI.inspector.dialogAria)}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-[#E2E5EA] bg-[#FFFFFF] outline-none"
      >
        <div className="flex items-center justify-between border-b border-[#E2E5EA] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Fingerprint className="h-5 w-5 text-[#0F766E]" />
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[#141518]">
                {t(UI.inspector.title)}
              </h2>
              <p className="text-[12px] text-[#5C626E]">
                {t(UI.inspector.subtitle)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(UI.inspector.closeAria)}
            className="rounded-md p-1.5 text-[#5C626E] hover:bg-[#F1F3F5] hover:text-[#141518]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div ref={scrollBodyRef} className="flex-1 space-y-4 overflow-y-auto p-5">
          <div
            className={`rounded-md border p-3.5 ${
              passed
                ? 'border-[#0F766E]/30 bg-[#F0FDFA]'
                : 'border-[#BE123C]/35 bg-[#FFF1F2]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {passed ? (
                  <CheckCircle2 className="h-4 w-4 text-[#0F766E]" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-[#BE123C]" />
                )}
                <span
                  className={`font-mono text-[12px] font-semibold ${
                    passed ? 'text-[#0F766E]' : 'text-[#BE123C]'
                  }`}
                >
                  {passed
                    ? t(UI.inspector.circuitPassed)
                    : t(UI.inspector.circuitBlocked(activePreFlight?.leaks.length ?? 0))}
                </span>
              </div>
              <span className="font-mono text-[11px] text-[#5C626E]">
                {t(UI.inspector.inspectedChars(activePreFlight?.inspectedChars.toLocaleString() ?? 0))}
              </span>
            </div>

            {!passed && activePreFlight && activePreFlight.leaks.length > 0 && (
              <div className="mt-2.5 border-t border-[#BE123C]/20 pt-2.5">
                {simulatedAssertion && (
                  <div className="mb-2 inline-flex items-center gap-1 rounded bg-[#BE123C] px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                    <ShieldAlert className="h-3 w-3" />
                    <span>{t(UI.inspector.sandboxSimulatedBadge)}</span>
                  </div>
                )}
                <ul className="space-y-1.5 font-mono text-[11px] text-[#BE123C]">
                  {activePreFlight.leaks.map((leak, idx) => (
                    <li key={idx}>
                      • [{leak.source}] {localizeRuntimeMessage(leak.reason, locale)}:{' '}
                      <code className="rounded bg-[#FFFFFF] px-1 py-0.5">
                        {leak.matchedSnippet}
                      </code>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  data-testid="reset-sandbox-btn"
                  onClick={() => {
                    setSimulatedAssertion(null);
                    onRestoreRedactions?.();
                  }}
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded border border-[#BE123C]/40 bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-medium text-[#BE123C] hover:bg-[#FFF1F2]"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{t(UI.inspector.sandboxReset)}</span>
                </button>
              </div>
            )}
          </div>

          {zeroLeakProof && (
            <div className="rounded-md border border-[#E2E5EA] bg-[#F8F9FA] p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#141518]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#0F766E]" />
                  <span>{t(UI.inspector.proofTitle)}</span>
                </span>
                <span className="font-mono text-[10px] text-[#5C626E]">
                  {t(UI.inspector.vaultEntries)}: {zeroLeakProof.vaultEntriesCount}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 font-mono text-[11px] sm:grid-cols-2">
                <div className="rounded border border-[#E2E5EA] bg-[#FFFFFF] p-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase text-[#5C626E]">
                      {t(UI.inspector.rawHashLabel)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowRawHash((v) => !v)}
                      className="rounded border border-[#E2E5EA] px-1.5 py-0.5 text-[10px] font-medium text-[#141518] hover:bg-[#F1F3F5]"
                    >
                      {showRawHash ? t(UI.inspector.rawHashHide) : t(UI.inspector.rawHashReveal)}
                    </button>
                  </div>
                  {showRawHash ? (
                    <div className="mt-1 break-all text-[#141518]">
                      {zeroLeakProof.rawContentHash}
                    </div>
                  ) : (
                    <div className="mt-1 text-[10.5px] font-sans leading-snug text-[#5C626E]">
                      {t(UI.inspector.rawHashWarning)}
                    </div>
                  )}
                </div>
                <div className="rounded border border-[#0F766E]/30 bg-[#FFFFFF] p-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase text-[#0F766E]">
                      {t(UI.inspector.sanitizedHashLabel)}
                    </span>
                    <span className="rounded bg-[#F0FDFA] px-1.5 py-0.5 text-[10px] font-semibold text-[#0F766E]">
                      ✓ SHA-256
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-1.5 gap-y-0.5 break-all font-mono text-[11px] text-[#141518]">
                    {(zeroLeakProof.sanitizedPayloadHash.match(/.{1,8}/g) ?? [zeroLeakProof.sanitizedPayloadHash]).map(
                      (chunk, idx) => (
                        <span
                          key={idx}
                          className={idx % 2 === 0 ? 'text-[#0F766E] font-semibold' : 'text-[#141518]'}
                        >
                          {chunk}
                        </span>
                      ),
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {redactedImages.length > 0 && (
            <div>
              <div className="mb-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-[#5C626E]">
                {t(UI.inspector.imageAttachments)} ({redactedImages.length})
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {redactedImages.map((doc) => (
                  <div
                    key={doc.id}
                    className="overflow-hidden rounded border border-[#E2E5EA] bg-[#F8F9FA] p-2"
                  >
                    <div className="mb-1 truncate font-mono text-[11px] text-[#141518]">
                      {redactWithVault(doc.title, vault)}
                    </div>
                    <img
                      src={doc.redactedImageDataUrl}
                      alt={t(UI.inspector.imageAlt(redactWithVault(doc.title, vault)))}
                      className="max-h-40 w-full rounded object-contain"
                    />
                    {(() => {
                      const hash = zeroLeakProof?.outboundImageHashes?.find(
                        (h) => h.title === redactWithVault(doc.title, vault)
                      )?.sha256;
                      return hash ? (
                        <p className="mt-1 break-all font-mono text-[10px] text-[#5C626E]">
                          SHA-256 {hash}
                        </p>
                      ) : null;
                    })()}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#5C626E]">
                {t(UI.inspector.payloadTitle)}
              </span>
              <span className="font-mono text-[11px] text-[#5C626E]">
                {t(UI.inspector.charsCount(combinedSanitizedPayload.length.toLocaleString()))}
              </span>
            </div>
            <dl
              aria-label={t(UI.inspector.legendAria)}
              data-testid="payload-legend"
              className="mb-2 grid gap-x-4 gap-y-2 rounded-md border border-[#E2E5EA] bg-[#FFFFFF] p-3 text-[12px] leading-relaxed text-[#141518] sm:grid-cols-2"
            >
              <div>
                <dt className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#0F766E]">
                  {t(UI.inspector.legendProtectedLabel)}
                </dt>
                <dd className="mt-0.5 text-[#5C626E]">
                  {t(UI.inspector.legendProtectedBody)}{' '}
                  <code className="rounded bg-[#F0FDFA] px-1 font-mono text-[11px] text-[#0F766E]">[MONEY_AMOUNT_1]</code>
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#5C626E]">
                  {t(UI.inspector.legendStructuralLabel)}
                </dt>
                <dd className="mt-0.5 text-[#5C626E]">
                  {t(UI.inspector.legendStructuralBody)}{' '}
                  {STRUCTURAL_TERM_EXAMPLES.map((term) => (
                    <code key={term} className="mr-1 rounded bg-[#F1F3F5] px-1 font-mono text-[11px] text-[#141518]">
                      {term}
                    </code>
                  ))}
                </dd>
              </div>
            </dl>
            <pre className="max-h-60 overflow-auto rounded-md border border-[#E2E5EA] bg-[#F1F3F5] p-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-[#141518]">
              {combinedSanitizedPayload}
            </pre>
            <div className="mt-2">
              <ResidualRiskPanel
                sanitizedPayload={combinedSanitizedPayload}
                locale={locale}
                onMaskTerm={onMaskTerm}
                onMaskAll={onMaskAll}
              />
            </div>
            <div className="mt-2 rounded-md border border-[#0F766E]/30 bg-[#F0FDFA] p-3">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0F766E]">
                {t(UI.inspector.verifyTitle)}
              </p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-[#141518]">
                {t(UI.inspector.verifyBody)}
              </p>
              <code className="mt-1.5 block break-all rounded bg-[#FFFFFF] px-2 py-1 font-mono text-[11.5px] text-[#141518]">
                shasum -a 256 veilbench-outbound-payload.txt
              </code>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(combinedSanitizedPayload);
                      setCopiedPayload(true);
                      window.setTimeout(() => setCopiedPayload(false), 2000);
                    } catch {
                      setCopiedPayload(false);
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center rounded-md border border-[#0F766E]/40 bg-[#FFFFFF] px-3 text-[12px] font-medium text-[#0F766E] sm:min-h-[32px]"
                >
                  {copiedPayload ? t(UI.inspector.payloadCopied) : t(UI.inspector.copyPayload)}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    // Exact bytes of the outbound envelope (UTF-8, no trailing newline) for offline hashing.
                    const url = URL.createObjectURL(
                      new Blob([combinedSanitizedPayload], { type: 'text/plain;charset=utf-8' })
                    );
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'veilbench-outbound-payload.txt';
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="inline-flex min-h-[44px] items-center rounded-md border border-[#0F766E]/40 bg-[#FFFFFF] px-3 text-[12px] font-medium text-[#0F766E] sm:min-h-[32px]"
                >
                  {t(UI.inspector.downloadPayload)}
                </button>
                <button
                  type="button"
                  data-testid="download-audit-bundle-btn"
                  onClick={() => downloadAuditBundle(combinedSanitizedPayload, zeroLeakProof, activePreFlight, ledger)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-[#0F766E] px-3 text-[12px] font-medium text-white hover:bg-[#0D655E] sm:min-h-[32px]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t(UI.inspector.downloadAuditBundle)}</span>
                </button>
              </div>
            </div>
            <div
              data-testid="red-team-sandbox"
              className="mt-2 rounded-md border border-[#BE123C]/25 bg-[#FFF1F2]/60 p-3"
            >
              <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#BE123C]">
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>{t(UI.inspector.sandboxTitle)}</span>
              </div>
              <p className="mt-1 text-[12px] text-[#5C626E]">
                {t(UI.inspector.sandboxHint)}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {onTryLeak && (
                  <button
                    type="button"
                    data-testid="sandbox-unredact-btn"
                    onClick={() => {
                      setSimulatedAssertion(null);
                      onTryLeak();
                      scrollBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="inline-flex min-h-[36px] items-center rounded-md border border-[#BE123C]/40 bg-[#FFFFFF] px-3 text-[12px] font-medium text-[#BE123C] hover:bg-[#FFF1F2] sm:min-h-[32px]"
                  >
                    {t(UI.inspector.tryLeak)}
                  </button>
                )}
                <button
                  type="button"
                  data-testid="sandbox-apikey-btn"
                  onClick={() => runSimulatedAttack('X-API-Key: sk-live-demo-9f8e7d6c5b4a3210')}
                  className="inline-flex min-h-[36px] items-center rounded-md border border-[#BE123C]/40 bg-[#FFFFFF] px-3 text-[12px] font-medium text-[#BE123C] hover:bg-[#FFF1F2] sm:min-h-[32px]"
                >
                  {t(UI.inspector.sandboxPresetApiKey)}
                </button>
                <button
                  type="button"
                  data-testid="sandbox-email-money-btn"
                  onClick={() => runSimulatedAttack('Wire $48,000 immediately to ceo@acme-client.example')}
                  className="inline-flex min-h-[36px] items-center rounded-md border border-[#BE123C]/40 bg-[#FFFFFF] px-3 text-[12px] font-medium text-[#BE123C] hover:bg-[#FFF1F2] sm:min-h-[32px]"
                >
                  {t(UI.inspector.sandboxPresetEmailMoney)}
                </button>
              </div>
            </div>
            <details className="mt-2 rounded-md border border-[#E2E5EA] bg-[#FFFFFF] px-3 py-2">
              <summary className="cursor-pointer font-mono text-[11px] text-[#5C626E]">
                {t(UI.inspector.stage4Summary)}
              </summary>
              <pre className="mt-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-[#141518]">
                {`${DEEP_AUDIT_TASK_ANALYSIS}\n\n${DEEP_AUDIT_TASK_PLAYBOOK}`}
              </pre>
            </details>
            <EgressLedgerSection
              ledger={ledger}
              locale={locale}
              onDownload={() => downloadOutboundJson(combinedSanitizedPayload, zeroLeakProof, ledger)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E5EA] bg-[#F8F9FA] px-5 py-3">
          <span className="text-[12px] text-[#5C626E]">
            {passed ? t(UI.inspector.footerPassed) : t(UI.inspector.footerBlocked)}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] rounded-md border border-[#E2E5EA] bg-[#FFFFFF] px-3.5 py-1.5 text-[12px] font-medium text-[#141518] hover:bg-[#F1F3F5]"
            >
              {t(UI.inspector.close)}
            </button>
            <button
              type="button"
              disabled={!passed || isBusy}
              onClick={onApproveAndEscalate}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-[#0F766E] px-4 py-1.5 text-[12px] font-medium text-white hover:bg-[#0D655E] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ArrowUpRight className="h-3.5 w-3.5" />
              <span>{t(UI.inspector.approve)}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const channelLabel: Record<EgressEntry['channel'], string> = {
  ai_logic: 'AI Logic',
  firestore: 'Firestore',
  app_check: 'App Check',
  auth: 'Auth',
  remote_config: 'Remote Config',
  telemetry: 'Telemetry',
  other: 'Other',
};

/** A3: outbound.json = the audited payload, its hash, image hashes and the egress ledger (no bodies, no vault). */
function downloadOutboundJson(payload: string, proof: ZeroLeakProof | null, ledger: EgressEntry[]) {
  const doc = {
    schema: 'veilbench.outbound-receipt.v1',
    exportedAt: new Date().toISOString(),
    payloadSha256: proof?.sanitizedPayloadHash ?? null,
    payload,
    outboundImageHashes: proof?.outboundImageHashes ?? [],
    verify: 'Save "payload" exactly (UTF-8, no trailing newline) and run: shasum -a 256 <file>. It must equal payloadSha256.',
    egressLedger: ledger,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'veilbench-outbound.json';
  a.click();
  URL.revokeObjectURL(url);
}

/** One-click verifiable audit bundle: combines sanitized payload, SHA-256 proof, Layer 3 verdict, and egress ledger (never includes raw PII or raw vault). */
function downloadAuditBundle(
  payload: string,
  proof: ZeroLeakProof | null,
  preFlight: PreFlightAssertion | null,
  ledger: EgressEntry[]
) {
  const aiCalls = ledger.filter((e) => e.channel === 'ai_logic');
  const bundle = {
    schema: 'veilbench.verifiable-audit-bundle.v2',
    exportedAt: new Date().toISOString(),
    privacyGuarantee: 'Raw documents, raw SHA-256 hash, and Local Vault mappings are intentionally excluded from this shareable bundle.',
    layer3CircuitBreaker: {
      passed: Boolean(preFlight?.passed),
      inspectedChars: preFlight?.inspectedChars ?? payload.length,
      leaksBlocked: preFlight?.leaks.length ?? 0,
    },
    cryptoProof: {
      sanitizedPayloadSha256: proof?.sanitizedPayloadHash ?? null,
      vaultEntriesMaskedCount: proof?.vaultEntriesCount ?? 0,
      outboundImageHashes: proof?.outboundImageHashes ?? [],
      offlineVerifyCommand: 'shasum -a 256 veilbench-outbound-payload.txt',
    },
    egressSummary: {
      aiLogicCalls: aiCalls.length,
      aiLogicBytes: aiCalls.reduce((n, e) => n + e.bytes, 0),
      totalEntries: ledger.length,
    },
    sanitizedPayload: payload,
    egressLedger: ledger,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'veilbench-verifiable-audit-bundle.json';
  a.click();
  URL.revokeObjectURL(url);
}

function EgressLedgerSection({ ledger, locale, onDownload }: {
  ledger: EgressEntry[];
  locale: SupportedLocale;
  onDownload: () => void;
}) {
  const t = translator(locale);
  const aiCalls = ledger.filter(e => e.channel === 'ai_logic');
  const aiBytes = aiCalls.reduce((n, e) => n + e.bytes, 0);
  const unmatched = aiCalls.filter(e => e.carriesAuditedText === false).length;
  // Always keep every AI Logic call visible so the table reconciles 1:1 with the summary count and bytes,
  // alongside the most recent non-AI requests (up to 12 total non-AI rows).
  const nonAiRecent = ledger.filter(e => e.channel !== 'ai_logic').slice(-12);
  const visibleIds = new Set([...aiCalls.map(e => e.id), ...nonAiRecent.map(e => e.id)]);
  const recent = ledger.filter(e => visibleIds.has(e.id)).reverse();
  return (
    <div className="mt-3 rounded-md border border-[#E2E5EA] bg-[#FFFFFF]" data-testid="egress-ledger">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E5EA] px-3 py-2">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#141518]">
            {t(UI.inspector.ledgerTitle)}
          </p>
          <p className="mt-0.5 text-[11.5px] leading-snug text-[#5C626E]">
            {t(UI.inspector.ledgerDesc(aiCalls.length, aiBytes.toLocaleString(), unmatched))}
          </p>
        </div>
        <button
          type="button"
          onClick={onDownload}
          className="inline-flex min-h-[44px] shrink-0 items-center rounded-md border border-[#0F766E]/40 bg-[#FFFFFF] px-3 text-[12px] font-medium text-[#0F766E] sm:min-h-[32px]"
        >
          {t(UI.inspector.downloadJson)}
        </button>
      </div>
      {recent.length === 0 ? (
        <p className="px-3 py-2 text-[12px] text-[#5C626E]">
          {t(UI.inspector.ledgerEmpty)}
        </p>
      ) : (
        <div className="max-h-44 overflow-auto">
          <table className="w-full min-w-[520px] text-left font-mono text-[11px]">
            <thead className="sticky top-0 bg-[#F8F9FA] text-[#5C626E]">
              <tr>
                <th className="px-3 py-1.5 font-normal">{t(UI.inspector.colTime)}</th>
                <th className="px-2 py-1.5 font-normal">{t(UI.inspector.colService)}</th>
                <th className="px-2 py-1.5 font-normal">{t(UI.inspector.colHost)}</th>
                <th className="px-2 py-1.5 text-right font-normal">Bytes</th>
                <th className="px-3 py-1.5 font-normal">{t(UI.inspector.colLayer3)}</th>
              </tr>
            </thead>
            <tbody>
              {recent.map(e => (
                <tr key={e.id} className="border-t border-[#E2E5EA] text-[#141518]" title={e.sha256 ? `SHA-256 ${e.sha256}` : undefined}>
                  <td className="px-3 py-1">{e.at.slice(11, 19)}</td>
                  <td className="px-2 py-1">{channelLabel[e.channel]}</td>
                  <td className="max-w-[180px] truncate px-2 py-1 text-[#5C626E]">{e.host}</td>
                  <td className="px-2 py-1 text-right tabular-nums">{e.bytes.toLocaleString()}</td>
                  <td className="px-3 py-1">
                    {e.carriesAuditedText === null ? '—' : e.carriesAuditedText ? t(UI.inspector.yes) : t(UI.inspector.noMatch)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
