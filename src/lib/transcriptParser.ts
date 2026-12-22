import type { CoachingCard, CallRecord, SpeakerRole, TranscriptLine } from '../types/callpulse.ts';

function formatSeconds(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function normalizeSpeaker(raw: string): SpeakerRole {
  const lower = raw.trim().toLowerCase();
  if (
    lower.includes('agent') ||
    lower.includes('rep') ||
    lower.includes('advisor') ||
    lower.includes('support') ||
    lower.includes('specialist') ||
    lower.includes('associate')
  ) {
    return 'Agent';
  }
  if (
    lower.includes('system') ||
    lower.includes('ivr') ||
    lower.includes('auto') ||
    lower.includes('recording')
  ) {
    return 'System';
  }
  return 'Customer';
}

function parseCsvLine(row: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < row.length; i += 1) {
    const ch = row[i];
    if (ch === '"') {
      if (inQuotes && row[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseTranscriptText(rawInput: string, fileName?: string): TranscriptLine[] {
  const trimmed = rawInput.trim();
  if (!trimmed) return [];

  const ext = fileName?.split('.').pop()?.toLowerCase();

  // JSON array or { transcript: [...] }
  if (ext === 'json' || trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { transcript?: unknown[] }).transcript)
        ? (parsed as { transcript: unknown[] }).transcript
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { lines?: unknown[] }).lines)
        ? (parsed as { lines: unknown[] }).lines
        : null;

      if (list && list.length > 0) {
        return list
          .map((item, idx) => {
            if (typeof item === 'string') {
              return {
                id: `L${String(idx + 1).padStart(2, '0')}`,
                timestamp: formatSeconds(idx * 18),
                speaker: (idx % 2 === 0 ? 'Agent' : 'Customer') as SpeakerRole,
                text: item.trim(),
              };
            }
            if (item && typeof item === 'object') {
              const obj = item as Record<string, unknown>;
              const text = String(obj.text ?? obj.message ?? obj.utterance ?? obj.content ?? '').trim();
              if (!text) return null;
              const rawSpeaker = String(obj.speaker ?? obj.role ?? obj.author ?? (idx % 2 === 0 ? 'Agent' : 'Customer'));
              const rawTs = typeof obj.timestamp === 'string' && obj.timestamp.trim()
                ? obj.timestamp.trim()
                : formatSeconds(idx * 18);
              return {
                id: `L${String(idx + 1).padStart(2, '0')}`,
                timestamp: rawTs,
                speaker: normalizeSpeaker(rawSpeaker),
                text,
              };
            }
            return null;
          })
          .filter((item): item is TranscriptLine => item !== null);
      }
    } catch {
      // Fall through to line-by-line parser
    }
  }

  const rawLines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (rawLines.length === 0) return [];

  // CSV format detection
  if (ext === 'csv' || (rawLines.length >= 2 && rawLines[0].includes(',') && /speaker|text|message|timestamp/i.test(rawLines[0]))) {
    const headers = parseCsvLine(rawLines[0]).map((h) => h.toLowerCase());
    const hasHeader = headers.some((h) =>
      ['speaker', 'role', 'text', 'message', 'utterance', 'transcript', 'timestamp', 'line'].includes(h)
    );
    const dataRows = hasHeader ? rawLines.slice(1) : rawLines;

    const speakerIdx = hasHeader ? headers.findIndex((h) => h.includes('speaker') || h.includes('role') || h.includes('author')) : 1;
    const textIdx = hasHeader ? headers.findIndex((h) => h.includes('text') || h.includes('message') || h.includes('utterance') || h.includes('transcript')) : 2;
    const tsIdx = hasHeader ? headers.findIndex((h) => h.includes('time') || h.includes('ts')) : 0;

    const parsedRows: TranscriptLine[] = [];
    dataRows.forEach((row, idx) => {
      const cols = parseCsvLine(row);
      const fallbackText = cols[cols.length - 1] ?? '';
      const text = (textIdx >= 0 && cols[textIdx] ? cols[textIdx] : fallbackText).trim();
      if (!text) return;
      const speakerRaw = speakerIdx >= 0 && cols[speakerIdx] ? cols[speakerIdx] : idx % 2 === 0 ? 'Agent' : 'Customer';
      const tsRaw = tsIdx >= 0 && cols[tsIdx] && /^\d{1,2}:\d{2}$/.test(cols[tsIdx])
        ? cols[tsIdx]
        : formatSeconds(idx * 18);
      parsedRows.push({
        id: `L${String(parsedRows.length + 1).padStart(2, '0')}`,
        timestamp: tsRaw,
        speaker: normalizeSpeaker(speakerRaw),
        text,
      });
    });

    if (parsedRows.length > 0) return parsedRows;
  }

  // Plain-text multi-turn parser
  // Supports:
  //   [00:12] Agent: Hello...
  //   00:12 Agent: Hello...
  //   L01 [00:12] Agent: Hello...
  //   Agent: Hello...
  const pattern = /^(?:L\d+\s+)?(?:\[?(\d{1,2}:\d{2})\]?\s*[-–|]?\s*)?(Agent|Customer|Caller|Rep|Advisor|Support|Specialist|System|IVR|Associate)(?:\s*\([^)]*\))?\s*:\s*(.+)$/i;

  const lines: TranscriptLine[] = [];
  rawLines.forEach((line, idx) => {
    const match = line.match(pattern);
    if (match) {
      const [, ts, speaker, text] = match;
      lines.push({
        id: `L${String(lines.length + 1).padStart(2, '0')}`,
        timestamp: ts ?? formatSeconds(idx * 18),
        speaker: normalizeSpeaker(speaker),
        text: text.trim(),
      });
    } else if (lines.length > 0 && !/^\s*[-—]{3,}\s*$/.test(line)) {
      // Check if it looks like "Name: dialogue"
      const namedMatch = line.match(/^(?:\[?(\d{1,2}:\d{2})\]?\s*)?([A-Za-z][A-Za-z\s]{1,22}):\s+(.+)$/);
      if (namedMatch) {
        const [, ts, name, text] = namedMatch;
        const speaker = normalizeSpeaker(name);
        lines.push({
          id: `L${String(lines.length + 1).padStart(2, '0')}`,
          timestamp: ts ?? formatSeconds(idx * 18),
          speaker: speaker === 'System' ? 'System' : name.toLowerCase().includes('riya') || name.toLowerCase().includes('priya') || name.toLowerCase().includes('arjun') || name.toLowerCase().includes('kabir') || name.toLowerCase().includes('ananya') || name.toLowerCase().includes('dev') ? 'Agent' : lines[lines.length - 1].speaker === 'Agent' ? 'Customer' : 'Agent',
          text: text.trim(),
        });
      } else {
        // Append continuation line or alternate speaker
        lines[lines.length - 1].text = `${lines[lines.length - 1].text} ${line}`;
      }
    } else {
      lines.push({
        id: `L${String(lines.length + 1).padStart(2, '0')}`,
        timestamp: formatSeconds(idx * 18),
        speaker: idx % 2 === 0 ? 'Agent' : 'Customer',
        text: line,
      });
    }
  });

  return lines;
}

