import { Menu, Moon, Plus, Radio, Sun } from 'lucide-react';

interface TopHeaderProps {
  reviewedCount: number;
  totalCount: number;
  avgScore: number | null;
  flaggedCount: number;
  isDark: boolean;
  onToggleTheme: () => void;
  onSimulateCall: () => void;
  onOpenIngest: () => void;
  onOpenMobileQueue: () => void;
  onFilterFlagged: () => void;
}

export function TopHeader({
  reviewedCount,
  totalCount,
  avgScore,
  flaggedCount,
  isDark,
  onToggleTheme,
  onSimulateCall,
  onOpenIngest,
  onOpenMobileQueue,
  onFilterFlagged,
}: TopHeaderProps) {
  return (
    <header className="h-14 shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 lg:px-5 flex items-center justify-between gap-4">
      {/* Left: Mobile menu + Single-line CallPulse wordmark */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onOpenMobileQueue}
          aria-label="Open call queue"
          className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="24" height="24" rx="6" className="fill-indigo-600" />
            <path
              d="M4.5 12.5H7.5L9.6 7.5L12.6 16.5L14.8 10.5L16.5 12.5H19.5"
              stroke="white"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-display font-bold text-[17px] tracking-tight text-slate-900 dark:text-slate-50">
            CallPulse
          </span>
        </div>
      </div>

      {/* Center: Compact unboxed Peak-Shift KPI strip */}
      <div className="hidden md:flex items-center gap-6 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-baseline gap-2 whitespace-nowrap shrink-0">
          <span>Calls Reviewed</span>
          <span className="font-mono font-semibold text-sm text-slate-900 dark:text-slate-100 tabular-nums">
            {reviewedCount}
            <span className="text-slate-400 dark:text-slate-500 font-normal">/{totalCount}</span>
          </span>
        </div>

        <span className="h-4 w-px bg-slate-200 dark:bg-slate-800" aria-hidden="true" />

        <div className="flex items-baseline gap-2 whitespace-nowrap shrink-0">
          <span>Avg QA Score</span>
          <span className="font-mono font-semibold text-sm text-slate-900 dark:text-slate-100 tabular-nums">
            {avgScore !== null ? `${avgScore}` : '—'}
            {avgScore !== null && (
              <span className="text-slate-400 dark:text-slate-500 font-normal">/100</span>
            )}
          </span>
        </div>

        <span className="h-4 w-px bg-slate-200 dark:bg-slate-800" aria-hidden="true" />

        <button
          type="button"
          onClick={onFilterFlagged}
          className="flex items-baseline gap-2 whitespace-nowrap shrink-0 hover:opacity-80 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded"
        >
          <span>Same-Day Flags</span>
          <span
            className={`font-mono font-semibold text-sm tabular-nums ${
              flaggedCount > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {flaggedCount}
          </span>
        </button>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onSimulateCall}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <Radio className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          <span className="hidden sm:inline">Simulate Peak Call</span>
          <span className="sm:hidden">Simulate</span>
        </button>

        <button
          type="button"
          onClick={onOpenIngest}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Analyze New Call</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
}
