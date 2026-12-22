import { AlertTriangle, CheckCircle2, Clock, Search, X } from 'lucide-react';
import type { CallRecord } from '../types/callpulse.ts';

export type QueueFilter = 'all' | 'flagged' | 'pending' | 'reviewed';

interface CallQueueSidebarProps {
  calls: CallRecord[];
  activeCallId: string;
  filter: QueueFilter;
  searchQuery: string;
  onFilterChange: (filter: QueueFilter) => void;
  onSearchChange: (q: string) => void;
  onSelectCall: (callId: string) => void;
  onCloseMobile?: () => void;
}

export function CallQueueSidebar({
  calls,
  activeCallId,
  filter,
  searchQuery,
  onFilterChange,
  onSearchChange,
  onSelectCall,
  onCloseMobile,
}: CallQueueSidebarProps) {
  const counts = {
    all: calls.length,
    flagged: calls.filter((c) => c.status === 'Flagged for Same-Day Review').length,
    pending: calls.filter((c) => c.status === 'Pending Review').length,
    reviewed: calls.filter((c) => c.status === 'Reviewed').length,
  };

  const filteredCalls = calls.filter((call) => {
    if (filter === 'flagged' && call.status !== 'Flagged for Same-Day Review') return false;
    if (filter === 'pending' && call.status !== 'Pending Review') return false;
    if (filter === 'reviewed' && call.status !== 'Reviewed') return false;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      call.id.toLowerCase().includes(q) ||
      call.title.toLowerCase().includes(q) ||
      call.agent.name.toLowerCase().includes(q) ||
      call.queue.toLowerCase().includes(q) ||
      call.customerLabel.toLowerCase().includes(q)
    );
  });

  const tabs: Array<{ id: QueueFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'flagged', label: 'Flags', count: counts.flagged },
    { id: 'pending', label: 'Pending', count: counts.pending },
    { id: 'reviewed', label: 'Reviewed', count: counts.reviewed },
  ];

  return (
    <aside className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      <div className="px-4 pt-4 pb-3 border-b border-slate-200 dark:border-slate-800 space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Peak-Shift Queue
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {counts.flagged} same-day {counts.flagged === 1 ? 'flag' : 'flags'} · {counts.pending} pending
            </p>
          </div>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close call queue"
              className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search agent, ID, topic…"
            aria-label="Search calls"
            className="w-full h-8 pl-8 pr-7 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Segmented filter tabs */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {tabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onFilterChange(tab.id)}
                className={`px-1.5 py-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    tab.id === 'flagged' && tab.count > 0 && !active
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Queue list */}
      <div className="flex-1 overflow-y-auto pulse-scroll divide-y divide-slate-100 dark:divide-slate-800/80">
        {filteredCalls.length === 0 ? (
          <div className="p-6 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No calls match</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Adjust your search or switch filter tabs to view other calls.
            </p>
            <button
              type="button"
              onClick={() => {
                onFilterChange('all');
                onSearchChange('');
              }}
              className="mt-1 inline-flex items-center px-3 py-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 rounded-lg transition-colors"
            >
              Reset filters
            </button>
          </div>
        ) : (
          filteredCalls.map((call) => {
            const isActive = call.id === activeCallId;
            const score = call.analysis?.totalScore ?? null;
            const isFlagged = call.status === 'Flagged for Same-Day Review';
            const isPending = call.status === 'Pending Review';
            const flagCount = call.analysis?.complianceFlags.length ?? 0;

            return (
              <button
                key={call.id}
                type="button"
                onClick={() => {
                  onSelectCall(call.id);
                  onCloseMobile?.();
                }}
                className={`w-full text-left px-4 py-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 ${
                  isActive
                    ? 'bg-indigo-50/75 dark:bg-indigo-500/10'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                {/* Row 1: ID + Queue + Score */}
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 min-w-0 truncate">
                    <span className="font-mono font-medium text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                      {call.id}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{call.queue}</span>
                  </div>

                  {score !== null ? (
                    <span
                      className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${
                        score >= 80
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : score >= 65
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {score}
                      <span className="font-normal text-slate-400 dark:text-slate-500">/100</span>
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400 shrink-0">
                      Unscored
                    </span>
                  )}
                </div>

                {/* Row 2: Title */}
                <p
                  className={`text-[13px] font-semibold leading-snug mb-1.5 truncate ${
                    isActive
                      ? 'text-indigo-950 dark:text-indigo-100'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {call.title}
                </p>

                {/* Row 3: Agent metadata */}
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
                  <span
                    className={`w-5 h-5 rounded-full text-[10px] font-semibold inline-flex items-center justify-center shrink-0 ${call.agent.accentHue}`}
                    aria-hidden="true"
                  >
                    {call.agent.initials}
                  </span>
                  <span className="truncate text-slate-700 dark:text-slate-300">{call.agent.name}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] tabular-nums shrink-0">{call.duration}</span>
                </div>

                {/* Row 4: Status line (unboxed semantic icon + text) */}
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  {isFlagged ? (
                    <span className="inline-flex items-center gap-1 font-medium text-rose-700 dark:text-rose-400">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      <span className="truncate">
                        Same-Day Flag{flagCount > 1 ? ` (${flagCount})` : ''}
                      </span>
                    </span>
                  ) : isPending ? (
                    <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>Pending Review</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      <span>Reviewed</span>
                    </span>
                  )}

                  {call.isSimulatedIncoming ? (
                    <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium shrink-0">
                      New · Sample
                    </span>
                  ) : call.isSample ? (
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
                      Sample
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
                      Custom
                    </span>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
