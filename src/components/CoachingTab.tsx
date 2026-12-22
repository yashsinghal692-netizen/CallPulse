import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  CornerDownRight,
  Lightbulb,
  Quote,
} from 'lucide-react';
import { formatCoachingSummaryText } from '../lib/transcriptParser.ts';
import type { CallRecord } from '../types/callpulse.ts';

interface CoachingTabProps {
  call: CallRecord;
  onJumpToLine: (lineId: string) => void;
  onCopied: (label: string) => void;
}

export function CoachingTab({ call, onJumpToLine, onCopied }: CoachingTabProps) {
  const [format, setFormat] = useState<'slack' | 'email'>('slack');
  const [copied, setCopied] = useState(false);

  const analysis = call.analysis;

  if (!analysis) {
    return (
      <div className="p-6 text-center space-y-2">
        <Lightbulb className="w-8 h-8 text-slate-400 mx-auto" />
        <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Coaching card not generated yet
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
          Run QA analysis to build {call.agent.name}’s 2 Strengths + 1 Fix coaching card with a rewritten script.
        </p>
      </div>
    );
  }

  const card = analysis.coachingCard;

  const handleCopy = async () => {
    const text = formatCoachingSummaryText(call, card, format);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback copy via textarea for restricted iframe clipboard permissions
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    onCopied(format === 'slack' ? 'Coaching summary copied for Slack/Teams' : 'Coaching email draft copied');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="p-5 space-y-5">
      {/* Coaching Card Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-full text-xs font-bold inline-flex items-center justify-center shrink-0 ${call.agent.accentHue}`}
          >
            {call.agent.initials}
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-50 truncate">
              {call.agent.name}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {call.agent.team} · Focus: {card.focusMetric}
            </p>
          </div>
        </div>
        <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
          {analysis.totalScore}/{analysis.maxTotalScore}
        </span>
      </div>

      {/* Format toggle + Copy button */}
      <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]">
          <button
            type="button"
            onClick={() => setFormat('slack')}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 ${
              format === 'slack'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Slack / Teams
          </button>
          <button
            type="button"
            onClick={() => setFormat('email')}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 ${
              format === 'email'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Email Draft
          </button>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            copied
              ? 'bg-emerald-600 text-white'
              : 'bg-indigo-600 hover:bg-indigo-700 text-white'
          }`}
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy Coaching Summary'}</span>
        </button>
      </div>

      {/* 2 Specific Strengths */}
      <div className="space-y-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="w-4 h-4" />
          <span>2 Specific Strengths</span>
        </div>

        <div className="divide-y divide-emerald-100 dark:divide-emerald-500/20 rounded-lg border border-emerald-200 dark:border-emerald-500/25 bg-emerald-50/50 dark:bg-emerald-500/5">
          {card.strengths.map((st, idx) => (
            <div key={idx} className="p-3.5 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                  {idx + 1}. {st.title}
                </p>
                <button
                  type="button"
                  onClick={() => onJumpToLine(st.lineRef)}
                  className="inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline tabular-nums shrink-0"
                >
                  <CornerDownRight className="w-3 h-3" />
                  <span>{st.lineRef}</span>
                </button>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {st.detail}
              </p>
              <p className="text-[11.5px] italic text-emerald-900/80 dark:text-emerald-200/80">
                “{st.quote}”
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* 1 Thing to Fix */}
      <div className="space-y-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
          <Lightbulb className="w-4 h-4" />
          <span>1 Thing to Fix</span>
        </div>

        <div className="rounded-lg border border-amber-200 dark:border-amber-500/25 bg-amber-50/60 dark:bg-amber-500/5 p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <h4 className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 leading-snug">
              {card.fix.title}
            </h4>
            <button
              type="button"
              onClick={() => onJumpToLine(card.fix.lineRef)}
              className="inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline tabular-nums shrink-0"
            >
              <CornerDownRight className="w-3 h-3" />
              <span>{card.fix.lineRef}</span>
            </button>
          </div>

          <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            {card.fix.issue}
          </p>

          <div className="space-y-1">
            <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
              Original phrasing ({card.fix.lineRef})
            </p>
            <p className="text-xs italic text-slate-600 dark:text-slate-400 line-through decoration-rose-400/70">
              “{card.fix.originalQuote}”
            </p>
          </div>

          <div className="rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-500/30 p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-400">
              <Quote className="w-3.5 h-3.5" />
              <span>Say this instead</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-100 font-medium">
              “{card.fix.sayThisInstead}”
            </p>
          </div>

          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-300">Expected impact:</span>{' '}
            {card.fix.impactNote}
          </p>
        </div>
      </div>
    </div>
  );
}
