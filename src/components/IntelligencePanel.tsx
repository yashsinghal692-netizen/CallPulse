import {
  ClipboardCheck,
  Lightbulb,
  MessageSquareText,
  ShieldAlert,
} from 'lucide-react';
import type {
  AssistantMessage,
  CallRecord,
  RubricCriterion,
} from '../types/callpulse.ts';
import { AskAssistantTab } from './AskAssistantTab.tsx';
import { CoachingTab } from './CoachingTab.tsx';
import { ComplianceTab } from './ComplianceTab.tsx';
import { ScorecardTab } from './ScorecardTab.tsx';

export type RightTab = 'scorecard' | 'compliance' | 'coaching' | 'assistant';

interface IntelligencePanelProps {
  call: CallRecord;
  activeTab: RightTab;
  onTabChange: (tab: RightTab) => void;
  rubric: RubricCriterion[];
  isAnalyzing: boolean;
  nextFlaggedCallId: string | null;
  messages: AssistantMessage[];
  isAsking: boolean;
  onJumpToLine: (lineId: string) => void;
  onRunAnalysis: () => void;
  onUpdateRubric: (next: RubricCriterion[]) => void;
  onMarkReviewed: (note?: string) => void;
  onEscalate: (note?: string) => void;
  onAddNote: (note: string) => void;
  onSelectCall: (callId: string) => void;
  onCopied: (label: string) => void;
  onSendQuestion: (question: string) => void;
}

function AnalysisSkeleton() {
  return (
    <div className="p-5 space-y-5" aria-label="Analyzing call transcript">
      <div className="space-y-2.5">
        <div className="h-3 w-28 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-8 w-32 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-3 w-full rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
        <div className="h-3 w-4/5 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
      </div>
      <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="space-y-2">
            <div className="flex justify-between gap-4">
              <div className="h-3.5 w-48 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
              <div className="h-3.5 w-12 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
            </div>
            <div className="h-3 w-full rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
            <div className="h-12 w-full rounded-lg bg-slate-100 dark:bg-slate-800/50 animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function IntelligencePanel({
  call,
  activeTab,
  onTabChange,
  rubric,
  isAnalyzing,
  nextFlaggedCallId,
  messages,
  isAsking,
  onJumpToLine,
  onRunAnalysis,
  onUpdateRubric,
  onMarkReviewed,
  onEscalate,
  onAddNote,
  onSelectCall,
  onCopied,
  onSendQuestion,
}: IntelligencePanelProps) {
  const flagCount = call.analysis?.complianceFlags.length ?? 0;

  const tabs: Array<{ id: RightTab; label: string; icon: typeof ClipboardCheck; count?: number }> = [
    { id: 'scorecard', label: 'Scorecard', icon: ClipboardCheck },
    { id: 'compliance', label: 'Compliance', icon: ShieldAlert, count: flagCount },
    { id: 'coaching', label: 'Coaching', icon: Lightbulb },
    { id: 'assistant', label: 'Ask', icon: MessageSquareText },
  ];

  return (
    <aside className="flex flex-col h-full min-w-0 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800">
      {/* Tab bar */}
      <nav
        aria-label="Intelligence Panel tabs"
        className="grid grid-cols-4 border-b border-slate-200 dark:border-slate-800 shrink-0 px-2 pt-2 bg-white dark:bg-slate-900"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`relative pb-2.5 pt-1.5 px-1 flex items-center justify-center gap-1 text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 rounded-t-md ${
                active
                  ? 'text-indigo-700 dark:text-indigo-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && tab.count > 0 && (
                <span className="font-mono text-[10px] font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                  {tab.count}
                </span>
              )}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-2 right-2 h-0.5 rounded-t bg-indigo-600 dark:bg-indigo-400"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Active tab body */}
      <div className={`flex-1 min-h-0 ${activeTab === 'assistant' ? 'overflow-hidden' : 'overflow-y-auto pulse-scroll'}`}>
        {isAnalyzing && activeTab !== 'assistant' ? (
          <AnalysisSkeleton />
        ) : activeTab === 'scorecard' ? (
          <ScorecardTab
            call={call}
            rubric={rubric}
            isAnalyzing={isAnalyzing}
            onJumpToLine={onJumpToLine}
            onRunAnalysis={onRunAnalysis}
            onUpdateRubric={onUpdateRubric}
          />
        ) : activeTab === 'compliance' ? (
          <ComplianceTab
            call={call}
            nextFlaggedCallId={nextFlaggedCallId}
            onJumpToLine={onJumpToLine}
            onMarkReviewed={onMarkReviewed}
            onEscalate={onEscalate}
            onAddNote={onAddNote}
            onSelectCall={onSelectCall}
          />
        ) : activeTab === 'coaching' ? (
          <CoachingTab
            call={call}
            onJumpToLine={onJumpToLine}
            onCopied={onCopied}
          />
        ) : (
          <AskAssistantTab
            call={call}
            messages={messages}
            isAsking={isAsking}
            onSendQuestion={onSendQuestion}
            onJumpToLine={onJumpToLine}
          />
        )}
      </div>
    </aside>
  );
}
