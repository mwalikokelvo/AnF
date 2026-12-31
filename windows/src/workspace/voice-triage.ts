// Voice inbox triage (reel 109463 adopted slice).
//
// Hands-free loop: "who emailed me today, in priority order" -> short ranked
// list (sender + one-line why) -> owner dictates intent ("tell them two
// days") -> AnF drafts and reads it back -> sends ONLY on an explicit spoken
// confirm phrase, with a receipt naming recipient + time. School email is
// draft-only: read back for copy-paste, never sent, even on confirm.
// Anything long or visual is queued to the screen, not read aloud.
//
// Pure logic, no mailbox here: the sender is injected, so the confirm gate
// is testable before any live mailbox is connected. No send path exists
// except through hear() with a confirm phrase.

export interface InboxMessage {
  id: string;
  fromName: string;
  fromAddress: string;
  subject: string;
  snippet: string;
  receivedAt: number; // epoch ms
  unread: boolean;
  needsReply?: boolean;
  deadlineAt?: number; // epoch ms
  knownSender?: boolean;
}

export interface RankedMessage {
  message: InboxMessage;
  score: number;
  why: string; // one line, safe to speak
  queueToScreen: boolean; // long/visual: do not read aloud
  school: boolean;
}

export interface ReplyDraft {
  messageId: string;
  toName: string;
  toAddress: string;
  subject: string;
  body: string;
  school: boolean;
  readback: string; // exactly what AnF speaks before any confirm
}

export interface SendReceipt {
  toName: string;
  toAddress: string;
  subject: string;
  at: string; // ISO time
  draftOnly: boolean;
}

export type Sender = (draft: ReplyDraft) => Promise<void> | void;

export const DEFAULT_SCHOOL_DOMAINS = ['saintmeinrad.edu'];

export function isSchoolAddress(
  address: string,
  schoolDomains: string[] = DEFAULT_SCHOOL_DOMAINS,
): boolean {
  // Strip trailing root dot(s): "a@school.edu." is the same host as
  // "a@school.edu" and must not slip past the draft-only gate.
  const domain = (address.trim().toLowerCase().split('@').pop() ?? '')
    .replace(/\.+$/, '');
  if (!domain) return false;
  const norm = schoolDomains.map((d) => d.trim().toLowerCase().replace(/\.+$/, ''));
  if (norm.some((d) => domain === d || domain.endsWith(`.${d}`)))
    return true;
  return domain.endsWith('.edu');
}

const URGENT = /\b(urgent|asap|today|tonight|deadline|overdue|action required|please reply|confirm by)\b/i;
const BULK = /\b(unsubscribe|newsletter|digest|sale|% off|webinar|no-?reply)\b/i;
const LONG_SNIPPET = 240;

export function rankInbox(
  messages: InboxMessage[],
  now: number,
  schoolDomains: string[] = DEFAULT_SCHOOL_DOMAINS,
): RankedMessage[] {
  const ranked = messages.map((message) => {
    const reasons: string[] = [];
    let score = 0;
    const text = `${message.subject} ${message.snippet} ${message.fromAddress}`;
    if (message.deadlineAt != null) {
      const hours = (message.deadlineAt - now) / 3_600_000;
      if (hours <= 24) { score += 50; reasons.push(hours < 0 ? 'deadline passed' : 'deadline within a day'); }
      else if (hours <= 72) { score += 30; reasons.push('deadline this week'); }
    }
    if (URGENT.test(text)) { score += 25; reasons.push('asks for a reply soon'); }
    if (message.needsReply) { score += 20; reasons.push('waiting on your reply'); }
    if (message.unread) { score += 10; reasons.push('unread'); }
    if (message.knownSender) { score += 8; reasons.push('someone you know'); }
    const ageHours = Math.max(0, (now - message.receivedAt) / 3_600_000);
    score += Math.max(0, 12 - ageHours); // recency, fades after half a day
    if (BULK.test(text)) { score -= 60; reasons.push('bulk mail, can wait'); }
    const school = isSchoolAddress(message.fromAddress, schoolDomains);
    if (school) reasons.push('school mail, draft only');
    return {
      message,
      score,
      why: reasons.slice(0, 2).join(', ') || 'no urgency signals',
      queueToScreen: message.snippet.length > LONG_SNIPPET,
      school,
    };
  });
  return ranked.sort(
    (a, b) => b.score - a.score || b.message.receivedAt - a.message.receivedAt,
  );
}

/** Short spoken list: sender + why only. Bodies are never read here. */
export function spokenSummary(ranked: RankedMessage[], limit = 5): string {
  if (!ranked.length) return 'No mail today.';
  const top = ranked.slice(0, limit);
  const lines = top.map(
    (r, i) => `${i + 1}. ${r.message.fromName} — ${r.why}.`,
  );
  const rest = ranked.length - top.length;
  const queued = ranked.filter((r) => r.queueToScreen).length;
  return [
    `${ranked.length} message${ranked.length === 1 ? '' : 's'}, in priority order.`,
    ...lines,
    ...(rest > 0 ? [`${rest} more can wait.`] : []),
    ...(queued > 0
      ? [`${queued} long one${queued === 1 ? ' is' : 's are'} queued to your screen, not read aloud.`]
      : []),
  ].join(' ');
}

