import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lightbulb,
  Play,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { CallRecord } from '../types/callpulse.ts';

export type LineHighlightKind = 'compliance' | 'fix' | 'strength';

export interface LineAnnotation {
  kind: LineHighlightKind;
  label: string;
  targetTab: 'scorecard' | 'compliance' | 'coaching';
}

interface TranscriptViewerProps {
  call: CallRecord;
  highlightedLineId: string | null;
  highlightTick: number;
  isAnalyzing: boolean;
  onRunAnalysis: () => void;
  onAnnotationClick: (tab: 'scorecard' | 'compliance' | 'coaching') => void;
}

type HighlightFilter = 'all' | 'compliance' | 'fix' | 'strength';

export function TranscriptViewer({
  call,
  highlightedLineId,
  highlightTick,
  isAnalyzing,
  onRunAnalysis,
  onAnnotationClick,
}: TranscriptViewerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [speakerFilter, setSpeakerFilter] = useState<'all' | 'Agent' | 'Customer'>('all');
  const [highlightFilter, setHighlightFilter] = useState<HighlightFilter>('all');
  const lineRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  // Reset search when switching calls
  useEffect(() => {
    setSearchQuery('');
    setSpeakerFilter('all');
    setHighlightFilter('all');
  }, [call.id]);

  // Smooth jump-to-line scroll when evidence citation is clicked
  useEffect(() => {
    if (!highlightedLineId) return;
    const node = lineRefs.current.get(highlightedLineId);
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedLineId, highlightTick, call.id]);

  // Map transcript lines to semantic annotations derived from the QA analysis
  const annotationsByLine = useMemo(() => {
    const map = new Map<string, LineAnnotation[]>();
    const add = (lineId: string, ann: LineAnnotation) => {
      const existing = map.get(lineId) ?? [];
      if (!existing.some((e) => e.kind === ann.kind && e.label === ann.label)) {
        map.set(lineId, [...existing, ann]);
      }
    };

    const analysis = call.analysis;
    if (!analysis) return map;

    analysis.complianceFlags.forEach((flag) => {
      flag.evidence.forEach((ev) => {
        add(ev.lineId, {
          kind: 'compliance',
          label: `${flag.severity}: ${flag.category}`,
          targetTab: 'compliance',
        });
      });
    });

    // 1 Fix highlight
    add(analysis.coachingCard.fix.lineRef, {
      kind: 'fix',
      label: `Coaching Fix: ${analysis.coachingCard.fix.title}`,
      targetTab: 'coaching',
    });

    // 2 Strengths highlights
    analysis.coachingCard.strengths.forEach((st) => {
      add(st.lineRef, {
        kind: 'strength',
        label: `Strength: ${st.title}`,
        targetTab: 'coaching',
      });
    });

    // Partial rubric evidence as fixable when not already flagged
    analysis.rubricItems.forEach((item) => {
      if (item.status === 'Partial') {
        item.evidence.forEach((ev) => {
          const existing = map.get(ev.lineId) ?? [];
          if (!existing.some((e) => e.kind === 'compliance' || e.kind === 'fix')) {
            add(ev.lineId, {
              kind: 'fix',
              label: `Partial: ${item.label} (${item.score}/${item.maxScore})`,
              targetTab: 'scorecard',
            });
          }
        });
      }
    });

    return map;
  }, [call.analysis]);

  const counts = useMemo(() => {
    let compliance = 0;
    let fix = 0;
    let strength = 0;
    annotationsByLine.forEach((anns) => {
      if (anns.some((a) => a.kind === 'compliance')) compliance += 1;
      else if (anns.some((a) => a.kind === 'fix')) fix += 1;
      else if (anns.some((a) => a.kind === 'strength')) strength += 1;
    });
    return { compliance, fix, strength };
  }, [annotationsByLine]);

  const visibleLines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return call.transcript.filter((line) => {
      if (speakerFilter !== 'all' && line.speaker !== speakerFilter) return false;
      if (highlightFilter !== 'all') {
        const anns = annotationsByLine.get(line.id) ?? [];
        if (!anns.some((a) => a.kind === highlightFilter)) return false;
      }
      if (!q) return true;
      return (
        line.text.toLowerCase().includes(q) ||
        line.id.toLowerCase().includes(q) ||
        line.speaker.toLowerCase().includes(q)
      );
    });
  }, [call.transcript, searchQuery, speakerFilter, highlightFilter, annotationsByLine]);

  const renderHighlightedText = (text: string) => {
    const q = searchQuery.trim();
    if (!q) return text;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
    return parts.map((part, idx) =>
      part.toLowerCase() === q.toLowerCase() ? (
        <mark
          key={idx}
          className="bg-amber-200 dark:bg-amber-500/40 text-slate-900 dark:text-slate-50 rounded px-0.5"
        >
          {part}
        </mark>
      ) : (
        <span key={idx}>{part}</span>
      )
    );
  };

  return (
    <section className="flex flex-col h-full min-w-0 bg-slate-50 dark:bg-slate-950">
      {/* Call header bar */}
      <div className="px-5 py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
              <span className="font-mono font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                {call.id}
              </span>
              <span aria-hidden="true">·</span>
              <span>{call.queue}</span>
              <span aria-hidden="true">·</span>
              <span>{call.channel}</span>
              <span aria-hidden="true">·</span>
              <span>{call.isSample ? 'Sample / Simulated' : 'Custom Upload'}</span>
            </div>
            <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-snug">
              {call.title}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
              <span className="text-slate-700 dark:text-slate-200 font-medium">
                {call.agent.name}
              </span>
              <span aria-hidden="true">·</span>
              <span>{call.customerLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{call.duration}</span>
              <span aria-hidden="true">·</span>
              <span>{call.timestamp}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  call.sentiment === 'Escalated'
                    ? 'text-rose-600 dark:text-rose-400 font-medium'
                    : call.sentiment === 'Frustrated'
                    ? 'text-amber-600 dark:text-amber-400 font-medium'
                    : call.sentiment === 'Positive'
                    ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                    : 'text-slate-600 dark:text-slate-300 font-medium'
                }
              >
                {call.sentiment} sentiment
              </span>
            </div>
          </div>

          {!call.analysis && !isAnalyzing && (
            <button
              type="button"
              onClick={onRunAnalysis}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Run QA Analysis</span>
            </button>
          )}
        </div>

        {/* Transcript search + filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search transcript or line ID…"
              aria-label="Search transcript"
              className="w-full h-8 pl-8 pr-7 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear transcript search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Speaker segmented filter */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]">
            {(['all', 'Agent', 'Customer'] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSpeakerFilter(sp)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 ${
                  speakerFilter === sp
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {sp === 'all' ? 'All speakers' : sp}
              </button>
            ))}
          </div>

          {/* Interactive highlight legend toggles */}
          {call.analysis && (
            <div className="flex flex-wrap items-center gap-1 text-[11px] ml-auto">
              <button
                type="button"
                onClick={() => setHighlightFilter(highlightFilter === 'strength' ? 'all' : 'strength')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                  highlightFilter === 'strength'
                    ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
                    : 'bg-transparent border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                <span>Strength ({counts.strength})</span>
              </button>

              <button
                type="button"
                onClick={() => setHighlightFilter(highlightFilter === 'fix' ? 'all' : 'fix')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                  highlightFilter === 'fix'
                    ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300'
                    : 'bg-transparent border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Lightbulb className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                <span>Fixable ({counts.fix})</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setHighlightFilter(highlightFilter === 'compliance' ? 'all' : 'compliance')
                }
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                  highlightFilter === 'compliance'
                    ? 'bg-rose-50 dark:bg-rose-500/20 border-rose-300 dark:border-rose-500/40 text-rose-800 dark:text-rose-300'
                    : 'bg-transparent border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <AlertTriangle className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                <span>Compliance ({counts.compliance})</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Pending banner if unreviewed */}
      {!call.analysis && !isAnalyzing && (
        <div className="mx-5 mt-4 px-4 py-3 rounded-lg border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <p className="text-xs text-indigo-950 dark:text-indigo-100">
              This transcript is queued for review. Run QA analysis to generate line-level scores, compliance checks, and a 2+1 coaching card.
            </p>
          </div>
          <button
            type="button"
            onClick={onRunAnalysis}
            className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:underline whitespace-nowrap shrink-0"
          >
            Analyze now →
          </button>
        </div>
      )}

      {/* Transcript lines */}
      <div className="flex-1 overflow-y-auto pulse-scroll px-5 py-4 space-y-2">
        {visibleLines.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No transcript lines match your filter
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Clear the search box or switch speaker/highlight filters to view the full call.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSpeakerFilter('all');
                setHighlightFilter('all');
              }}
              className="mt-1 inline-flex items-center px-3 py-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 rounded-lg transition-colors"
            >
              Show all {call.transcript.length} lines
            </button>
          </div>
        ) : (
          visibleLines.map((line) => {
            const anns = annotationsByLine.get(line.id) ?? [];
            const primaryKind: LineHighlightKind | null = anns.some((a) => a.kind === 'compliance')
              ? 'compliance'
              : anns.some((a) => a.kind === 'fix')
              ? 'fix'
              : anns.some((a) => a.kind === 'strength')
              ? 'strength'
              : null;

            const isJumped = highlightedLineId === line.id;
            const isAgent = line.speaker === 'Agent';

            const surfaceClass =
              primaryKind === 'compliance'
                ? 'bg-rose-50/90 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30'
                : primaryKind === 'fix'
                ? 'bg-amber-50/90 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30'
                : primaryKind === 'strength'
                ? 'bg-emerald-50/90 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30'
                : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800';

            return (
              <div
                key={`${line.id}-${isJumped ? highlightTick : 0}`}
                data-line-id={line.id}
                ref={(el) => {
                  if (el) lineRefs.current.set(line.id, el);
                  else lineRefs.current.delete(line.id);
                }}
                className={`rounded-lg border px-3.5 py-3 transition-colors ${surfaceClass} ${
                  isJumped ? 'ring-2 ring-indigo-500 line-jump-active' : ''
                }`}
              >
                <div className="flex items-start gap-3">
                  {/* Line ID & timestamp */}
                  <div className="flex flex-col items-end shrink-0 w-12 pt-0.5 select-none">
                    <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                      {line.id}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                      {line.timestamp}
                    </span>
                  </div>

                  {/* Speaker + dialogue */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className={`text-xs font-semibold ${
                          isAgent
                            ? 'text-indigo-700 dark:text-indigo-400'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {isAgent ? `Agent · ${call.agent.name.split(' ')[0]}` : line.speaker}
                      </span>
                    </div>
                    <p className="text-[13.5px] leading-relaxed text-slate-800 dark:text-slate-200">
                      {renderHighlightedText(line.text)}
                    </p>

                    {/* Inline semantic callout links */}
                    {anns.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-black/5 dark:border-white/5 flex flex-wrap gap-x-4 gap-y-1">
                        {anns.map((ann, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => onAnnotationClick(ann.targetTab)}
                            className={`inline-flex items-center gap-1 text-[11px] font-medium hover:underline transition-opacity ${
                              ann.kind === 'compliance'
                                ? 'text-rose-700 dark:text-rose-400'
                                : ann.kind === 'fix'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {ann.kind === 'compliance' ? (
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                            ) : ann.kind === 'fix' ? (
                              <Lightbulb className="w-3 h-3 shrink-0" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                            )}
                            <span>{ann.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
