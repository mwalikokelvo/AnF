/**
 * Transparent meeting copilot — original AnF code.
 *
 * Pattern learned from floating meeting assistants (hear the meeting,
 * suggest what to say next), rebuilt consent-first:
 * - Nothing starts until the user confirms consent AND that everyone in
 *   the meeting has been told. There is no hidden mode, no screen-share
 *   concealment, and no covert recording anywhere in this module.
 * - The listening state is always visible (see `indicator()`); paused
 *   means transcript lines are refused, not quietly kept.
 * - Local-only by construction: pure functions over lines already on this
 *   device (typed, pasted, or fed by the local ears/transcription path).
 *   No network, no storage — the caller decides what to save, and
 *   `deleteSession()` wipes everything held here.
 * - Suggestions are honest scaffolds with [brackets] for facts only the
 *   user knows; the copilot never invents an answer, a date, or a name.
 */

export type CopilotState = 'idle' | 'listening' | 'paused' | 'ended';

export interface TranscriptLine { speaker: string; text: string; at: string }
export interface ConsentRecord {
  confirmedAt: string;
  participantsInformed: true;
  localOnly: true;
}
export interface SuggestionCard { kind: string; say: string; why: string }

const MAX_LINES = 500;
const SECRET = /(sk-[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|Bearer\s+[A-Za-z0-9._-]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:password|passwd|api[_-]?key|access[_-]?token|secret)\s*[:=]\s*\S+)/gi;

export const redactSecrets = (text: string) => text.replace(SECRET, '[redacted]');

export class MeetingCopilot {
  state: CopilotState = 'idle';
  consent: ConsentRecord | null = null;
  private lines: TranscriptLine[] = [];

  /** Start only with explicit consent + everyone informed. Refuses otherwise. */
  start(opts: { consentConfirmed: boolean; participantsInformed: boolean; now?: Date }): void {
    if (this.state === 'listening' || this.state === 'paused')
      throw new Error('A session is already running — end or delete it first.');
    if (this.state === 'ended')
      throw new Error('Previous session ended — save or delete it before starting another.');
    if (!opts.consentConfirmed)
      throw new Error('Consent not confirmed — the copilot stays off.');
    if (!opts.participantsInformed)
      throw new Error('Tell everyone in the meeting first — no covert listening.');
    this.consent = {
      confirmedAt: (opts.now ?? new Date()).toISOString(),
      participantsInformed: true,
      localOnly: true,
    };
    this.lines = [];
    this.state = 'listening';
  }

  /** The always-visible state banner. Listening is never presented as off. */
  indicator(): string {
    switch (this.state) {
      case 'listening': return '● Listening — visible to you, local only. Tell the room it is on.';
      case 'paused': return '❚❚ Paused — nothing is being captured or kept.';
      case 'ended': return '■ Ended — review, save, or delete the transcript.';
      default: return '○ Off — consent and telling the room come first.';
    }
  }

  /** Accept a transcript line only while listening. Paused/idle lines are refused, never stored. */
  addLine(speaker: string, text: string, at = new Date()): TranscriptLine {
    if (this.state !== 'listening')
      throw new Error(`Not listening (${this.state}) — line refused, nothing kept.`);
    const clean = redactSecrets(text.replace(/\s+/g, ' ').trim());
    if (!clean) throw new Error('Empty line.');
    if (this.lines.length >= MAX_LINES)
      throw new Error(`Transcript full (${MAX_LINES} lines) — end and save, or delete.`);
    const line = { speaker: (speaker.replace(/\s+/g, ' ').trim() || 'Speaker').slice(0, 60), text: clean.slice(0, 2000), at: at.toISOString() };
    this.lines.push(line);
    return line;
  }

  pause(): void {
    if (this.state !== 'listening') throw new Error(`Cannot pause from ${this.state}.`);
    this.state = 'paused';
  }

  resume(): void {
    if (this.state !== 'paused') throw new Error(`Cannot resume from ${this.state}.`);
    this.state = 'listening';
  }

  end(): void {
    if (this.state !== 'listening' && this.state !== 'paused')
      throw new Error(`Cannot end from ${this.state}.`);
    this.state = 'ended';
  }

