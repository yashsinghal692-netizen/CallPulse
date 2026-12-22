import { useEffect, useRef, useState } from 'react';
import { CornerDownRight, MessageSquareText, Send } from 'lucide-react';
import type { AssistantMessage, CallRecord } from '../types/callpulse.ts';

interface AskAssistantTabProps {
  call: CallRecord;
  messages: AssistantMessage[];
  isAsking: boolean;
  onSendQuestion: (question: string) => void;
  onJumpToLine: (lineId: string) => void;
}

function renderInlineTokens(
  text: string,
  validLineIds: Set<string>,
  onJumpToLine: (lineId: string) => void
) {
  // Safely tokenize **bold**, *italic*, and line references like L07 without dangerouslySetInnerHTML
  const regex = /(\*\*[^*]+\*\*|`L\d{2}`|\bL\d{2}\b)/g;
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-50">
          {part.slice(2, -2)}
        </strong>
      );
    }
    const cleanId = part.replace(/`/g, '');
    if (/^L\d{2}$/.test(cleanId) && validLineIds.has(cleanId)) {
      return (
        <button
          key={idx}
          type="button"
          onClick={() => onJumpToLine(cleanId)}
          className="inline-flex items-center font-mono text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/20 hover:bg-indigo-100 dark:hover:bg-indigo-500/30 rounded px-1 py-0.2 mx-0.5 tabular-nums transition-colors"
        >
          {cleanId}
        </button>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function AskAssistantTab({
  call,
  messages,
  isAsking,
  onSendQuestion,
  onJumpToLine,
}: AskAssistantTabProps) {
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const validLineIds = new Set(call.transcript.map((l) => l.id));
  const spotlightLine =
    call.analysis?.coachingCard.fix.lineRef ??
    call.analysis?.complianceFlags[0]?.evidence[0]?.lineId ??
    call.transcript[Math.min(5, call.transcript.length - 1)]?.id ??
    'L01';

  const quickPrompts = [
    `How should the agent have handled ${spotlightLine}?`,
    'Draft a 1-on-1 coaching script for this call',
    'Check PCI-DSS and KYC compliance risks',
    'Give me a calm de-escalation rewrite',
  ];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isAsking]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = input.trim();
    if (!cleaned || isAsking) return;
    onSendQuestion(cleaned);
    setInput('');
  };

  return (
    <div className="flex flex-col h-full">
      {/* Intro + Messages */}
      <div className="flex-1 overflow-y-auto pulse-scroll p-5 space-y-4">
        {messages.length === 0 ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                <MessageSquareText className="w-4 h-4" />
                <span>Ask CallPulse</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Ask anything about <span className="font-mono font-medium">{call.id}</span> ({call.queue} · {call.agent.name}). Replies are grounded in this transcript and link directly back to exact lines.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Quick prompts for this call
              </p>
              <div className="flex flex-col gap-2">
                {quickPrompts.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    onClick={() => onSendQuestion(qp)}
                    className="text-left px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-indigo-50 hover:border-indigo-200 dark:hover:bg-indigo-500/15 dark:hover:border-indigo-500/30 text-xs text-slate-700 dark:text-slate-200 transition-colors"
                  >
                    {qp}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={
                  msg.role === 'user'
                    ? 'ml-8 rounded-lg bg-indigo-600 text-white px-3.5 py-2.5 text-xs leading-relaxed'
                    : 'rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 px-3.5 py-3 text-xs leading-relaxed text-slate-700 dark:text-slate-200 space-y-2'
                }
              >
                {msg.role === 'user' ? (
                  <p>{msg.content}</p>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      {msg.content.split('\n').map((line, i) =>
                        line.trim() === '' ? (
                          <div key={i} className="h-1" />
                        ) : (
                          <p key={i}>{renderInlineTokens(line, validLineIds, onJumpToLine)}</p>
                        )
                      )}
                    </div>

                    {msg.citedLines && msg.citedLines.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700 flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] text-slate-400">Referenced:</span>
                        {msg.citedLines.map((id) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => onJumpToLine(id)}
                            className="inline-flex items-center gap-0.5 font-mono text-[10.5px] font-semibold text-indigo-700 dark:text-indigo-400 hover:underline tabular-nums"
                          >
                            <CornerDownRight className="w-3 h-3" />
                            <span>{id}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {msg.warning && (
                      <p className="text-[10.5px] text-amber-700 dark:text-amber-400">
                        {msg.warning}
                      </p>
                    )}
                  </>
                )}
              </div>
            ))}

            {isAsking && (
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2">
                <div className="h-2.5 w-3/4 rounded bg-slate-200 dark:bg-slate-700 animate-pulse" />
                <div className="h-2.5 w-5/6 rounded bg-slate-200 dark:bg-slate-700 animate-pulse" />
                <div className="h-2.5 w-2/3 rounded bg-slate-200 dark:bg-slate-700 animate-pulse" />
              </div>
            )}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={submit}
        className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0"
      >
        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit(e);
              }
            }}
            placeholder={`Ask about ${call.id} (e.g. "${spotlightLine}")…`}
            aria-label="Ask CallPulse a question"
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || isAsking}
            aria-label="Send question"
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white transition-colors shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
