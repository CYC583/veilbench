import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, PlayCircle, Square, X } from 'lucide-react';
import { useWorkbenchStore } from './state/useWorkbenchStore';
import { localizeRuntimeMessage } from './i18n/runtimeMessages';
import { UI, translator } from './i18n/ui';
import { TopCommandBar } from './components/TopCommandBar';
import { NanoSetupBanner } from './components/NanoSetupBanner';
import { DocumentIntake } from './components/DocumentIntake';
import { PrivacyDiffPane } from './components/PrivacyDiffPane';
import { PipelineStepper } from './components/PipelineStepper';
import { PayloadInspectorModal } from './components/PayloadInspectorModal';
import { AuditWorkbench } from './components/AuditWorkbench';
import { XRayTelemetryBar } from './components/XRayTelemetryBar';
import { SessionHistoryDrawer } from './components/SessionHistoryDrawer';
import { DecisionCard } from './components/DecisionCard';
import { HeroIntro } from './components/HeroIntro';
import { RelayOpener } from './components/RelayOpener';
import { ErrorBoundary } from './components/ErrorBoundary';
import { VersionDiffPanel } from './components/VersionDiffPanel';
import {
  READY_MESSAGE,
  parseIntakeMessage,
  registerWebMcpTools,
  verifyExtensionDelivery,
  type IntakeDocument,
} from './integrations/agentSurface';

/** Guided demo: each step starts only after the previous stage has really finished (stage idle). */
const GUIDED_STEPS: Array<{ en: string; zh: string }> = [
  { en: 'Loading the Contract + Quote sample…', zh: '載入合約＋報價單範例…' },
  {
    en: 'Stage 1 · On-device: names, amounts, dates and IDs became tokens, in the text and in the image pixels.',
    zh: 'Stage 1 · 裝置端：姓名、金額、日期、證號都已換成代號，文字與圖片像素都處理了。',
  },
  {
    en: 'Stage 3 · Layer 3 + SHA-256: this is byte-for-byte what may leave the device.',
    zh: 'Stage 3 · Layer 3 + SHA-256：這就是唯一可能離開裝置的內容。',
  },
  {
    en: 'Stages 2 + 4 in parallel · on-device first verdict and cloud deep audit start together; the cloud sees tokens and relations only.',
    zh: 'Stage 2 + 4 並行：裝置端初判與雲端深度稽核同時開跑，雲端只看代號與關係。',
  },
  {
    en: 'Done · your device computed the exact gap and wrote the decision.',
    zh: '完成：你的裝置算出確切差額，並給出簽約決定。',
  },
];

function scrollToTestId(id: string) {
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  document.querySelector(`[data-testid="${id}"]`)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
}

