import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  AnalyzeRequestSchema,
  AskRequestSchema,
  QAAnalysisPayloadSchema,
} from './server/qaSchema.ts';
import {
  runDeterministicAssistantReply,
  runDeterministicQAAnalysis,
} from './server/qaFallback.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-helium';

function hasUsableApiKey(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim() ?? '';
  return key.length > 10 && !key.startsWith('MY_GEMINI');
}

function getGeminiClient(): GoogleGenAI | null {
  if (!hasUsableApiKey()) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const ANALYSIS_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    rubricItems: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          criterionId: { type: 'string' },
          label: { type: 'string' },
          status: { type: 'string', enum: ['Pass', 'Partial', 'Fail'] },
          score: { type: 'number' },
          maxScore: { type: 'number' },
          rationale: { type: 'string' },
          evidence: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                lineId: { type: 'string' },
                endLineId: { type: 'string' },
                quote: { type: 'string' },
              },
              required: ['lineId', 'quote'],
            },
          },
        },
        required: ['criterionId', 'label', 'status', 'score', 'maxScore', 'rationale', 'evidence'],
      },
    },
    complianceFlags: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          category: {
            type: 'string',
            enum: [
              'Missing Recording Disclosure',
              'Skipped KYC Verification',
              'PCI-DSS / Sensitive Data Risk',
              'Unauthorized Promise',
              'Non-Compliant / Dismissive Tone',
            ],
          },
          severity: { type: 'string', enum: ['Critical', 'High', 'Medium'] },
          reason: { type: 'string' },
          policyNote: { type: 'string' },
          evidence: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                lineId: { type: 'string' },
                endLineId: { type: 'string' },
                quote: { type: 'string' },
              },
              required: ['lineId', 'quote'],
            },
          },
        },
        required: ['id', 'category', 'severity', 'reason', 'policyNote', 'evidence'],
      },
    },
    coachingCard: {
      type: 'object',
      properties: {
        focusMetric: { type: 'string' },
        strengths: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              detail: { type: 'string' },
              lineRef: { type: 'string' },
              quote: { type: 'string' },
            },
            required: ['title', 'detail', 'lineRef', 'quote'],
          },
        },
        fix: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            issue: { type: 'string' },
            lineRef: { type: 'string' },
            originalQuote: { type: 'string' },
            sayThisInstead: { type: 'string' },
            impactNote: { type: 'string' },
          },
          required: ['title', 'issue', 'lineRef', 'originalQuote', 'sayThisInstead', 'impactNote'],
        },
      },
      required: ['focusMetric', 'strengths', 'fix'],
    },
  },
  required: ['summary', 'rubricItems', 'complianceFlags', 'coachingCard'],
};

function formatTranscriptForPrompt(
  transcript: Array<{ id: string; timestamp: string; speaker: string; text: string }>
): string {
  return transcript.map((l) => `${l.id} [${l.timestamp}] ${l.speaker}: ${l.text}`).join('\n');
}