export function estimateDuration(lines: TranscriptLine[]): string {
  if (lines.length === 0) return '00:30';
  const last = lines[lines.length - 1].timestamp;
  const match = last.match(/^(\d{1,2}):(\d{2})$/);
  if (match) {
    const total = Number(match[1]) * 60 + Number(match[2]) + 14;
    return formatSeconds(total);
  }
  return formatSeconds(lines.length * 22);
}

export function formatCoachingSummaryText(call: CallRecord, card: CoachingCard, mode: 'slack' | 'email' = 'slack'): string {
  const score = call.analysis ? `${call.analysis.totalScore}/${call.analysis.maxTotalScore}` : 'Pending';
  const flagsCount = call.analysis?.complianceFlags.length ?? 0;
  const flagLine =
    flagsCount > 0
      ? `Compliance Flags: ${flagsCount} (${call.analysis!.complianceFlags.map((f) => `${f.severity}: ${f.category}`).join('; ')})`
      : 'Compliance Flags: None';

  if (mode === 'email') {
    return [
      `Subject: Coaching Summary — ${call.id} (${call.title}) | QA Score: ${score}`,
      ``,
      `Hi ${call.agent.name.split(' ')[0]},`,
      ``,
      `Thanks for handling call ${call.id} (${call.queue} · ${call.duration}) during today's peak shift. Here is your quick 2+1 coaching takeaway:`,
      ``,
      `QA Score: ${score}`,
      flagLine,
      ``,
      `2 Strengths to Keep Doing:`,
      `1. ${card.strengths[0].title} (${card.strengths[0].lineRef})`,
      `   ${card.strengths[0].detail}`,
      `2. ${card.strengths[1].title} (${card.strengths[1].lineRef})`,
      `   ${card.strengths[1].detail}`,
      ``,
      `1 Thing to Fix Next Call (${card.fix.lineRef}):`,
      `${card.fix.title} — ${card.fix.issue}`,
      ``,
      `Say this instead:`,
      `"${card.fix.sayThisInstead}"`,
      ``,
      `Focus metric this shift: ${card.focusMetric}`,
      ``,
      `Let's review this briefly in our 5-minute huddle. Appreciate your effort today!`,
    ].join('\n');
  }

  return [
    `*CallPulse Coaching Card — ${call.agent.name}*`,
    `Call: ${call.id} · ${call.title} · ${call.queue} · QA Score: *${score}*`,
    flagLine,
    ``,
    `*2 Strengths*`,
    `• *${card.strengths[0].title}* (${card.strengths[0].lineRef}) — ${card.strengths[0].detail}`,
    `• *${card.strengths[1].title}* (${card.strengths[1].lineRef}) — ${card.strengths[1].detail}`,
    ``,
    `*1 Thing to Fix*`,
    `• *${card.fix.title}* (${card.fix.lineRef}) — ${card.fix.issue}`,
    `> *Say this instead:* "${card.fix.sayThisInstead}"`,
    ``,
    `Focus Area: ${card.focusMetric}`,
  ].join('\n');
}
