export type SpeakerRole = 'Agent' | 'Customer' | 'System';

export type QueueType = 'Telecom' | 'Subscription Apps' | 'BPO / CX' | 'SaaS Billing';

export type Sentiment = 'Positive' | 'Neutral' | 'Frustrated' | 'Escalated';

export type ReviewStatus = 'Reviewed' | 'Pending Review' | 'Flagged for Same-Day Review';

export type RubricStatus = 'Pass' | 'Partial' | 'Fail';

export type ComplianceSeverity = 'Critical' | 'High' | 'Medium';

export type AnalysisSource = 'gemini' | 'rule-based' | 'pre-loaded';

export type ComplianceActionType =
  | 'Marked Reviewed'
  | 'Escalated to Supervisor'
  | 'Review Note'
  | 'Analysis Completed';

export interface TranscriptLine {
  id: string; // e.g., "L01"
  timestamp: string; // e.g., "00:08"
  speaker: SpeakerRole;
  text: string;
}

export interface EvidenceCitation {
  lineId: string; // e.g., "L02"
  endLineId?: string; // optional range end, e.g., "L03"
  quote: string; // verbatim quote from transcript
}

export interface RubricCriterion {
  id: string;
  label: string;
  shortLabel: string;
  maxPoints: number;
  description: string;
}

export interface RubricScoreItem {
  criterionId: string;
  label: string;
  status: RubricStatus;
  score: number;
  maxScore: number;
  rationale: string;
  evidence: EvidenceCitation[];
}

export interface ComplianceFlag {
  id: string;
  category:
    | 'Missing Recording Disclosure'
    | 'Skipped KYC Verification'
    | 'PCI-DSS / Sensitive Data Risk'
    | 'Unauthorized Promise'
    | 'Non-Compliant / Dismissive Tone';
  severity: ComplianceSeverity;
  reason: string;
  policyNote: string;
  evidence: EvidenceCitation[];
}

export interface CoachingStrength {
  title: string;
  detail: string;
  lineRef: string;
  quote: string;
}

export interface CoachingFix {
  title: string;
  issue: string;
  lineRef: string;
  originalQuote: string;
  sayThisInstead: string;
  impactNote: string;
}

export interface CoachingCard {
  strengths: [CoachingStrength, CoachingStrength]; // Exactly 2 strengths
  fix: CoachingFix; // Exactly 1 fix
  focusMetric: string; // e.g., "KYC & Disclosure Discipline"
}

export interface QAAnalysis {
  totalScore: number;
  maxTotalScore: number;
  summary: string;
  rubricItems: RubricScoreItem[];
  complianceFlags: ComplianceFlag[];
  coachingCard: CoachingCard;
  analyzedAt: string;
  analysisSource: AnalysisSource;
  modelName?: string;
  warning?: string;
}

export interface ReviewNoteEntry {
  id: string;
  author: string;
  action: ComplianceActionType;
  note: string;
  timestamp: string;
}

export interface AgentProfile {
  name: string;
  initials: string;
  team: string;
  tenure: string;
  accentHue: string; // CSS utility class for clean monogram avatar
}

export interface CallRecord {
  id: string; // e.g., "CP-4812"
  title: string;
  queue: QueueType;
  agent: AgentProfile;
  duration: string; // e.g., "06:42"
  timestamp: string; // e.g., "Today, 14:18"
  sentiment: Sentiment;
  status: ReviewStatus;
  isSample: boolean;
  isCustom?: boolean;
  isSimulatedIncoming?: boolean;
  customerLabel: string;
  channel: 'Inbound Voice' | 'Escalation Line' | 'Retention Desk';
  transcript: TranscriptLine[];
  analysis: QAAnalysis | null;
  reviewHistory: ReviewNoteEntry[];
  escalatedToSupervisor?: boolean;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  source?: AnalysisSource;
  warning?: string;
  citedLines?: string[];
}

export const DEFAULT_RUBRIC: RubricCriterion[] = [
  {
    id: 'opening_disclosure',
    label: 'Opening & Call Recording Disclosure',
    shortLabel: 'Opening & Disclosure',
    maxPoints: 15,
    description: 'Warm greeting, agent name, brand ID, and explicit call recording consent/disclosure before substantive discussion.',
  },
  {
    id: 'kyc_verification',
    label: 'Identity / Account Verification (KYC)',
    shortLabel: 'KYC Verification',
    maxPoints: 20,
    description: 'Verifies at least two approved identifiers (e.g. DOB, ZIP/postal code, last 4 of phone, OTP) before disclosing account details or making changes.',
  },
  {
    id: 'empathy_listening',
    label: 'Empathy, Tone & Active Listening',
    shortLabel: 'Empathy & Tone',
    maxPoints: 20,
    description: 'Acknowledges frustration sincerely, avoids interrupting or sounding dismissive, paraphrases issue accurately, maintains calm pacing.',
  },
  {
    id: 'troubleshooting_policy',
    label: 'Accurate Troubleshooting / Policy Handling',
    shortLabel: 'Policy & Troubleshooting',
    maxPoints: 25,
    description: 'Follows approved diagnostic steps, states policy accurately, avoids unauthorized refunds/credits, protects PCI-DSS/sensitive data.',
  },
  {
    id: 'resolution_closing',
    label: 'Clear Resolution & Proper Closing',
    shortLabel: 'Resolution & Closing',
    maxPoints: 20,
    description: 'Recaps next steps and exact timelines/reference numbers, checks for additional questions, closes warmly and professionally.',
  },
];

export const AGENT_ROSTER: AgentProfile[] = [
  {
    name: 'Riya Sharma',
    initials: 'RS',
    team: 'Tier 2 Billing & Telecom',
    tenure: '14 mo',
    accentHue: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
  },
  {
    name: 'Priya Nair',
    initials: 'PN',
    team: 'Subscription Retention',
    tenure: '22 mo',
    accentHue: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
  {
    name: 'Arjun Mehta',
    initials: 'AM',
    team: 'BPO Account Recovery',
    tenure: '9 mo',
    accentHue: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  },
  {
    name: 'Kabir Verma',
    initials: 'KV',
    team: 'SaaS Billing Desk',
    tenure: '18 mo',
    accentHue: 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
  },
  {
    name: 'Ananya Iyer',
    initials: 'AI',
    team: 'Telecom Growth & Plans',
    tenure: '7 mo',
    accentHue: 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
  },
  {
    name: 'Dev Malhotra',
    initials: 'DM',
    team: 'Technical Escalations',
    tenure: '16 mo',
    accentHue: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
  },
];

export function findOrCreateAgent(name: string): AgentProfile {
  const cleaned = name.trim() || 'Riya Sharma';
  const match = AGENT_ROSTER.find(
    (a) => a.name.toLowerCase() === cleaned.toLowerCase()
  );
  if (match) return match;
  const parts = cleaned.split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : cleaned.slice(0, 2).toUpperCase();
  return {
    name: cleaned,
    initials,
    team: 'Peak-Shift Flex Queue',
    tenure: 'Active',
    accentHue: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
  };
}
