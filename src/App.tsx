import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Info, X } from 'lucide-react';
import { CallQueueSidebar, type QueueFilter } from './components/CallQueueSidebar.tsx';
import { IngestCallModal } from './components/IngestCallModal.tsx';
import { IntelligencePanel, type RightTab } from './components/IntelligencePanel.tsx';
import { TopHeader } from './components/TopHeader.tsx';
import { TranscriptViewer } from './components/TranscriptViewer.tsx';
import { INITIAL_CALLS, PEAK_SIMULATION_TEMPLATES } from './data/fictionalCalls.ts';
import { estimateDuration, parseTranscriptText } from './lib/transcriptParser.ts';
import {
  DEFAULT_RUBRIC,
  findOrCreateAgent,
  type AssistantMessage,
  type CallRecord,
  type QAAnalysis,
  type QueueType,
  type RubricCriterion,
} from './types/callpulse.ts';

const STORAGE_CALLS_KEY = 'callpulse_calls_v1';
const STORAGE_RUBRIC_KEY = 'callpulse_rubric_v1';
const STORAGE_THEME_KEY = 'callpulse_theme_v1';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'info';
}

function nowTimeString(): string {
  const d = new Date();
  return `Today, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function loadInitialCalls(): CallRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_CALLS_KEY);
    if (!raw) return INITIAL_CALLS;
    const parsed = JSON.parse(raw) as CallRecord[];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // Ignore storage errors
  }
  return INITIAL_CALLS;
}

function loadInitialRubric(): RubricCriterion[] {
  try {
    const raw = localStorage.getItem(STORAGE_RUBRIC_KEY);
    if (!raw) return DEFAULT_RUBRIC;
    const parsed = JSON.parse(raw) as RubricCriterion[];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_RUBRIC;
}

export default function App() {
  const [calls, setCalls] = useState<CallRecord[]>(loadInitialCalls);
  const [rubric, setRubric] = useState<RubricCriterion[]>(loadInitialRubric);
  const [activeCallId, setActiveCallId] = useState<string>(() => loadInitialCalls()[0].id);
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('all');
  const [queueSearch, setQueueSearch] = useState('');
  const [rightTab, setRightTab] = useState<RightTab>('scorecard');
  const [highlightedLineId, setHighlightedLineId] = useState<string | null>(null);
  const [highlightTick, setHighlightTick] = useState(0);
  const [analyzingCallId, setAnalyzingCallId] = useState<string | null>(null);
  const [ingestOpen, setIngestOpen] = useState(false);
  const [mobileQueueOpen, setMobileQueueOpen] = useState(false);
  const [assistantHistory, setAssistantHistory] = useState<Record<string, AssistantMessage[]>>({});
  const [askingCallId, setAskingCallId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });
  const simIndexRef = useRef(0);
  const callCounterRef = useRef(4840);
  const toastTimerRef = useRef<number | null>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(STORAGE_THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  // Persist calls & rubric locally for zero-failure demo continuity
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CALLS_KEY, JSON.stringify(calls));
    } catch {
      // Ignore storage errors
    }
  }, [calls]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_RUBRIC_KEY, JSON.stringify(rubric));
    } catch {
      // Ignore storage errors
    }
  }, [rubric]);

  const showToast = (message: string, tone: 'success' | 'info' = 'success') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, tone });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  };

  const activeCall = useMemo(
    () => calls.find((c) => c.id === activeCallId) ?? calls[0],
    [calls, activeCallId]
  );

  // Peak-Shift KPIs
  const kpis = useMemo(() => {
    const reviewedCount = calls.filter((c) => c.status === 'Reviewed').length;
    const scored = calls.filter((c) => c.analysis !== null);
    const avgScore =
      scored.length > 0
        ? Math.round(
            scored.reduce(
              (sum, c) =>
                sum + (c.analysis!.totalScore / Math.max(1, c.analysis!.maxTotalScore)) * 100,
              0
            ) / scored.length
          )
        : null;
    const flaggedCount = calls.filter((c) => c.status === 'Flagged for Same-Day Review').length;
    return { reviewedCount, totalCount: calls.length, avgScore, flaggedCount };
  }, [calls]);

  const nextFlaggedCallId = useMemo(() => {
    const flagged = calls.filter((c) => c.status === 'Flagged for Same-Day Review');
    if (flagged.length === 0) return null;
    const other = flagged.find((c) => c.id !== activeCall.id);
    return other?.id ?? null;
  }, [calls, activeCall.id]);

  const handleJumpToLine = (lineId: string) => {
    setHighlightedLineId(lineId);
    setHighlightTick((prev) => prev + 1);
  };

  const handleSelectCall = (callId: string) => {
    setActiveCallId(callId);
    setHighlightedLineId(null);
  };

  const runAnalysisForCall = async (targetCall: CallRecord, customRubric: RubricCriterion[] = rubric) => {
    setAnalyzingCallId(targetCall.id);
    setRightTab('scorecard');
    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callId: targetCall.id,
          title: targetCall.title,
          queue: targetCall.queue,
          agentName: targetCall.agent.name,
          transcript: targetCall.transcript,
          rubric: customRubric,
        }),
      });

      if (!response.ok) {
        const errData = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || `Server error (${response.status})`);
      }

      const result = (await response.json()) as QAAnalysis;
      const hasFlags = result.complianceFlags.length > 0;

      setCalls((prev) =>
        prev.map((c) => {
          if (c.id !== targetCall.id) return c;
          const nextStatus = hasFlags ? 'Flagged for Same-Day Review' : 'Reviewed';
          const autoEntry = {
            id: `RH-${Date.now()}`,
            author: result.analysisSource === 'gemini' ? 'CallPulse AI' : 'CallPulse QA Engine',
            action: 'Analysis Completed' as const,
            note: hasFlags
              ? `Flagged for Same-Day Review: ${result.complianceFlags
                  .map((f) => `${f.category} (${f.severity})`)
                  .join(', ')}.`
              : `Scored ${result.totalScore}/${result.maxTotalScore} with zero compliance violations.`,
            timestamp: result.analyzedAt,
          };
          return {
            ...c,
            analysis: result,
            status: nextStatus,
            reviewHistory: [autoEntry, ...c.reviewHistory],
          };
        })
      );

      if (result.warning) {
        showToast(`${targetCall.id} scored (${result.totalScore}/${result.maxTotalScore}) via local rubric`, 'info');
      } else {
        showToast(`${targetCall.id} scored ${result.totalScore}/${result.maxTotalScore} — ${hasFlags ? `${result.complianceFlags.length} compliance flag(s)` : 'clean pass'}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to analyze transcript';
      showToast(`Analysis error: ${msg}`, 'info');
    } finally {
      setAnalyzingCallId((curr) => (curr === targetCall.id ? null : curr));
    }
  };

  const handleSimulatePeakCall = () => {
    const template = PEAK_SIMULATION_TEMPLATES[simIndexRef.current % PEAK_SIMULATION_TEMPLATES.length];
    simIndexRef.current += 1;
    const nextNum = callCounterRef.current + simIndexRef.current;
    const newId = `CP-${nextNum}`;

    const newCall: CallRecord = {
      ...template,
      id: newId,
      timestamp: nowTimeString(),
      status: 'Pending Review',
      analysis: null,
      reviewHistory: [],
    };

    setCalls((prev) => [newCall, ...prev]);
    setQueueFilter('all');
    setQueueSearch('');
    setActiveCallId(newId);
    setHighlightedLineId(null);
    setRightTab('scorecard');
    showToast(`Incoming peak call ${newId} added to queue`, 'info');
  };

  const handleIngestSubmit = (payload: {
    title: string;
    agentName: string;
    queue: QueueType;
    customerLabel: string;
    rawTranscript: string;
    fileName?: string;
  }) => {
    const lines = parseTranscriptText(payload.rawTranscript, payload.fileName);
    const nextNum = callCounterRef.current + calls.length + 1;
    const newId = `CP-${nextNum}`;
    const newCall: CallRecord = {
      id: newId,
      title: payload.title,
      queue: payload.queue,
      agent: findOrCreateAgent(payload.agentName),
      duration: estimateDuration(lines),
      timestamp: nowTimeString(),
      sentiment: 'Neutral',
      status: 'Pending Review',
      isSample: false,
      isCustom: true,
      customerLabel: payload.customerLabel,
      channel: 'Inbound Voice',
      transcript: lines,
      analysis: null,
      reviewHistory: [],
    };

    setCalls((prev) => [newCall, ...prev]);
    setQueueFilter('all');
    setQueueSearch('');
    setActiveCallId(newId);
    setHighlightedLineId(null);
    void runAnalysisForCall(newCall);
  };

  const handleMarkReviewed = (note?: string) => {
    setCalls((prev) =>
      prev.map((c) => {
        if (c.id !== activeCall.id) return c;
        return {
          ...c,
          status: 'Reviewed',
          reviewHistory: [
            {
              id: `RH-${Date.now()}`,
              author: 'QA Lead',
              action: 'Marked Reviewed',
              note: note || 'Verified compliance findings and completed review disposition.',
              timestamp: nowTimeString(),
            },
            ...c.reviewHistory,
          ],
        };
      })
    );
    showToast(`${activeCall.id} marked as Reviewed`);
  };

  const handleEscalate = (note?: string) => {
    setCalls((prev) =>
      prev.map((c) => {
        if (c.id !== activeCall.id) return c;
        return {
          ...c,
          escalatedToSupervisor: true,
          status: 'Flagged for Same-Day Review',
          reviewHistory: [
            {
              id: `RH-${Date.now()}`,
              author: 'QA Lead',
              action: 'Escalated to Supervisor',
              note: note || 'Escalated to floor supervisor for same-day coaching and policy review.',
              timestamp: nowTimeString(),
            },
            ...c.reviewHistory,
          ],
        };
      })
    );
    showToast(`${activeCall.id} escalated to supervisor`, 'info');
  };

  const handleAddNote = (note: string) => {
    setCalls((prev) =>
      prev.map((c) => {
        if (c.id !== activeCall.id) return c;
        return {
          ...c,
          reviewHistory: [
            {
              id: `RH-${Date.now()}`,
              author: 'QA Lead',
              action: 'Review Note',
              note,
              timestamp: nowTimeString(),
            },
            ...c.reviewHistory,
          ],
        };
      })
    );
    showToast('Review note saved');
  };

  const handleUpdateRubric = (nextRubric: RubricCriterion[]) => {
    setRubric(nextRubric);
    showToast('Rubric weights saved — re-scoring active call');
    void runAnalysisForCall(activeCall, nextRubric);
  };

  const handleAskQuestion = async (question: string) => {
    const callId = activeCall.id;
    const userMsg: AssistantMessage = {
      id: `AM-U-${Date.now()}`,
      role: 'user',
      content: question,
      timestamp: nowTimeString(),
    };
    const prior = assistantHistory[callId] ?? [];
    setAssistantHistory((prev) => ({ ...prev, [callId]: [...prior, userMsg] }));
    setAskingCallId(callId);

    try {
      const complianceSummary = activeCall.analysis
        ? activeCall.analysis.complianceFlags.length > 0
          ? activeCall.analysis.complianceFlags
              .map((f) => `${f.severity} ${f.category}: ${f.reason}`)
              .join(' | ')
          : 'Zero compliance flags detected.'
        : undefined;

      const response = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callId: activeCall.id,
          title: activeCall.title,
          queue: activeCall.queue,
          agentName: activeCall.agent.name,
          transcript: activeCall.transcript,
          analysisSummary: activeCall.analysis?.summary,
          complianceSummary,
          question,
          history: prior.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      if (!response.ok) throw new Error(`Assistant request failed (${response.status})`);
      const data = (await response.json()) as {
        reply: string;
        citedLines?: string[];
        source?: 'gemini' | 'rule-based';
        warning?: string;
      };

      const botMsg: AssistantMessage = {
        id: `AM-A-${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        timestamp: nowTimeString(),
        source: data.source,
        warning: data.warning,
        citedLines: data.citedLines,
      };
      setAssistantHistory((prev) => ({ ...prev, [callId]: [...(prev[callId] ?? []), botMsg] }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach assistant';
      const errMsg: AssistantMessage = {
        id: `AM-E-${Date.now()}`,
        role: 'assistant',
        content: `Could not answer that right now (${msg}). Please try again.`,
        timestamp: nowTimeString(),
      };
      setAssistantHistory((prev) => ({ ...prev, [callId]: [...(prev[callId] ?? []), errMsg] }));
    } finally {
      setAskingCallId((curr) => (curr === callId ? null : curr));
    }
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <TopHeader
        reviewedCount={kpis.reviewedCount}
        totalCount={kpis.totalCount}
        avgScore={kpis.avgScore}
        flaggedCount={kpis.flaggedCount}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        onSimulateCall={handleSimulatePeakCall}
        onOpenIngest={() => setIngestOpen(true)}
        onOpenMobileQueue={() => setMobileQueueOpen(true)}
        onFilterFlagged={() => {
          setQueueFilter('flagged');
          const firstFlag = calls.find((c) => c.status === 'Flagged for Same-Day Review');
          if (firstFlag) {
            setActiveCallId(firstFlag.id);
            setRightTab('compliance');
          }
          if (window.innerWidth < 1024) setMobileQueueOpen(true);
        }}
      />

      {/* Responsive 3-Pane Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Desktop Left Queue Sidebar */}
        <div className="hidden lg:block w-[290px] xl:w-[308px] shrink-0 h-full">
          <CallQueueSidebar
            calls={calls}
            activeCallId={activeCall.id}
            filter={queueFilter}
            searchQuery={queueSearch}
            onFilterChange={setQueueFilter}
            onSearchChange={setQueueSearch}
            onSelectCall={handleSelectCall}
          />
        </div>

        {/* Mobile Queue Drawer */}
        {mobileQueueOpen && (
          <div className="lg:hidden fixed inset-0 z-40 flex">
            <div className="w-[300px] max-w-[85vw] h-full shadow-2xl">
              <CallQueueSidebar
                calls={calls}
                activeCallId={activeCall.id}
                filter={queueFilter}
                searchQuery={queueSearch}
                onFilterChange={setQueueFilter}
                onSearchChange={setQueueSearch}
                onSelectCall={handleSelectCall}
                onCloseMobile={() => setMobileQueueOpen(false)}
              />
            </div>
            <div
              className="flex-1 bg-slate-950/40"
              onClick={() => setMobileQueueOpen(false)}
              aria-hidden="true"
            />
          </div>
        )}

        {/* Center + Right Workspace */}
        <main className="flex-1 min-w-0 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_428px] lg:grid-cols-[minmax(0,1fr)_390px] h-full overflow-y-auto lg:overflow-hidden">
          <div className="min-h-[420px] lg:min-h-0 lg:h-full overflow-hidden">
            <TranscriptViewer
              call={activeCall}
              highlightedLineId={highlightedLineId}
              highlightTick={highlightTick}
              isAnalyzing={analyzingCallId === activeCall.id}
              onRunAnalysis={() => void runAnalysisForCall(activeCall)}
              onAnnotationClick={(tab) => setRightTab(tab)}
            />
          </div>

          <div className="min-h-[440px] lg:min-h-0 lg:h-full overflow-hidden">
            <IntelligencePanel
              call={activeCall}
              activeTab={rightTab}
              onTabChange={setRightTab}
              rubric={rubric}
              isAnalyzing={analyzingCallId === activeCall.id}
              nextFlaggedCallId={nextFlaggedCallId}
              messages={assistantHistory[activeCall.id] ?? []}
              isAsking={askingCallId === activeCall.id}
              onJumpToLine={handleJumpToLine}
              onRunAnalysis={() => void runAnalysisForCall(activeCall)}
              onUpdateRubric={handleUpdateRubric}
              onMarkReviewed={handleMarkReviewed}
              onEscalate={handleEscalate}
              onAddNote={handleAddNote}
              onSelectCall={(id) => {
                handleSelectCall(id);
                setRightTab('compliance');
              }}
              onCopied={(msg) => showToast(msg)}
              onSendQuestion={(q) => void handleAskQuestion(q)}
            />
          </div>
        </main>
      </div>

      {/* Ingest New Call Modal */}
      <IngestCallModal
        open={ingestOpen}
        onClose={() => setIngestOpen(false)}
        onSubmit={handleIngestSubmit}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow-lg text-xs font-medium max-w-sm"
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-indigo-400 dark:text-indigo-600 shrink-0" />
          )}
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="ml-1 opacity-70 hover:opacity-100 transition-opacity"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
