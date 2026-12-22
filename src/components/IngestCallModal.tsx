import { useMemo, useRef, useState } from 'react';
import { FileText, Upload, X } from 'lucide-react';
import { parseTranscriptText } from '../lib/transcriptParser.ts';
import { AGENT_ROSTER, type QueueType } from '../types/callpulse.ts';

interface IngestCallModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    agentName: string;
    queue: QueueType;
    customerLabel: string;
    rawTranscript: string;
    fileName?: string;
  }) => void;
}

const SAMPLE_PASTE_TEMPLATE = `[00:04] Agent: Hello, Horizon Mobile billing support, this is Riya. How can I help you today?
[00:12] Customer: I was charged a $45 late fee even though my autopay is turned on!
[00:22] Agent: I’m sorry about that frustration—let’s take a look right away. Could you confirm your date of birth and billing ZIP code?
[00:31] Customer: March 18, 1988, ZIP 98101.
[00:39] Agent: Thank you, verified. I see your autopay card expired on the 2nd, so the draft bounced and triggered the late fee.
[00:51] Customer: Oh, I didn’t realize I got a new card! Can you waive the $45 fee if I pay the balance now?
[01:02] Agent: Since this is your first missed payment in over a year, I can submit a one-time $45 waiver right now under our loyalty rule. Let me send you the secure link to update your card—please never read card numbers aloud.
[01:17] Customer: Great, I just updated it through the text link and paid!
[01:25] Agent: Awesome! Your late fee waiver ticket is #HM-3310 and will reflect within 24 hours. Is there anything else I can assist with today?
[01:35] Customer: No, thanks for making that quick.
[01:40] Agent: Thanks for calling Horizon Mobile and have a wonderful day!`;