const DURATION = /\b(one|two|three|four|five|six|seven|\d+)\s+(day|days|week|weeks)\b/i;

/** Turn a dictated intent into a reply draft. Original wording, no model. */
export function draftReply(
  message: InboxMessage,
  intent: string,
  schoolDomains: string[] = DEFAULT_SCHOOL_DOMAINS,
): ReplyDraft {
  const clean = intent.trim().replace(/\s+/g, ' ');
  if (!clean) throw new Error('Dictate an intent first, e.g. "tell them two days".');
  const first = message.fromName.split(/\s+/)[0] || 'there';
  let core: string;
  const duration = affirmedDuration(clean);
  if (/^(tell them|ask for|i need|give me)\b/i.test(clean) && duration) {
    core = `Thank you for your message. Could I have ${duration[0].toLowerCase()}? I will follow up as soon as I can.`;
  } else if (/^(yes|confirm|agree|sounds good)\b/i.test(clean)) {
    core = `Thank you — yes, that works for me. ${capitalize(stripLead(clean))}`.trim();
  } else if (/^(no|decline|can'?t|cannot)\b/i.test(clean)) {
    core = `Thank you for thinking of me. I am not able to do that. ${capitalize(stripLead(clean))}`.trim();
  } else {
    core = capitalize(clean.replace(/^tell them\s+/i, ''));
    if (!/[.!?]$/.test(core)) core += '.';
  }
  const body = `Hello ${first},\n\n${core}\n\nThank you,\nAnF`;
  const subject = message.subject.toLowerCase().startsWith('re:')
    ? message.subject
    : `Re: ${message.subject}`;
  const school = isSchoolAddress(message.fromAddress, schoolDomains);
  const readback =
    `Draft to ${message.fromName}. ${core} ` +
    (school
      ? 'This is school mail, so it stays a draft for copy-paste. It will not be sent.'
      : 'Say "send it" (or "yes, send it") to send, or "cancel" to drop it.');
  return {
    messageId: message.id,
    toName: message.fromName,
    toAddress: message.fromAddress,
    subject,
    body,
    school,
    readback,
  };
}

/** First duration the owner affirmed — "not two days, three days" asks
 * for three; "don't ask for two days" asks for nothing. A negated
 * duration must never become the request. */
function affirmedDuration(clean: string): RegExpMatchArray | null {
  for (const m of clean.matchAll(new RegExp(DURATION, 'gi'))) {
    const before = clean.slice(Math.max(0, (m.index ?? 0) - 24), m.index ?? 0);
    if (/\b(not|no|never|don'?t|do not|instead of|rather than)\s+(\w+\s+){0,2}$/i.test(before))
      continue;
    return m;
  }
  return null;
}

function stripLead(s: string): string {
  return s.replace(/^(yes|confirm|agree|sounds good|no|decline|can'?t|cannot)[,.\s]*/i, '');
}
function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

// Canonical confirm phrases — the readback, panel and this regex name
// exactly the same set: "send it" or "yes, send it". Nothing else sends.
export const CONFIRM_PHRASES = ['send it', 'yes, send it'] as const;
const CONFIRM = /^(yes,?\s+)?send it[.!]?$/i;
const CANCEL = /^(cancel|never mind|don'?t send|do not send|stop|drop it)[.!]?$/i;

export type HearResult =
  | { kind: 'sent'; receipt: SendReceipt; spoken: string }
  | { kind: 'draft-only'; receipt: SendReceipt; spoken: string }
  | { kind: 'cancelled'; spoken: string }
  | { kind: 'waiting'; spoken: string };

/**
 * One triage session. State: ranked -> draft awaiting confirm -> done.
 * hear() is the ONLY send path, and only an exact confirm phrase opens it.
 */
export class VoiceTriageSession {
  readonly ranked: RankedMessage[];
  private draft: ReplyDraft | null = null;
  private lastDraft: ReplyDraft | null = null;
  readonly receipts: SendReceipt[] = [];

  constructor(
    messages: InboxMessage[],
    private sender: Sender,
    private now: () => number = Date.now,
    private schoolDomains: string[] = DEFAULT_SCHOOL_DOMAINS,
  ) {
    this.ranked = rankInbox(messages, this.now(), schoolDomains);
  }

  summary(limit = 5): string {
    return spokenSummary(this.ranked, limit);
  }

  get pendingDraft(): ReplyDraft | null {
    return this.draft;
  }

  /** Draft still available to copy after a school draft-only confirm. */
  get copyableDraft(): ReplyDraft | null {
    return this.draft ?? this.lastDraft;
  }

  dictateIntent(messageId: string, intent: string): ReplyDraft {
    const found = this.ranked.find((r) => r.message.id === messageId);
    if (!found) throw new Error(`No message ${messageId} in this inbox.`);
    this.draft = draftReply(found.message, intent, this.schoolDomains);
    this.lastDraft = this.draft;
    return this.draft;
  }

  async hear(phrase: string): Promise<HearResult> {
    const said = phrase.trim().replace(/\s+/g, ' ');
    if (!this.draft)
      return { kind: 'waiting', spoken: 'No draft waiting. Dictate an intent first.' };
    if (CANCEL.test(said)) {
      const name = this.draft.toName;
      this.draft = null;
      this.lastDraft = null;
      return { kind: 'cancelled', spoken: `Dropped the draft to ${name}. Nothing sent.` };
    }
    if (!CONFIRM.test(said))
      return {
        kind: 'waiting',
        spoken: this.draft.school
          ? 'School mail stays a draft. Copy it when you are ready; it will not be sent.'
          : 'Not sent. Say "send it" (or "yes, send it") to send, or "cancel" to drop it.',
      };
    const draft = this.draft;
    const receipt: SendReceipt = {
      toName: draft.toName,
      toAddress: draft.toAddress,
      subject: draft.subject,
      at: new Date(this.now()).toISOString(),
      draftOnly: draft.school,
    };
    if (draft.school) {
      this.draft = null; // lastDraft kept: still copyable for paste
      this.receipts.push(receipt);
      return {
        kind: 'draft-only',
        receipt,
        spoken: `School mail: draft kept for copy-paste to ${draft.toName}. Not sent.`,
      };
    }
    try {
      await this.sender(draft);
    } catch (e) {
      // Send failed: no receipt, draft kept so the owner can retry or copy.
      return {
        kind: 'waiting',
        spoken: `Send failed (${String(e).replace(/^Error: /, '')}). ` +
          'Nothing was sent and no receipt was made. Draft kept — say "send it" to retry, or "cancel".',
      };
    }
    this.draft = null;
    this.receipts.push(receipt);
    return {
      kind: 'sent',
      receipt,
      spoken: `Sent to ${draft.toName} at ${receipt.at.slice(11, 16)}.`,
    };
  }
}

/** Synthetic practice inbox — labelled as such wherever it is shown. */
export function syntheticInbox(now: number): InboxMessage[] {
  const h = 3_600_000;
  return [
    { id: 'm1', fromName: 'Parish Office', fromAddress: 'office@example-parish.org', subject: 'Please reply today: weekend schedule', snippet: 'Can you confirm by tonight?', receivedAt: now - 1 * h, unread: true, needsReply: true, deadlineAt: now + 5 * h, knownSender: true },
    { id: 'm2', fromName: 'School Registrar', fromAddress: 'registrar@saintmeinrad.edu', subject: 'Form due this week', snippet: 'Please return the signed form.', receivedAt: now - 2 * h, unread: true, needsReply: true, deadlineAt: now + 48 * h, knownSender: true },
    { id: 'm3', fromName: 'A Friend', fromAddress: 'friend@example.com', subject: 'Dinner next week?', snippet: 'Are you free Thursday?', receivedAt: now - 3 * h, unread: true, needsReply: true, knownSender: true },
    { id: 'm4', fromName: 'Library', fromAddress: 'library@example.org', subject: 'Book ready for pickup', snippet: 'Held at the desk until Friday.', receivedAt: now - 4 * h, unread: true },
    { id: 'm5', fromName: 'Long Report', fromAddress: 'reports@example.org', subject: 'Quarterly summary', snippet: 'x'.repeat(320), receivedAt: now - 5 * h, unread: false },
    { id: 'm6', fromName: 'Weekly Digest', fromAddress: 'no-reply@digest.example.com', subject: 'Your weekly digest — unsubscribe', snippet: 'Top stories. Unsubscribe anytime.', receivedAt: now - 1 * h, unread: true },
    { id: 'm7', fromName: 'Shop Sale', fromAddress: 'sale@shop.example.com', subject: '50% off this weekend', snippet: 'Sale ends soon. Unsubscribe.', receivedAt: now - 30 * 60_000, unread: true },
    { id: 'm8', fromName: 'Mentor', fromAddress: 'mentor@example.org', subject: 'Notes from our meeting', snippet: 'Sharing the notes we discussed.', receivedAt: now - 8 * h, unread: false, knownSender: true },
    { id: 'm9', fromName: 'Bank Alert', fromAddress: 'alerts@bank.example.com', subject: 'Statement ready', snippet: 'Your statement is ready to view.', receivedAt: now - 10 * h, unread: false },
    { id: 'm10', fromName: 'Old Thread', fromAddress: 'someone@example.com', subject: 'Re: earlier question', snippet: 'Following up when you have a moment.', receivedAt: now - 26 * h, unread: false, needsReply: true },
  ];
}
