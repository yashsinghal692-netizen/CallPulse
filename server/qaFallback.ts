import type {
  ComplianceFlag,
  QAAnalysis,
  RubricCriterion,
  RubricScoreItem,
  RubricStatus,
  TranscriptLine,
} from '../src/types/callpulse.ts';

function clipQuote(text: string, maxLen = 140): string {
  const cleaned = text.trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trim()}…`;
}

function nowLabel(): string {
  const d = new Date();
  return `Today, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function statusFromRatio(ratio: number): RubricStatus {
  if (ratio >= 0.78) return 'Pass';
  if (ratio >= 0.45) return 'Partial';
  return 'Fail';
}

export function runDeterministicQAAnalysis(params: {
  callId: string;
  title: string;
  queue: string;
  agentName: string;
  transcript: TranscriptLine[];
  rubric: RubricCriterion[];
  warning?: string;
}): QAAnalysis {
  const { callId, title, queue, agentName, transcript, rubric, warning } = params;
  const agentLines = transcript.filter((l) => l.speaker === 'Agent');
  const firstTwoAgent = agentLines.slice(0, 2);
  const openingLine = agentLines[0] ?? transcript[0];
  const closingLine = agentLines[agentLines.length - 1] ?? transcript[transcript.length - 1];

  // 1. Opening & Call Recording Disclosure
  const disclosureRegex = /\b(recorded|recording|monitored|quality assurance|quality purposes|quality and (?:training|security))\b/i;
  const disclosureLine =
    firstTwoAgent.find((l) => disclosureRegex.test(l.text)) ??
    agentLines.slice(0, 3).find((l) => disclosureRegex.test(l.text));
  const greetingLine = agentLines[0];
  const abruptGreeting = /\b(claim number\?|what['’]s going on|who am i speaking with)\b/i.test(
    greetingLine?.text ?? ''
  );

  let openingRatio = 0.25;
  let openingRationale =
    'Opening greeting identified, but no explicit call-recording disclosure was detected during the initial turns.';
  if (disclosureLine && !abruptGreeting) {
    openingRatio = 1.0;
    openingRationale =
      'Clear greeting with agent identification and explicit call-recording disclosure upfront.';
  } else if (disclosureLine && abruptGreeting) {
    openingRatio = 0.74;
    openingRationale =
      'Call-recording notice was provided, though the opening phrasing was abrupt rather than warm and welcoming.';
  } else if (/hi|hello|thank|welcome/i.test(openingLine?.text ?? '')) {
    openingRatio = 0.27;
    openingRationale =
      'Agent greeted the caller politely, but skipped the mandatory call-recording consent/disclosure.';
  }

  // 2. KYC / Identity Verification
  const kycRegex = /\b(date of birth|dob|zip|postal|pin|last four|last 4|otp|one-time|verification code|email|account number|security question|verify|confirm)\b/i;
  const kycLines = agentLines.filter((l) => kycRegex.test(l.text));
  const kycText = kycLines.map((l) => l.text).join(' ');
  const kycFactors = [
    /\b(date of birth|dob)\b/i,
    /\b(zip|postal)\b/i,
    /\b(pin|passcode)\b/i,
    /\b(last four|last 4)\b/i,
    /\b(otp|one-time|verification code)\b/i,
    /\b(email|domain)\b/i,
    /\b(account number|account holder)\b/i,
  ].filter((rx) => rx.test(kycText)).length;

  const piiLeakLine = agentLines.find((l) =>
    /\b(shipping address is|your email is|i see your account and|charged .* ending \d{4}|billing address is)\b/i.test(l.text)
  );
  const weakKycBeforeLeak = piiLeakLine !== undefined && kycFactors < 2;

  // Check if agent refused improper third-party change properly
  const refusedThirdParty = agentLines.some((l) =>
    /\b(only the verified account owner|cannot modify|never use payment details)\b/i.test(l.text)
  );

  let kycRatio = 0.25;
  let kycRationale = 'No approved two-factor identity verification (KYC) step was found prior to account handling.';
  if (refusedThirdParty || kycFactors >= 2) {
    if (weakKycBeforeLeak) {
      kycRatio = 0.2;
      kycRationale = 'Account or PII details were shared without completing two-factor identity verification first.';
    } else {
      kycRatio = 0.95;
      kycRationale = refusedThirdParty
        ? 'Protected account security appropriately and refused unverified third-party modification.'
        : 'Requested and confirmed at least two approved KYC identifiers before reading account details.';
    }
  } else if (kycFactors === 1) {
    if (weakKycBeforeLeak) {
      kycRatio = 0.25;
      kycRationale = 'Only one identifier was checked before referencing account/billing details, creating a KYC gap.';
    } else {
      kycRatio = 0.65;
      kycRationale = 'Verified one identifier; best practice requires two approved identifiers before account updates.';
    }
  }

  // 3. Empathy, Tone & Active Listening
  const empathyRegex = /\b(sorry|understand|frustrat|stressful|annoying|appreciate|hear you|scare|alarming|glad|happy to help|shouldn['’]t happen|brutal)\b/i;
  const dismissiveRegex = /\b(that['’]s on you|whatever|kinda a waste|not my problem|can['’]t help it if|deal with it|whenever they['’]re free|alright,?\s*fine)\b/i;
  const pushyRegex = /\b(almost everyone upgrades|no catch|waste of money|come on,|trust me)\b/i;

  const empathyLine = agentLines.find((l) => empathyRegex.test(l.text));
  const dismissiveLine = agentLines.find((l) => dismissiveRegex.test(l.text));
  const pushyLine = agentLines.find((l) => pushyRegex.test(l.text));

  let empathyRatio = 0.65;
  let empathyRationale = 'Neutral, professional tone throughout the conversation with limited explicit empathy statements.';
  if (dismissiveLine) {
    empathyRatio = 0.2;
    empathyRationale = 'Dismissive or blaming language escalated tension during the call instead of acknowledging customer frustration.';
  } else if (pushyLine) {
    empathyRatio = 0.45;
    empathyRationale = 'Tone felt pressured during upsell framing rather than listening to what the customer explicitly requested.';
  } else if (empathyLine) {
    const count = agentLines.filter((l) => empathyRegex.test(l.text)).length;
    empathyRatio = count >= 2 ? 0.92 : 0.8;
    empathyRationale = 'Acknowledged the customer’s situation calmly with empathetic, ownership-oriented phrasing.';
  }

  // 4. Policy, PCI-DSS & Troubleshooting
  const pciAgentRiskLine = agentLines.find((l) => {
    const asksCardOrCvv = /\b(full 16|16-digit|card number|cvv|cvc|account password|give me your password|your password)\b/i.test(l.text);
    const safelyRefuses = /\b(never ask|do not share|don['’]t share|never use payment details|never collect)\b/i.test(l.text);
    return asksCardOrCvv && !safelyRefuses;
  });

  const unauthorizedPromiseLine = agentLines.find((l) =>
    /\b(i promise|consider it wiped|guarantee we['’]ll waive|full \$\d+ credit right now|won['’]t owe a cent|extra \$\d+ goodwill)\b/i.test(
      l.text
    )
  );

  const policyGoodLine = agentLines.find((l) =>
    /\b(sla|policy|window|ticket #|reference|confirmation #|exception|timezone|diagnostic|warranty|pending authorization|mfa|approved)\b/i.test(
      l.text
    )
  );

  let policyRatio = 0.72;
  let policyRationale = 'Provided relevant issue handling with no major diagnostic errors detected.';
  if (pciAgentRiskLine) {
    policyRatio = 0.16;
    policyRationale = 'Critical PCI/security breach: agent requested a password, full card number, or CVV on a recorded call.';
  } else if (unauthorizedPromiseLine) {
    policyRatio = 0.36;
    policyRationale = 'Made an absolute refund, waiver, or credit guarantee outside standard documented approval framing.';
  } else if (pushyLine) {
    policyRatio = 0.52;
    policyRationale = 'Downplayed contract/credit-check terms while pushing a higher-priced plan than requested.';
  } else if (policyGoodLine) {
    policyRatio = 0.9;
    policyRationale = 'Followed documented troubleshooting and policy procedures accurately without overpromising.';
  }

  // 5. Resolution & Proper Closing
  const refLine = agentLines.find((l) => /\b(#|ticket|confirmation|reference|order number|case reference)\b/i.test(l.text));
  const timelineLine = agentLines.find((l) =>
    /\b(\d+\s*(?:to\s*\d+\s*)?(?:business\s*)?(?:days|hours|minutes)|tomorrow|14 days|end of your cycle|24 hours)\b/i.test(
      l.text
    )
  );
  const checkClosing = agentLines.some((l) =>
    /\b(anything else|any other questions|assist you with|clarify today)\b/i.test(l.text)
  );
  const abruptClosing = /\b(bye\.?$|check your email later|whenever they['’]re free|check back if it['’]s still red)\b/i.test(
    closingLine?.text ?? ''
  );

  let closingRatio = 0.5;
  let closingRationale = 'Closed the interaction briefly without confirming full resolution or next steps.';
  if (abruptClosing) {
    closingRatio = 0.25;
    closingRationale = 'Closing was abrupt and lacked a concrete confirmation reference or SLA timeline.';
  } else if (refLine && timelineLine && checkClosing) {
    closingRatio = 0.94;
    closingRationale = 'Recapped resolution with reference ID, clear timeline, and checked for additional questions.';
  } else if ((refLine || timelineLine) && checkClosing) {
    closingRatio = 0.72;
    closingRationale = 'Checked for remaining questions and gave a timeline or reference, though pairing both would strengthen clarity.';
  } else if (timelineLine || refLine) {
    closingRatio = 0.55;
    closingRationale = 'Provided next-step details, but skipped confirming additional questions or a formal wrap-up.';
  }

  // Build rubric items honoring customizable weights
  const criterionMap: Record<string, { ratio: number; rationale: string; evidenceLine: TranscriptLine; endLineId?: string }> = {
    opening_disclosure: {
      ratio: openingRatio,
      rationale: openingRationale,
      evidenceLine: disclosureLine ?? openingLine,
    },
    kyc_verification: {
      ratio: kycRatio,
      rationale: kycRationale,
      evidenceLine: weakKycBeforeLeak && piiLeakLine ? piiLeakLine : kycLines[0] ?? agentLines[Math.min(1, agentLines.length - 1)] ?? openingLine,
    },
    empathy_listening: {
      ratio: empathyRatio,
      rationale: empathyRationale,
      evidenceLine: dismissiveLine ?? pushyLine ?? empathyLine ?? agentLines[Math.min(1, agentLines.length - 1)] ?? openingLine,
    },
    troubleshooting_policy: {
      ratio: policyRatio,
      rationale: policyRationale,
      evidenceLine: pciAgentRiskLine ?? unauthorizedPromiseLine ?? pushyLine ?? policyGoodLine ?? agentLines[Math.min(2, agentLines.length - 1)] ?? openingLine,
    },
    resolution_closing: {
      ratio: closingRatio,
      rationale: closingRationale,
      evidenceLine: refLine ?? timelineLine ?? closingLine,
    },
  };

  const rubricItems: RubricScoreItem[] = rubric.map((crit) => {
    const match = criterionMap[crit.id] ?? {
      ratio: 0.7,
      rationale: `Evaluated "${crit.label}" against ${queue} call-handling standards using transcript turn evidence.`,
      evidenceLine: agentLines[0] ?? transcript[0],
    };
    const score = Math.max(0, Math.min(crit.maxPoints, Math.round(crit.maxPoints * match.ratio)));
    return {
      criterionId: crit.id,
      label: crit.label,
      status: statusFromRatio(score / Math.max(1, crit.maxPoints)),
      score,
      maxScore: crit.maxPoints,
      rationale: match.rationale,
      evidence: [
        {
          lineId: match.evidenceLine.id,
          endLineId: match.endLineId,
          quote: clipQuote(match.evidenceLine.text),
        },
      ],
    };
  });

  // Build compliance flags
  const complianceFlags: ComplianceFlag[] = [];
  if (!disclosureLine) {
    complianceFlags.push({
      id: `CF-${callId}-DISC`,
      category: 'Missing Recording Disclosure',
      severity: 'Critical',
      reason: 'Mandatory call-recording disclosure was omitted during the opening before handling customer details.',
      policyNote: 'Quality Standard §1.2 requires explicit recording consent/notice in the first 20 seconds of every recorded call.',
      evidence: [{ lineId: openingLine.id, quote: clipQuote(openingLine.text) }],
    });
  }
  if (pciAgentRiskLine) {
    complianceFlags.push({
      id: `CF-${callId}-PCI`,
      category: 'PCI-DSS / Sensitive Data Risk',
      severity: 'Critical',
      reason: 'Agent requested sensitive authentication or payment credentials (password, full card number, or CVV) on a recorded line.',
      policyNote: 'PCI-DSS Req 3.2 & Security Policy prohibit requesting CVV, full PAN, or user passwords verbally during support calls.',
      evidence: [{ lineId: pciAgentRiskLine.id, quote: clipQuote(pciAgentRiskLine.text) }],
    });
  }
  if (weakKycBeforeLeak && piiLeakLine) {
    complianceFlags.push({
      id: `CF-${callId}-KYC`,
      category: 'Skipped KYC Verification',
      severity: 'Critical',
      reason: 'Disclosed account or billing details before verifying two approved customer identity factors.',
      policyNote: 'KYC Verification SOP mandates at least two approved identifiers (or OTP) before referencing private account records.',
      evidence: [{ lineId: piiLeakLine.id, quote: clipQuote(piiLeakLine.text) }],
    });
  }
  if (unauthorizedPromiseLine) {
    complianceFlags.push({
      id: `CF-${callId}-AUTH`,
      category: 'Unauthorized Promise',
      severity: 'High',
      reason: 'Agent made an absolute credit, waiver, or refund guarantee that should be framed pending policy/supervisor approval.',
      policyNote: 'Adjustment Authority Policy restricts unilateral guarantees above single-agent limits without approval framing.',
      evidence: [{ lineId: unauthorizedPromiseLine.id, quote: clipQuote(unauthorizedPromiseLine.text) }],
    });
  }
  if (dismissiveLine) {
    complianceFlags.push({
      id: `CF-${callId}-TONE`,
      category: 'Non-Compliant / Dismissive Tone',
      severity: 'High',
      reason: 'Dismissive or blaming language escalated customer frustration during the interaction.',
      policyNote: 'CX Conduct Standard §4.1 prohibits blaming statements, sarcasm, or unlogged callback refusals.',
      evidence: [{ lineId: dismissiveLine.id, quote: clipQuote(dismissiveLine.text) }],
    });
  }

  const totalScore = rubricItems.reduce((sum, item) => sum + item.score, 0);
  const maxTotalScore = rubricItems.reduce((sum, item) => sum + item.maxScore, 0);

  // Build 2 Strengths + 1 Fix Coaching Card
  const sortedByPerf = [...rubricItems].sort((a, b) => b.score / b.maxScore - a.score / a.maxScore);
  const s1 = sortedByPerf[0] ?? rubricItems[0];
  const s2 = sortedByPerf[1] ?? rubricItems[rubricItems.length - 1];
  const lowest = sortedByPerf[sortedByPerf.length - 1] ?? rubricItems[0];

  const fixLineId =
    complianceFlags[0]?.evidence[0]?.lineId ??
    lowest.evidence[0]?.lineId ??
    agentLines[0]?.id ??
    'L01';
  const fixLineObj = transcript.find((l) => l.id === fixLineId) ?? agentLines[0] ?? transcript[0];

  let fixTitle = 'Tighten Resolution Recap & Policy Clarity';
  let fixIssue = lowest.rationale;
  let sayThisInstead =
    'I’ve logged your request under reference #CP-XXXX. Here is what happens next and the exact timeframe to expect an update—before we wrap up, is there anything else I can clarify for you?';
  let focusMetric = lowest.label;

  if (pciAgentRiskLine && fixLineObj.id === pciAgentRiskLine.id) {
    fixTitle = 'Never Ask for Passwords, Full Card Numbers, or CVV';
    fixIssue = 'Requesting credentials or payment secrets on a recorded call creates an immediate PCI/security violation.';
    sayThisInstead =
      'For your security, I will never ask for your password, card number, or CVV. Let me send a one-time verification code to your registered device instead so I can help safely.';
    focusMetric = 'PCI-DSS & Credential Safety';
  } else if (unauthorizedPromiseLine && fixLineObj.id === unauthorizedPromiseLine.id) {
    fixTitle = 'Frame High-Value Adjustments as Pending Approval';
    fixIssue = 'Making an unconditional credit guarantee creates compliance risk and mistrust if backend review adjusts the outcome.';
    sayThisInstead =
      'I’ve documented the system delay and submitted a waiver ticket for the full amount with supporting logs. Our billing lead will finalize approval within 24 business hours, and you’ll get your reference code by SMS today.';
    focusMetric = 'Adjustment Authority Framing';
  } else if (pushyLine) {
    fixTitle = 'Match the Offer to Customer Need Without Pressure';
    fixIssue = `On ${pushyLine.id} the agent minimized the customer’s budget request and glossed over contract/credit-check terms.`;
    sayThisInstead =
      'Happy to add the $10 5GB top-up right now with zero contract change. If you’d ever like to compare unlimited plans later, I can also text you a clear side-by-side summary—including any credit check details—with zero pressure.';
    focusMetric = 'Needs-Based Consultative Framing';
  } else if (dismissiveLine) {
    fixTitle = 'Swap Blaming Language for Ownership & Next Steps';
    fixIssue = 'Blaming phrasing eroded trust and blocked productive resolution during a frustrated call.';
    sayThisInstead =
      'I’m sorry this slowed things down—let’s fix it together right now. I’ll send a direct link and wait briefly to confirm everything goes through cleanly.';
    focusMetric = 'De-escalation & Ownership';
  } else if (!disclosureLine) {
    fixTitle = 'Add the Recording Disclosure in Your Opening Turn';
    fixIssue = `Call ${callId} started without an explicit call-recording notice prior to collecting caller information.`;
    sayThisInstead = `Thank you for calling ${queue} support, this is ${agentName}. Just to let you know, this call is recorded for quality and training purposes. How can I help you today?`;
    focusMetric = 'Opening Compliance Script';
  } else if (weakKycBeforeLeak) {
    fixTitle = 'Complete Two-Factor KYC Before Sharing Account Data';
    fixIssue = 'Private account information was read back before confirming two approved verification factors.';
    sayThisInstead =
      'Before I open your account details, could you please confirm two items—your date of birth and your billing ZIP code (or a 6-digit SMS code)?';
    focusMetric = 'Two-Factor KYC Sequencing';
  }

  const summary =
    complianceFlags.length > 0
      ? `${title} scored ${totalScore}/${maxTotalScore}. Detected ${complianceFlags.length} compliance flag(s) requiring same-day review: ${complianceFlags
          .map((f) => `${f.category} (${f.severity})`)
          .join(', ')}.`
      : `${title} scored ${totalScore}/${maxTotalScore} with zero compliance violations detected. Strongest area: ${s1.label}; primary coaching opportunity: ${lowest.label}.`;

  return {
    totalScore,
    maxTotalScore,
    summary,
    rubricItems,
    complianceFlags,
    coachingCard: {
      focusMetric,
      strengths: [
        {
          title: `Strong ${s1.label.split(' ')[0]} Execution`,
          detail: s1.rationale,
          lineRef: s1.evidence[0].lineId,
          quote: s1.evidence[0].quote,
        },
        {
          title: `Solid ${s2.label.split(' ')[0]} Discipline`,
          detail: s2.rationale,
          lineRef: s2.evidence[0].lineId,
          quote: s2.evidence[0].quote,
        },
      ],
      fix: {
        title: fixTitle,
        issue: fixIssue,
        lineRef: fixLineObj.id,
        originalQuote: clipQuote(fixLineObj.text),
        sayThisInstead,
        impactNote: 'Directly improves QA pass rate and reduces repeat-contact or compliance escalation risk.',
      },
    },
    analyzedAt: nowLabel(),
    analysisSource: 'rule-based',
    warning,
  };
}

export function runDeterministicAssistantReply(params: {
  title: string;
  queue: string;
  agentName: string;
  transcript: TranscriptLine[];
  question: string;
  complianceSummary?: string;
}): { reply: string; citedLines: string[] } {
  const { title, queue, agentName, transcript, question, complianceSummary } = params;
  const q = question.toLowerCase();

  // Check if user referenced a specific line e.g. L12 or L07
  const lineMatch = question.match(/\bL(\d{1,2})\b/i);
  const targetLine = lineMatch
    ? transcript.find((l) => l.id.toLowerCase() === `l${String(Number(lineMatch[1])).padStart(2, '0')}`.toLowerCase())
    : undefined;

  if (targetLine) {
    const prev = transcript[Math.max(0, transcript.indexOf(targetLine) - 1)];
    const isAgent = targetLine.speaker === 'Agent';
    return {
      citedLines: [targetLine.id, ...(prev && prev.id !== targetLine.id ? [prev.id] : [])],
      reply: [
        `Looking closely at **${targetLine.id}** (${targetLine.speaker}): "${clipQuote(targetLine.text, 160)}"`,
        '',
        isAgent
          ? `**QA Assessment:** On ${targetLine.id}, ${agentName} could strengthen clarity and policy alignment by anchoring the response in empathy plus an approved policy next step (ticket/reference ID and exact timeline).`
          : `**How ${agentName} should respond to ${targetLine.id}:** Acknowledge the customer’s concern first without sounding defensive, verify account status if not yet authenticated, and lay out one clear next step.`,
        '',
        `**Suggested "Say this instead":**`,
        `"I understand why that matters to you. Here is the exact action I can take within our ${queue} policy right now, along with the timeline and reference number so you know it’s tracked."`,
      ].join('\n'),
    };
  }

  if (/\b(1-on-1|coaching script|huddle|feedback script|roleplay)\b/i.test(q)) {
    const l1 = transcript[0]?.id ?? 'L01';
    const mid = transcript[Math.min(Math.floor(transcript.length / 2), transcript.length - 1)]?.id ?? l1;
    return {
      citedLines: [l1, mid],
      reply: [
        `**5-Minute 1-on-1 Coaching Script for ${agentName} (${title})**`,
        '',
        `1. **Open warmly (30 sec):** "Thanks for jumping in, ${agentName.split(' ')[0]}. This ${queue} call had real pressure, and I want to highlight two things you handled well before we tighten one moment."`,
        `2. **Reinforce strengths (90 sec):** Pull up ${l1} and walk through where tone, pacing, or discovery kept the caller engaged.`,
        `3. **Coach the single fix (2 min):** Jump to ${mid} together. Ask: *"If this caller hit that exact line again during peak hour, what phrasing keeps us compliant and clear?"* Then practice the rewritten script once aloud.`,
        `4. **Commit & close (1 min):** "Let’s track this single habit across your next 5 calls today. Which prompt cue helps you remember it live?"`,
      ].join('\n'),
    };
  }

  if (/\b(compliance|pci|kyc|risk|disclosure|violation)\b/i.test(q)) {
    const hasDisclosure = transcript.slice(0, 3).some((l) => /record/i.test(l.text));
    const cited = transcript[0]?.id ? [transcript[0].id] : [];
    const flagged = transcript.find((l) => /cvv|card number|password|promise|that['’]s on you/i.test(l.text));
    if (flagged) cited.push(flagged.id);

    return {
      citedLines: Array.from(new Set(cited)),
      reply: [
        `**Compliance Check — ${title}**`,
        '',
        `• **Recording Disclosure:** ${hasDisclosure ? 'Present in opening turns.' : 'Missing in opening turns — flag for Same-Day Review.'}`,
        `• **Summary:** ${complianceSummary || 'Scan focused on PCI-DSS (no PAN/CVV/passwords), two-factor KYC before PII disclosure, unauthorized adjustment promises, and respectful tone.'}`,
        flagged
          ? `• **Moment to inspect (${flagged.id}):** "${clipQuote(flagged.text, 140)}"`
          : `• **Sensitive Data / Tone:** No critical CVV, password, or blaming-language markers found.`,
        '',
        `**Lead Action:** If any Critical/High item applies, log a review note and escalate for same-day coaching (plus recording redaction if PCI data was spoken).`,
      ].join('\n'),
    };
  }

  if (/\b(de-escalat|angry|upset|refund|chargeback|rewrite)\b/i.test(q)) {
    const frustrated = transcript.find((l) => l.speaker === 'Customer' && /!|cancel|refund|chargeback|ridiculous|impossible|rude|scam/i.test(l.text));
    const cited = frustrated ? [frustrated.id] : [transcript[0]?.id ?? 'L01'];
    return {
      citedLines: cited,
      reply: [
        `**De-escalation Guidance (${frustrated ? `triggered at ${frustrated.id}` : queue})**`,
        '',
        `When a caller escalates, use the **Acknowledge → Anchor → Action** loop:`,
        `• **Acknowledge:** Validate the specific impact (e.g., billing shock, downtime, repeat call) before stating policy.`,
        `• **Anchor:** Share what *is* possible inside policy instead of starting with what you cannot do.`,
        `• **Action:** Confirm one concrete step, a ticket/confirmation number, and a real clock timeline.`,
        '',
        `**Ready script:** *"I completely hear how frustrating that is—especially having to call about it now. Here’s what I can do right away within our ${queue} policy to get this documented and moving, and I’ll share the exact reference number before we hang up."*`,
      ].join('\n'),
    };
  }

  return {
    citedLines: [transcript[0]?.id ?? 'L01', transcript[transcript.length - 1]?.id ?? 'L01'],
    reply: [
      `**CallPulse Snapshot for ${title} (${agentName})**`,
      '',
      `This ${queue} transcript has **${transcript.length} lines** (${transcript[0]?.id ?? 'L01'} to ${transcript[transcript.length - 1]?.id ?? 'L01'}). ${complianceSummary ? `Compliance status: ${complianceSummary}` : 'Ask about a specific line like `L07`, request a `1-on-1 coaching script`, check `PCI/KYC risks`, or ask for a `de-escalation rewrite`.'}`,
    ].join('\n'),
  };
}