function nowLabel(): string {
  const d = new Date();
  return `Today, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiConfigured: hasUsableApiKey(), model: hasUsableApiKey() ? MODEL_NAME : null });
  });

  app.post('/api/analyze', async (req, res) => {
    const parsed = AnalyzeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid analysis request payload.', details: parsed.error.flatten() });
      return;
    }

    const { callId, title, queue, agentName, transcript, rubric } = parsed.data;
    const validLineIds = new Set(transcript.map((l) => l.id));
    const fallbackLineId = transcript[0].id;
    const ai = getGeminiClient();

    if (!ai) {
      const result = runDeterministicQAAnalysis({
        callId,
        title,
        queue,
        agentName,
        transcript,
        rubric,
        warning: 'No API key configured on the server. Scored using CallPulse local rule-based QA rubric.',
      });
      res.json(result);
      return;
    }

    try {
      const rubricGuide = rubric
        .map((r) => `- criterionId: "${r.id}", label: "${r.label}", maxScore: ${r.maxPoints} — ${r.description}`)
        .join('\n');

      const prompt = [
        `Evaluate this customer service call transcript for CallPulse QA.`,
        `Call ID: ${callId} | Title: ${title} | Queue: ${queue} | Agent: ${agentName}`,
        ``,
        `Rubric criteria (score each from 0 to maxScore; match criterionId and label exactly):`,
        rubricGuide,
        ``,
        `Compliance categories to check strictly:`,
        `1. "Missing Recording Disclosure" (Critical if recording consent/notice is omitted in opening turns)`,
        `2. "Skipped KYC Verification" (Critical if PII/account details disclosed or changed without 2 approved identifiers/OTP)`,
        `3. "PCI-DSS / Sensitive Data Risk" (Critical if agent asks for/writes full card number, CVV, or account password)`,
        `4. "Unauthorized Promise" (High if agent promises refunds/credits/fee waivers unconditionally above normal single-agent framing)`,
        `5. "Non-Compliant / Dismissive Tone" (High if blaming, sarcastic, pushy, or refusing to log supervisor callback)`,
        ``,
        `Rules:`,
        `- Every evidence citation MUST reference an exact lineId from the transcript (e.g., L01, L12) and quote verbatim words from that line.`,
        `- coachingCard.strengths must contain EXACTLY 2 distinct specific strengths tied to line references.`,
        `- coachingCard.fix must contain EXACTLY 1 highest-impact improvement with a concrete, natural "sayThisInstead" rewrite script.`,
        `- Return only the JSON object matching the schema.`,
        ``,
        `Transcript:`,
        formatTranscriptForPrompt(transcript),
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        system_instruction:
          'You are a senior Call Center Quality Assurance Lead with deep expertise in Telecom, Subscription Apps, SaaS Billing, and BPO/CX compliance, PCI-DSS, KYC, and de-escalation coaching. Be fair, precise, concise, and cite exact line IDs and verbatim quotes.',
        input: prompt,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ANALYSIS_RESPONSE_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error('Empty response returned from Gemini API.');
      }

      const jsonObj = JSON.parse(rawText) as unknown;
      const validated = QAAnalysisPayloadSchema.parse(jsonObj);

      // Sanitize line IDs and clamp scores against the requested rubric
      const rubricById = new Map(rubric.map((r) => [r.id, r]));
      const sanitizedRubric = rubric.map((crit) => {
        const found = validated.rubricItems.find((i) => i.criterionId === crit.id);
        if (!found) {
          return {
            criterionId: crit.id,
            label: crit.label,
            status: 'Partial' as const,
            score: Math.round(crit.maxPoints * 0.6),
            maxScore: crit.maxPoints,
            rationale: 'Evaluated with limited direct turn evidence.',
            evidence: [{ lineId: fallbackLineId, quote: transcript[0].text.slice(0, 120) }],
          };
        }
        const safeScore = Math.max(0, Math.min(crit.maxPoints, Math.round(found.score)));
        const safeEvidence = found.evidence.map((ev) => ({
          lineId: validLineIds.has(ev.lineId) ? ev.lineId : fallbackLineId,
          endLineId: ev.endLineId && validLineIds.has(ev.endLineId) ? ev.endLineId : undefined,
          quote: ev.quote,
        }));
        return {
          criterionId: crit.id,
          label: rubricById.get(crit.id)?.label ?? found.label,
          status: found.status,
          score: safeScore,
          maxScore: crit.maxPoints,
          rationale: found.rationale,
          evidence: safeEvidence,
        };
      });

      const sanitizedFlags = validated.complianceFlags.map((flag, idx) => ({
        ...flag,
        id: flag.id || `CF-${callId}-${idx + 1}`,
        evidence: flag.evidence.map((ev) => ({
          lineId: validLineIds.has(ev.lineId) ? ev.lineId : fallbackLineId,
          endLineId: ev.endLineId && validLineIds.has(ev.endLineId) ? ev.endLineId : undefined,
          quote: ev.quote,
        })),
      }));

      const totalScore = sanitizedRubric.reduce((s, item) => s + item.score, 0);
      const maxTotalScore = sanitizedRubric.reduce((s, item) => s + item.maxScore, 0);

      res.json({
        totalScore,
        maxTotalScore,
        summary: validated.summary,
        rubricItems: sanitizedRubric,
        complianceFlags: sanitizedFlags,
        coachingCard: {
          focusMetric: validated.coachingCard.focusMetric,
          strengths: [
            {
              ...validated.coachingCard.strengths[0],
              lineRef: validLineIds.has(validated.coachingCard.strengths[0].lineRef)
                ? validated.coachingCard.strengths[0].lineRef
                : fallbackLineId,
            },
            {
              ...validated.coachingCard.strengths[1],
              lineRef: validLineIds.has(validated.coachingCard.strengths[1].lineRef)
                ? validated.coachingCard.strengths[1].lineRef
                : fallbackLineId,
            },
          ],
          fix: {
            ...validated.coachingCard.fix,
            lineRef: validLineIds.has(validated.coachingCard.fix.lineRef)
              ? validated.coachingCard.fix.lineRef
              : fallbackLineId,
          },
        },
        analyzedAt: nowLabel(),
        analysisSource: 'gemini',
        modelName: MODEL_NAME,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upstream AI analysis failed';
      const fallback = runDeterministicQAAnalysis({
        callId,
        title,
        queue,
        agentName,
        transcript,
        rubric,
        warning: `AI analysis unavailable (${msg.slice(0, 120)}). Completed with CallPulse local rule-based QA rubric.`,
      });
      res.json(fallback);
    }
  });

  app.post('/api/ask', async (req, res) => {
    const parsed = AskRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid assistant question payload.', details: parsed.error.flatten() });
      return;
    }

    const { callId, title, queue, agentName, transcript, analysisSummary, complianceSummary, question, history } =
      parsed.data;
    const validLineIds = new Set(transcript.map((l) => l.id));
    const ai = getGeminiClient();

    if (!ai) {
      const fallback = runDeterministicAssistantReply({
        title,
        queue,
        agentName,
        transcript,
        question,
        complianceSummary,
      });
      res.json({
        reply: fallback.reply,
        citedLines: fallback.citedLines,
        source: 'rule-based',
        warning: 'No API key configured — replied using CallPulse local QA coaching playbook.',
      });
      return;
    }

    try {
      const historyBlock = (history ?? [])
        .slice(-6)
        .map((m) => `${m.role === 'user' ? 'QA Lead' : 'CallPulse'}: ${m.content}`)
        .join('\n\n');

      const prompt = [
        `Active Call Context:`,
        `Call ID: ${callId} | Title: ${title} | Queue: ${queue} | Agent: ${agentName}`,
        analysisSummary ? `QA Summary: ${analysisSummary}` : '',
        complianceSummary ? `Compliance Notes: ${complianceSummary}` : '',
        ``,
        `Transcript:`,
        formatTranscriptForPrompt(transcript),
        historyBlock ? `\nRecent conversation:\n${historyBlock}` : '',
        ``,
        `QA Lead Question: ${question}`,
        ``,
        `Answer concisely and practically with exact line IDs like L07 or L12 whenever citing dialogue. Use crisp markdown bullets or a quoted "Say this instead" script where helpful.`,
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        system_instruction:
          'You are Ask CallPulse, an expert call-center Quality Assurance and agent coaching advisor grounded strictly in the provided call transcript. You bring deep domain expertise in Telecom, Subscription Apps, SaaS Billing, BPO/CX compliance (PCI-DSS, KYC, recording disclosures), de-escalation, and 1-on-1 coaching scripts. Never invent transcript facts that are not in the call. Keep responses crisp, structured, and immediately actionable (under ~220 words unless a full script is requested).',
        input: prompt,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) throw new Error('Empty reply from Gemini API.');

      const citedMatches = reply.match(/\bL\d{2}\b/g) ?? [];
      const citedLines = Array.from(new Set(citedMatches.filter((id) => validLineIds.has(id))));

      res.json({
        reply,
        citedLines,
        source: 'gemini',
        modelName: MODEL_NAME,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Assistant call failed';
      const fallback = runDeterministicAssistantReply({
        title,
        queue,
        agentName,
        transcript,
        question,
        complianceSummary,
      });
      res.json({
        reply: fallback.reply,
        citedLines: fallback.citedLines,
        source: 'rule-based',
        warning: `AI assistant unavailable (${msg.slice(0, 100)}). Replied via local QA playbook.`,
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CallPulse server running on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start CallPulse server:', err);
  process.exit(1);
});