export function App() {
  const { state, combinedSanitizedPayload, actions } = useWorkbenchStore();
  const t = translator(state.locale);
  const [demoStep, setDemoStep] = useState<number | null>(null);
  const [intakeNotice, setIntakeNotice] = useState<string | null>(null);

  // VB-177: Keep <html lang> synchronized with active locale for screen readers.
  useEffect(() => {
    const htmlLang: Record<string, string> = { en: 'en', 'zh-TW': 'zh-Hant' };
    document.documentElement.lang = htmlLang[state.locale] ?? 'en';
  }, [state.locale]);

  // A10 + A11: the Chrome extension (postMessage) and browser agents (WebMCP) can hand in a document.
  const addDocumentRef = useRef<(doc: IntakeDocument) => void>(() => {});
  const decisionRef = useRef(state.decisionCard);
  useEffect(() => {
    decisionRef.current = state.decisionCard;
    addDocumentRef.current = (doc) => {
      setIntakeNotice(doc.title);
      void actions.addCustomDocument({ title: doc.title, category: 'contract', rawText: doc.text });
    };
  }, [actions, state.decisionCard]);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      // Only this window (the extension's content script posts into the page); never iframes or other tabs.
      if (event.source !== window || event.origin !== window.location.origin) return;
      const doc = parseIntakeMessage(event.data);
      if (!doc) return;
      // Accept only what the extension confirms it delivered, once (its one-time receipt).
      void verifyExtensionDelivery(event.data).then((ok) => {
        if (ok) addDocumentRef.current(doc);
      });
    };
    window.addEventListener('message', onMessage);
    window.postMessage({ type: READY_MESSAGE }, window.location.origin);
    const unregister = registerWebMcpTools({
      addDocument: (doc) => addDocumentRef.current(doc),
      getDecision: () => decisionRef.current,
    });
    return () => {
      window.removeEventListener('message', onMessage);
      unregister();
    };
  }, []);

  useEffect(() => {
    if (demoStep === null || state.stage !== 'idle') return;
    const timer = window.setTimeout(
      () => {
        switch (demoStep) {
          case 0:
            setDemoStep(1);
            void actions.loadSamplePack('sample_contract_bundle');
            break;
          case 1:
            setDemoStep(2);
            actions.setIsInspectorOpen(true);
            break;
          case 2:
            actions.setIsInspectorOpen(false);
            setDemoStep(3);
            void actions.executeParallelHybrid();
            window.setTimeout(() => scrollToTestId('decision-card'), 300);
            break;
          case 3:
            setDemoStep(4);
            scrollToTestId('decision-card');
            break;
          default:
            setDemoStep(null);
        }
      },
      demoStep === 0 ? 0 : demoStep === 4 ? 6000 : 2200
    );
    return () => window.clearTimeout(timer);
  }, [actions, demoStep, state.stage]);

  const isBusy = state.stage !== 'idle';
  const isTranslating = state.stage === 'translating';

  const activeDoc = useMemo(
    () => state.documents.find((d) => d.id === state.activeDocId) ?? state.documents[0] ?? null,
    [state.documents, state.activeDocId]
  );

  return (
    <div className="min-h-[100dvh] bg-[#F8F9FA] pb-20 text-[#141518]">
      <TopCommandBar
        isOnline={state.isOnline}
        nanoStatus={state.nanoStatus}
        userPreference={state.userPreference}
        locale={state.locale}
        isTranslating={isTranslating}
        hasDocuments={state.documents.length > 0}
        savedCount={state.savedSessions.length}
        onChangePreference={actions.setUserPreference}
        onToggleLocale={() => void actions.toggleLocaleWithAiTranslation()}
        onToggleHistory={() => actions.setIsHistoryOpen(!state.isHistoryOpen)}
        onClearWorkspace={actions.clearWorkspace}
      />

      <NanoSetupBanner
        nanoStatus={state.nanoStatus}
        isFirebaseConfigured={state.isFirebaseConfigured}
        locale={state.locale}
      />

      {state.errorBanner && (
        <div className="mx-auto max-w-[1440px] px-4 pt-4 sm:px-6">
          <div className="flex items-start justify-between gap-3 rounded-md border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-[13px] text-[#BE123C]">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{localizeRuntimeMessage(state.errorBanner, state.locale)}</span>
            </div>
            <button
              type="button"
              onClick={actions.dismissError}
              className="text-[#BE123C]/70 hover:text-[#BE123C]"
              aria-label={t(UI.app.dismissError)}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <ErrorBoundary onReset={actions.clearWorkspace}>
      <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6">
        {!(state.documents.length === 0 && demoStep === null) && (
          <h1 className="sr-only">VeilBench — Leak-Checked Hybrid AI Document Auditor</h1>
        )}
        {state.documents.length === 0 && demoStep === null ? (
          <HeroIntro
            locale={state.locale}
            disabled={isBusy}
            onRunDemo={() => setDemoStep(0)}
            onTryOwn={() => document.getElementById('intake')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          />
        ) : (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-4 py-2.5 ${
            demoStep !== null ? 'border-[#0F766E] bg-[#F0FDFA]' : 'border-[#E2E5EA] bg-[#FFFFFF]'
          }`}
          aria-live="polite"
        >
          <p className="text-[13px] leading-relaxed text-[#141518]">
            {demoStep !== null
              ? t(GUIDED_STEPS[demoStep])
              : t(UI.app.demoPrompt)}
          </p>
          {demoStep === null ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setDemoStep(0)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-[#0F766E] px-3.5 py-1.5 text-[13px] font-medium text-[#FFFFFF] active:translate-y-px disabled:opacity-50 sm:min-h-[36px]"
            >
              <PlayCircle className="h-4 w-4" />
              <span>{t(UI.app.guidedDemo)}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setDemoStep(null);
                actions.setIsInspectorOpen(false);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[#E2E5EA] bg-[#FFFFFF] px-3.5 py-1.5 text-[13px] font-medium text-[#141518] sm:min-h-[36px]"
            >
              <Square className="h-3.5 w-3.5" />
              <span>{t(UI.app.stopDemo)}</span>
            </button>
          )}
        </div>
        )}

        {intakeNotice && (
          <div className="flex items-start justify-between gap-3 rounded-md border border-[#0F766E]/30 bg-[#F0FDFA] px-4 py-2.5 text-[13px] text-[#0F766E]">
            <span>
              {t(UI.app.intakeReceived(intakeNotice))}
            </span>
            <button type="button" onClick={() => setIntakeNotice(null)} aria-label={t(UI.app.dismiss)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {state.stage !== 'idle' && (
          <div className="flex items-center justify-between gap-2.5 rounded-md border border-[#0F766E]/30 bg-[#F0FDFA] px-4 py-2.5 font-mono text-[12px] text-[#0F766E]">
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#0F766E]" />
              <span className="min-w-0 break-words">{localizeRuntimeMessage(state.stageMessage, state.locale)}</span>
            </span>
            {state.stage !== 'scanning_pii' && (
              <button
                type="button"
                data-testid="cancel-run"
                onClick={actions.cancelCurrentRun}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-md border border-[#0F766E]/40 bg-[#FFFFFF] px-3 font-sans text-[12.5px] font-medium text-[#0F766E] sm:min-h-[30px]"
              >
                <Square className="h-3 w-3" />
                {t(UI.app.cancel)}
              </button>
            )}
          </div>
        )}

        {state.cancelledNotice && state.stage === 'idle' && (
          <div className="flex items-start justify-between gap-3 rounded-md border border-[#E2E5EA] bg-[#FFFFFF] px-4 py-2.5 text-[13px] text-[#141518]">
            <span>
              {t(UI.app.cancelled)}
            </span>
            <button type="button" onClick={actions.dismissCancelledNotice} aria-label={t(UI.app.dismiss)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div id="intake" className="scroll-mt-4">
        <DocumentIntake
          documents={state.documents}
          activeDocId={state.activeDocId}
          isBusy={isBusy}
          locale={state.locale}
          onSelectDoc={actions.setActiveDocId}
          onLoadSample={(packId) => void actions.loadSamplePack(packId)}
          onAddDocument={(params) => void actions.addCustomDocument(params)}
          onRemoveDocument={(docId) => void actions.removeDocument(docId)}
        />
        </div>

        <RelayOpener locale={state.locale} />

        {state.documents.length > 0 && (
          <PipelineStepper
            locale={state.locale}
            stage1Source={
              state.telemetry.find((e) => e.task === 'pii_scan')?.actualSource ?? null
            }
            nanoAvailable={state.nanoStatus === 'available'}
            triageSource={state.triage?.inferenceSource ?? null}
            triageRunning={state.triageRunning}
            gatePassed={state.preFlight ? state.preFlight.passed : null}
            deepSource={state.deepAudit?.inferenceSource ?? null}
            deepRunning={state.deepRunning}
            deepFailed={state.cloudFailure?.action === 'deep_audit' && (!state.deepAudit || Boolean(state.deepAudit.incompleteParts?.length))}
          />
        )}

        {state.documents.length > 0 && (
          <DecisionCard
            card={state.decisionCard}
            documents={state.documents}
            triage={state.triage}
            deepAudit={state.deepAudit}
            parallelRun={state.parallelRun}
            triageRunning={state.triageRunning}
            deepRunning={state.deepRunning}
            isBusy={isBusy}
            appCheckStatus={state.appCheckStatus}
            locale={state.locale}
            rehydrateLocal={actions.rehydrateLocal}
            onRunDecision={() => void actions.executeParallelHybrid()}
            onVerify={() => actions.setIsInspectorOpen(true)}
          />
        )}

        {state.documents.length >= 2 && (
          <VersionDiffPanel documents={state.documents} locale={state.locale} />
        )}

        {activeDoc && (
          <PrivacyDiffPane
            document={activeDoc}
            totalDocuments={state.documents.length}
            entities={state.entitiesByDoc[activeDoc.id] ?? []}
            vault={state.vault}
            preFlight={state.preFlight}
            zeroLeakProof={state.zeroLeakProof}
            isBusy={isBusy}
            isOnline={state.isOnline}
            nanoAvailable={state.nanoStatus === 'available'}
            locale={state.locale}
            onToggleEntity={(docId, entityId) =>
              void actions.toggleEntityRedaction(docId, entityId)
            }
            onAddCustomTerm={actions.addCustomTerm}
            onSetImageReviewed={(docId, reviewed) => void actions.setImageReviewed(docId, reviewed)}
            onAddManualRegion={(docId, bbox) => void actions.addManualRegion(docId, bbox)}
            onUndoManualRegion={(docId) => void actions.undoManualRegion(docId)}
            onOpenInspector={() => actions.setIsInspectorOpen(true)}
            onRunRapidTriage={() => void actions.executeRapidTriage()}
            onRunDeepAudit={() => actions.setIsInspectorOpen(true)}
          />
        )}

        <AuditWorkbench
          triage={state.triage}
          deepAudit={state.deepAudit}
          chatHistory={state.chatHistory}
          stage={state.stage}
          stageMessage={localizeRuntimeMessage(state.stageMessage, state.locale)}
          locale={state.locale}
          translatedCache={state.translatedCache}
          rehydrateLocal={actions.rehydrateLocal}
          onSendChat={(q) => void actions.sendChatMessage(q)}
          cloudFailure={state.cloudFailure}
          outboundPayloadHash={state.zeroLeakProof?.sanitizedPayloadHash}
          outboundImageHashes={state.zeroLeakProof?.outboundImageHashes}
          hasDocuments={state.documents.length > 0}
          onRetryCloud={actions.retryCloudAction}
          onDismissCloudFailure={actions.dismissCloudFailure}
          onUseCachedSample={state.hasCachedSample && !state.deepAudit ? actions.applyCachedSample : undefined}
          triageRunning={state.triageRunning}
          deepRunning={state.deepRunning}
        />
      </main>
      </ErrorBoundary>

      <p className="mx-auto max-w-[1440px] px-4 pb-16 font-mono text-[10.5px] text-[#5C626E] sm:px-6">
        build {__BUILD_ID__}
      </p>

      <PayloadInspectorModal
        isOpen={state.isInspectorOpen}
        documents={state.documents}
        combinedSanitizedPayload={combinedSanitizedPayload}
        vault={state.vault}
        preFlight={state.preFlight}
        zeroLeakProof={state.zeroLeakProof}
        isBusy={isBusy}
        locale={state.locale}
        onClose={() => actions.setIsInspectorOpen(false)}
        onApproveAndEscalate={() => void actions.executeDeepAudit()}
        onTryLeak={() => void actions.tryLeak()}
        onRestoreRedactions={() => void actions.restoreAllRedactions()}
        onMaskTerm={(val, role) => void actions.addCustomTerm(val, role)}
        onMaskAll={(items) => void actions.addCustomTermsBatch(items)}
      />

      <SessionHistoryDrawer
        isOpen={state.isHistoryOpen}
        onClose={() => actions.setIsHistoryOpen(false)}
        onSelectSession={actions.restoreSessionFromHistory}
        onDeleteSessions={(ids) => void actions.deleteSessions(ids)}
        sessions={state.savedSessions}
        locale={state.locale}
      />

      <XRayTelemetryBar
        telemetry={state.telemetry}
        vault={state.vault}
        remoteConfig={state.remoteConfig}
        appCheckStatus={state.appCheckStatus}
        hasLiveCloudFailure={Boolean(state.cloudFailure)}
        onRetryAppCheck={actions.retryAppCheck}
        lastFirestorePayload={state.lastFirestorePayload}
        firestoreSync={state.firestoreSync}
        onRefetchRemoteConfig={actions.refetchRemoteConfig}
        locale={state.locale}
      />
    </div>
  );
}

export default App;
