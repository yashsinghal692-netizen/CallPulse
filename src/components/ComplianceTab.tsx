import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CornerDownRight,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { CallRecord } from '../types/callpulse.ts';

interface ComplianceTabProps {
  call: CallRecord;
  nextFlaggedCallId: string | null;
  onJumpToLine: (lineId: string) => void;
  onMarkReviewed: (note?: string) => void;
  onEscalate: (note?: string) => void;
  onAddNote: (note: string) => void;
  onSelectCall: (callId: string) => void;
}

export function ComplianceTab({
  call,
  nextFlaggedCallId,
  onJumpToLine,
  onMarkReviewed,
  onEscalate,
  onAddNote,
  onSelectCall,
}: ComplianceTabProps) {
  const [noteInput, setNoteInput] = useState('');
  const analysis = call.analysis;
  const flags = analysis?.complianceFlags ?? [];

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = noteInput.trim();
    if (!cleaned) return;
    onAddNote(cleaned);
    setNoteInput('');
  };

  if (!analysis) {
    return (
      <div className="p-6 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-slate-400 mx-auto" />
        <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Compliance scan pending
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
          Run QA analysis on {call.id} to scan for missing recording disclosures, skipped KYC, PCI-DSS risks, unauthorized promises, and dismissive tone.
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-slate-200 dark:divide-slate-800">
      {/* Compliance Summary & Controls */}
      <div className="p-5 space-y-4">
        {flags.length === 0 ? (
          <div className="rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 p-4 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                All 5 compliance checks passed
              </p>
              <p className="text-xs text-emerald-800/90 dark:text-emerald-300/90 leading-relaxed">
                No missing recording disclosure, skipped KYC, PCI-DSS exposure, unauthorized promise, or non-compliant tone detected.
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold text-rose-900 dark:text-rose-200">
                {flags.length} Same-Day Compliance {flags.length === 1 ? 'Flag' : 'Flags'}
              </p>
              <p className="text-xs text-rose-800/90 dark:text-rose-300/90 leading-relaxed">
                {call.escalatedToSupervisor
                  ? 'Escalated to floor supervisor for same-day remediation.'
                  : call.status === 'Reviewed'
                  ? 'Lead marked this flagged call as reviewed.'
                  : 'Routed to the Same-Day Review Queue. Verify evidence below and record your disposition.'}
              </p>
            </div>
          </div>
        )}

        {/* Action controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const trimmed = noteInput.trim();
              onMarkReviewed(trimmed || undefined);
              if (trimmed) setNoteInput('');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{call.status === 'Reviewed' ? 'Reviewed' : 'Mark Reviewed'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const trimmed = noteInput.trim();
              onEscalate(trimmed || undefined);
              if (trimmed) setNoteInput('');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              call.escalatedToSupervisor
                ? 'border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 dark:hover:bg-rose-500/15 dark:hover:text-rose-300'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>
              {call.escalatedToSupervisor ? 'Escalated' : 'Escalate to Supervisor'}
            </span>
          </button>

          {nextFlaggedCallId && nextFlaggedCallId !== call.id && (
            <button
              type="button"
              onClick={() => onSelectCall(nextFlaggedCallId)}
              className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
            >
              <span>Next flagged</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Violation Details */}
      {flags.length > 0 && (
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {flags.map((flag) => {
            const sevClass =
              flag.severity === 'Critical'
                ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                : flag.severity === 'High'
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';

            return (
              <div key={flag.id} className="p-5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {flag.category}
                  </h4>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide shrink-0 ${sevClass}`}
                  >
                    {flag.severity}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {flag.reason}
                </p>

                <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-slate-600 dark:text-slate-300">Policy:</span>{' '}
                  {flag.policyNote}
                </p>

                <div className="space-y-1.5 pt-0.5">
                  {flag.evidence.map((ev, i) => (
                    <button
                      key={`${flag.id}-${i}`}
                      type="button"
                      onClick={() => onJumpToLine(ev.lineId)}
                      className="w-full text-left group rounded-lg bg-rose-50/70 dark:bg-rose-500/10 hover:bg-rose-100/80 dark:hover:bg-rose-500/20 px-3 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
                          <CornerDownRight className="w-3 h-3" />
                          <span>{ev.endLineId ? `${ev.lineId}–${ev.endLineId}` : ev.lineId}</span>
                        </span>
                        <span className="text-[10px] font-medium text-rose-600/80 dark:text-rose-300/80">
                          Jump to line
                        </span>
                      </div>
                      <p className="text-[11.5px] leading-snug text-rose-950/90 dark:text-rose-100/90 italic">
                        “{ev.quote}”
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Review Note & History */}
      <div className="p-5 space-y-4">
        <form onSubmit={handleSaveNote} className="space-y-2">
          <label
            htmlFor="compliance-review-note"
            className="block text-xs font-semibold text-slate-900 dark:text-slate-100"
          >
            Add Review Note
          </label>
          <textarea
            id="compliance-review-note"
            rows={2}
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder="Record coaching commitment, recording redaction ticket, or supervisor follow-up…"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!noteInput.trim()}
              className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium disabled:opacity-40 hover:opacity-90 transition-opacity"
            >
              Save Note
            </button>
          </div>
        </form>

        <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Review Audit Trail ({call.reviewHistory.length})
          </h4>
          {call.reviewHistory.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No lead actions logged yet on this call.
            </p>
          ) : (
            <ul className="space-y-3">
              {call.reviewHistory.map((entry) => (
                <li key={entry.id} className="space-y-0.5 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {entry.action}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{entry.author}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[10px] tabular-nums">{entry.timestamp}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {entry.note}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