  /** Wipe transcript and consent record; back to idle. Irreversible by design. */
  deleteSession(): void {
    this.lines = [];
    this.consent = null;
    this.state = 'idle';
  }

  transcript(): readonly TranscriptLine[] { return this.lines; }

  suggestions(goal = ''): SuggestionCard[] {
    return suggestWhatToSay(this.lines, goal);
  }

  toMarkdown(title = 'Meeting notes'): string {
    if (!this.consent) throw new Error('No session to save.');
    const body = this.lines.map((l) => `- **${l.speaker}:** ${l.text}`).join('\n') || '- (no lines captured)';
    const cards = this.suggestions().map((c) => `- (${c.kind}) “${c.say}”`).join('\n');
    return `# ${title}\n\nConsent confirmed ${this.consent.confirmedAt}; everyone informed; local only.\n\n## Transcript\n${body}\n\n## Suggested lines\n${cards}\n`;
  }
}

const QUESTION = /\?\s*$|^(what|when|where|who|why|how|can|could|would|do|does|did|is|are|will)\b/i;
const DECISION = /\b(decide|decision|choose|option|agree|approve|go with)\b/i;
const DEADLINE = /\b(deadline|due|by (mon|tue|wed|thu|fri|sat|sun|tomorrow|next|the \d)|ship|deliver)\b/i;
const DISAGREE = /\b(but|however|concern|worried|disagree|risk|problem)\b/i;
const ACTION = /\b(i will|i'll|we need|action|follow up|send|prepare|check)\b/i;

/** Deterministic local heuristics over recent context — no model, no network. */
export function suggestWhatToSay(lines: readonly TranscriptLine[], goal = ''): SuggestionCard[] {
  const cards: SuggestionCard[] = [];
  const recent = lines.slice(-6);
  const last = recent[recent.length - 1];
  if (!last) {
    cards.push({
      kind: 'Open',
      say: goal.trim()
        ? `Thanks everyone. My goal today is ${goal.trim()}. Can we start there?`
        : 'Thanks everyone. Can we agree what a good outcome from this meeting looks like?',
      why: 'No transcript yet — open by naming the outcome.',
    });
    return cards;
  }
  const joined = recent.map((l) => l.text).join(' ');
  if (QUESTION.test(last.text.trim())) {
    cards.push(
      { kind: 'Answer', say: 'Short answer: [your answer]. The reason is [one reason].', why: `${last.speaker} asked a question — answer first, then explain.` },
      { kind: 'Clarify', say: 'Before I answer — do you mean [option A] or [option B]?', why: 'Use when the question could mean two things; guessing wastes the room.' },
      { kind: 'Buy time honestly', say: 'I don’t know yet. I’ll check and come back by [time].', why: 'Never invent a fact to fill silence.' },
    );
  }
  if (DECISION.test(joined))
    cards.push({ kind: 'Decide', say: 'Sounds like we’re choosing between [A] and [B]. I lean [A] because [reason] — any objection?', why: 'A decision is on the table; name the options and invite dissent.' });
  if (DEADLINE.test(joined))
    cards.push({ kind: 'Commit', say: 'To be clear: I’ll deliver [thing] by [date]. If that slips, I’ll say so early.', why: 'A deadline was mentioned — commit specifically or renegotiate now.' });
  if (DISAGREE.test(joined))
    cards.push({ kind: 'Acknowledge', say: 'I hear the concern about [topic]. What would need to be true for this to work?', why: 'Concern raised — surface the condition instead of arguing past it.' });
  if (ACTION.test(joined))
    cards.push({ kind: 'Next step', say: 'So the next step is [action], owned by [name], by [date]. Agreed?', why: 'Action language heard — pin owner and date before moving on.' });
  if (!cards.length)
    cards.push(
      { kind: 'Summarise', say: 'Let me check I’ve got this: [one-sentence summary]. Is that right?', why: 'No clear cue — a summary keeps everyone aligned.' },
      { kind: 'Ask', say: 'What’s the biggest risk we haven’t named yet?', why: 'Opens the floor without committing to anything.' },
    );
  return cards.slice(0, 4);
}
