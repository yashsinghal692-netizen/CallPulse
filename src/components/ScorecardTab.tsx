import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CornerDownRight,
  Info,
  MinusCircle,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { DEFAULT_RUBRIC, type CallRecord, type RubricCriterion } from '../types/callpulse.ts';

interface ScorecardTabProps {
  call: CallRecord;
  rubric: RubricCriterion[];
  isAnalyzing: boolean;
  onJumpToLine: (lineId: string) => void;
  onRunAnalysis: () => void;
  onUpdateRubric: (next: RubricCriterion[]) => void;
}

export function ScorecardTab({
  call,
  rubric,
  isAnalyzing,
  onJumpToLine,
  onRunAnalysis,
  onUpdateRubric,
}: ScorecardTabProps) {
  const [rubricOpen, setRubricOpen] = useState(false);
  const [draftRubric, setDraftRubric] = useState<RubricCriterion[]>(rubric);

  const analysis = call.analysis;

  const openRubricEditor = () => {
    setDraftRubric(rubric);
    setRubricOpen((prev) => !prev);
  };

  const draftTotal = draftRubric.reduce((sum, r) => sum + (Number.isFinite(r.maxPoints) ? r.maxPoints : 0), 0);

  const applyRubricAndRerun = () => {
    onUpdateRubric(draftRubric);
    setRubricOpen(false);
  };

  if (!analysis) {
    return (
      <div className="p-6 text-center space-y-4">
        <div className="w-11 h-11 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 inline-flex items-center justify-center">
          <SlidersHorizontal className="w-5 h-5" />
        </div>
        <div className="space-y-1.5">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Ready to score this call
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed">
            Evaluate {call.id} against your {rubric.reduce((s, r) => s + r.maxPoints, 0)}-point QA rubric with exact line-level evidence, compliance checks, and a 2+1 coaching card.
          </p>
        </div>
        <button
          type="button"
          onClick={onRunAnalysis}
          disabled={isAnalyzing}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-xs font-medium text-white transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
          <span>Run QA Analysis</span>
        </button>
      </div>
    );
  }

  const pct = Math.round((analysis.totalScore / Math.max(1, analysis.maxTotalScore)) * 100);
  const barColor =
    pct >= 80
      ? 'bg-emerald-500'
      : pct >= 65
      ? 'bg-amber-500'
      : 'bg-rose-500';
  const scoreColor =
    pct >= 80
      ? 'text-emerald-700 dark:text-emerald-400'
      : pct >= 65
      ? 'text-amber-700 dark:text-amber-400'
      : 'text-rose-700 dark:text-rose-400';

  const sourceLabel =
    analysis.analysisSource === 'gemini'
      ? `AI scored (${analysis.modelName ?? 'Gemini'})`
      : analysis.analysisSource === 'rule-based'
      ? 'Rule-based fallback rubric'
      : 'Pre-loaded sample review';

  return (
    <div className="divide-y divide-slate-200 dark:divide-slate-800">
      {/* Total Score Header */}
      <div className="p-5 space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
              Total QA Score · {sourceLabel}
            </p>
            <div className="flex items-baseline gap-1.5">
              <span className={`font-mono text-3xl font-bold tabular-nums leading-none ${scoreColor}`}>
                {analysis.totalScore}
              </span>
              <span className="font-mono text-sm text-slate-400 dark:text-slate-500 tabular-nums">
                / {analysis.maxTotalScore} pts
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={openRubricEditor}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>Rubric</span>
              {rubricOpen ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
            <button
              type="button"
              onClick={onRunAnalysis}
              disabled={isAnalyzing}
              title="Re-run analysis with current rubric"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3 h-3 ${isAnalyzing ? 'animate-spin' : ''}`} />
              <span>Re-score</span>
            </button>
          </div>
        </div>

        {/* Clean progress meter */}
        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
            style={{ width: `${Math.max(4, Math.min(100, pct))}%` }}
          />
        </div>

        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {analysis.summary}
        </p>

        {analysis.warning && (
          <div className="flex items-start gap-2 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{analysis.warning}</span>
          </div>
        )}

        {/* Collapsible customizable rubric weights */}
        {rubricOpen && (
          <div className="pt-3 mt-1 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Customize Rubric Weights
              </span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  draftTotal === 100
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                Total: {draftTotal} pts
              </span>
            </div>

            <div className="space-y-2">
              {draftRubric.map((crit, idx) => (
                <div key={crit.id} className="flex items-center justify-between gap-3 text-xs">
                  <label
                    htmlFor={`rubric-${crit.id}`}
                    className="text-slate-600 dark:text-slate-300 truncate"
                  >
                    {idx + 1}. {crit.shortLabel}
                  </label>
                  <input
                    id={`rubric-${crit.id}`}
                    type="number"
                    min={5}
                    max={50}
                    step={5}
                    value={crit.maxPoints}
                    onChange={(e) => {
                      const val = Math.max(5, Math.min(50, Number(e.target.value) || 5));
                      setDraftRubric((prev) =>
                        prev.map((item) =>
                          item.id === crit.id ? { ...item, maxPoints: val } : item
                        )
                      );
                    }}
                    className="w-16 h-7 px-2 text-right font-mono tabular-nums rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDraftRubric(DEFAULT_RUBRIC)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset defaults</span>
              </button>
              <button
                type="button"
                onClick={applyRubricAndRerun}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-[11px] font-medium text-white transition-colors"
              >
                Save Weights
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Rubric Breakdown */}
      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
        {analysis.rubricItems.map((item, idx) => {
          const StatusIcon =
            item.status === 'Pass'
              ? CheckCircle2
              : item.status === 'Partial'
              ? MinusCircle
              : AlertCircle;

          const statusClass =
            item.status === 'Pass'
              ? 'text-emerald-700 dark:text-emerald-400'
              : item.status === 'Partial'
              ? 'text-amber-700 dark:text-amber-400'
              : 'text-rose-700 dark:text-rose-400';

          return (
            <div key={item.criterionId} className="px-5 py-4 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {idx + 1}. {item.label}
                  </p>
                  <div className={`inline-flex items-center gap-1 text-[11px] font-medium mt-0.5 ${statusClass}`}>
                    <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.status}</span>
                  </div>
                </div>
                <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap shrink-0">
                  {item.score}
                  <span className="font-normal text-slate-400 dark:text-slate-500">
                    /{item.maxScore}
                  </span>
                </span>
              </div>

              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {item.rationale}
              </p>

              {/* Interactive evidence jump citations */}
              <div className="space-y-1.5">
                {item.evidence.map((ev, evIdx) => {
                  const refLabel = ev.endLineId ? `${ev.lineId}–${ev.endLineId}` : ev.lineId;
                  return (
                    <button
                      key={`${item.criterionId}-${evIdx}`}
                      type="button"
                      onClick={() => onJumpToLine(ev.lineId)}
                      className="w-full text-left group rounded-lg bg-slate-50 dark:bg-slate-800/70 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 px-3 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 tabular-nums">
                          <CornerDownRight className="w-3 h-3" />
                          <span>{refLabel}</span>
                        </span>
                        <span className="text-[10px] font-medium text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-300">
                          Jump to line
                        </span>
                      </div>
                      <p className="text-[11.5px] leading-snug text-slate-600 dark:text-slate-300 italic line-clamp-2">
                        “{ev.quote}”
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