export function IngestCallModal({ open, onClose, onSubmit }: IngestCallModalProps) {
  const [mode, setMode] = useState<'paste' | 'upload'>('paste');
  const [title, setTitle] = useState('');
  const [agentName, setAgentName] = useState(AGENT_ROSTER[0].name);
  const [queue, setQueue] = useState<QueueType>('Telecom');
  const [customerLabel, setCustomerLabel] = useState('');
  const [rawTranscript, setRawTranscript] = useState('');
  const [fileName, setFileName] = useState<string | undefined>(undefined);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const previewLines = useMemo(
    () => parseTranscriptText(rawTranscript, fileName),
    [rawTranscript, fileName]
  );

  if (!open) return null;

  const handleFile = async (file: File | null) => {
    if (!file) return;
    setError('');
    const allowed = /\.(txt|csv|json)$/i;
    if (!allowed.test(file.name)) {
      setError('Please upload a .txt, .csv, or .json transcript file.');
      return;
    }
    if (file.size > 1_000_000) {
      setError('Transcript file must be smaller than 1 MB.');
      return;
    }
    try {
      const content = await file.text();
      setRawTranscript(content);
      setFileName(file.name);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.(txt|csv|json)$/i, '').replace(/[_-]+/g, ' '));
      }
    } catch {
      setError('Could not read the selected file. Try pasting the transcript directly.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (previewLines.length < 2) {
      setError('Please provide at least 2 transcript lines (e.g., "Agent: …" and "Customer: …").');
      return;
    }
    onSubmit({
      title: title.trim() || 'Custom Ingested Call',
      agentName: agentName.trim() || 'Riya Sharma',
      queue,
      customerLabel: customerLabel.trim() || 'Inbound Caller',
      rawTranscript,
      fileName,
    });
    // Reset for next open
    setTitle('');
    setCustomerLabel('');
    setRawTranscript('');
    setFileName(undefined);
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ingest-modal-title"
    >
      <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2
              id="ingest-modal-title"
              className="font-display text-base font-bold text-slate-900 dark:text-slate-50"
            >
              Analyze New Call Transcript
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Paste dialogue or upload a .txt, .csv, or .json file for instant rubric scoring and compliance checks.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto pulse-scroll p-5 space-y-4">
          {/* Metadata row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="ingest-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Call Topic / Title
              </label>
              <input
                id="ingest-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Autopay Late Fee Waiver"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="ingest-agent" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Agent Name
              </label>
              <input
                id="ingest-agent"
                type="text"
                list="agent-roster-list"
                value={agentName}
                onChange={(e) => setAgentName(e.target.value)}
                placeholder="Select or enter agent"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <datalist id="agent-roster-list">
                {AGENT_ROSTER.map((a) => (
                  <option key={a.name} value={a.name} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1">
              <label htmlFor="ingest-queue" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Queue Type
              </label>
              <select
                id="ingest-queue"
                value={queue}
                onChange={(e) => setQueue(e.target.value as QueueType)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="Telecom">Telecom</option>
                <option value="Subscription Apps">Subscription Apps</option>
                <option value="BPO / CX">BPO / CX</option>
                <option value="SaaS Billing">SaaS Billing</option>
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="ingest-customer" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Account / Plan (Optional)
              </label>
              <input
                id="ingest-customer"
                type="text"
                value={customerLabel}
                onChange={(e) => setCustomerLabel(e.target.value)}
                placeholder="e.g., Postpaid Unlimited Plan"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Paste / Upload segmented tabs */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setMode('paste')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
                  mode === 'paste'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Paste Transcript</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('upload')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
                  mode === 'upload'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload File</span>
              </button>
            </div>

            {mode === 'paste' && (
              <button
                type="button"
                onClick={() => {
                  setRawTranscript(SAMPLE_PASTE_TEMPLATE);
                  setFileName(undefined);
                  if (!title.trim()) setTitle('Autopay Late Fee Waiver');
                  if (!customerLabel.trim()) setCustomerLabel('Horizon Mobile Postpaid');
                }}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
              >
                Load sample transcript
              </button>
            )}
          </div>

          {mode === 'paste' ? (
            <div className="space-y-1.5">
              <textarea
                rows={7}
                value={rawTranscript}
                onChange={(e) => {
                  setRawTranscript(e.target.value);
                  setFileName(undefined);
                }}
                placeholder={`[00:04] Agent: Thank you for calling, this call is recorded...\n[00:12] Customer: Hi, I have a question about my bill...`}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
              />
            </div>
          ) : (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handleFile(e.dataTransfer.files?.[0] ?? null);
              }}
              className="rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-6 text-center space-y-2"
            >
              <Upload className="w-6 h-6 text-slate-400 mx-auto" />
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  {fileName ? `Loaded: ${fileName}` : 'Drop a .txt, .csv, or .json transcript here'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  CSV supports columns like <span className="font-mono">timestamp, speaker, text</span>. JSON supports an array of turns.
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.csv,.json,text/plain,text/csv,application/json"
                onChange={(e) => void handleFile(e.target.files?.[0] ?? null)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                Choose File
              </button>
            </div>
          )}

          {/* Live parse preview */}
          {previewLines.length > 0 && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Parsed Preview
                </span>
                <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {previewLines.length} lines ready
                </span>
              </div>
              <div className="max-h-32 overflow-y-auto pulse-scroll space-y-1 text-[11px]">
                {previewLines.slice(0, 6).map((line) => (
                  <div key={line.id} className="flex items-start gap-2">
                    <span className="font-mono text-slate-400 tabular-nums shrink-0">{line.id}</span>
                    <span
                      className={`font-semibold shrink-0 ${
                        line.speaker === 'Agent'
                          ? 'text-indigo-600 dark:text-indigo-400'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {line.speaker}:
                    </span>
                    <span className="text-slate-700 dark:text-slate-300 truncate">{line.text}</span>
                  </div>
                ))}
                {previewLines.length > 6 && (
                  <p className="text-slate-400 pl-7">…and {previewLines.length - 6} more lines</p>
                )}
              </div>
            </div>
          )}

          {error && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
          )}

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-medium text-white transition-colors"
            >
              Add & Analyze Call
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
