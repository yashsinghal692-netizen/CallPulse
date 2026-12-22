import { z } from 'zod';

export const TranscriptLineSchema = z.object({
  id: z.string().min(1).max(16),
  timestamp: z.string().min(1).max(16),
  speaker: z.enum(['Agent', 'Customer', 'System']),
  text: z.string().min(1).max(2000),
});

export const RubricCriterionSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().min(1).max(120),
  shortLabel: z.string().min(1).max(60),
  maxPoints: z.number().int().min(1).max(100),
  description: z.string().min(1).max(400),
});

export const AnalyzeRequestSchema = z.object({
  callId: z.string().min(1).max(40),
  title: z.string().min(1).max(160),
  queue: z.string().min(1).max(60),
  agentName: z.string().min(1).max(100),
  transcript: z.array(TranscriptLineSchema).min(2).max(250),
  rubric: z.array(RubricCriterionSchema).min(1).max(10),
});

export const EvidenceCitationSchema = z.object({
  lineId: z.string(),
  endLineId: z.string().optional(),
  quote: z.string(),
});

export const RubricScoreItemSchema = z.object({
  criterionId: z.string(),
  label: z.string(),
  status: z.enum(['Pass', 'Partial', 'Fail']),
  score: z.number().min(0).max(100),
  maxScore: z.number().min(1).max(100),
  rationale: z.string(),
  evidence: z.array(EvidenceCitationSchema).min(1),
});

export const ComplianceFlagSchema = z.object({
  id: z.string(),
  category: z.enum([
    'Missing Recording Disclosure',
    'Skipped KYC Verification',
    'PCI-DSS / Sensitive Data Risk',
    'Unauthorized Promise',
    'Non-Compliant / Dismissive Tone',
  ]),
  severity: z.enum(['Critical', 'High', 'Medium']),
  reason: z.string(),
  policyNote: z.string(),
  evidence: z.array(EvidenceCitationSchema).min(1),
});

export const CoachingStrengthSchema = z.object({
  title: z.string(),
  detail: z.string(),
  lineRef: z.string(),
  quote: z.string(),
});

export const CoachingFixSchema = z.object({
  title: z.string(),
  issue: z.string(),
  lineRef: z.string(),
  originalQuote: z.string(),
  sayThisInstead: z.string(),
  impactNote: z.string(),
});

export const QAAnalysisPayloadSchema = z.object({
  summary: z.string(),
  rubricItems: z.array(RubricScoreItemSchema).min(1),
  complianceFlags: z.array(ComplianceFlagSchema),
  coachingCard: z.object({
    focusMetric: z.string(),
    strengths: z.tuple([CoachingStrengthSchema, CoachingStrengthSchema]),
    fix: CoachingFixSchema,
  }),
});

export const AskRequestSchema = z.object({
  callId: z.string().min(1).max(40),
  title: z.string().min(1).max(160),
  queue: z.string().min(1).max(60),
  agentName: z.string().min(1).max(100),
  transcript: z.array(TranscriptLineSchema).min(1).max(250),
  analysisSummary: z.string().max(1500).optional(),
  complianceSummary: z.string().max(1500).optional(),
  question: z.string().min(1).max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(2000),
      })
    )
    .max(12)
    .optional(),
});
