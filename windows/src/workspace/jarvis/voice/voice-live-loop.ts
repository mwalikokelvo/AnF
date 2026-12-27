/**
 * Voice live loop — talk while Kevo works, correct it mid-flight.
 *
 * Pattern adopted from studying real-time computer-use assistants
 * (one live loop: voice in, work in the open, keep talking / correct
 * while it works, remembers what was mentioned). Original code.
 *
 * This core is pure and transcript-level: the desk feeds it final
 * transcripts from whichever ears are running (on-PC sherpa-onnx ears
 * first — private audio stays on the device; the browser recogniser
 * only where that is all the build has, and the label says so).
 * It decides what an utterance heard *while Kevo is working or
 * speaking* means: stop, a correction to the job in flight, a new
 * intent that replaces it, Kevo's own voice echoing back, or noise.
 * It never executes anything itself.
 */

export type SttPath = 'local-ears' | 'browser' | 'unavailable';

export type LoopState =
  | 'idle' | 'listening' | 'hold-to-talk' | 'working'
  | 'speaking' | 'barge-in' | 'stopped' | 'corrected';

export type MidFlightKind = 'stop' | 'correction' | 'new-intent' | 'echo' | 'ignore';

export interface MidFlightDecision {
  kind: MidFlightKind;
  /** Plain words for the status line / log. Never claims more than happened. */
  reason: string;
  /** For corrections: the in-flight request with the correction folded in. */
  amended?: string;
}

const norm = (s: string) => s.trim().replace(/\s+/g, ' ');
const bare = (s: string) =>
  norm(s).toLowerCase().replace(/^(hey |okay |ok )?kevo[, ]*/i, '').replace(/[.!]+$/, '');

/** Word overlap of `heard` against Kevo's own last reply (echo guard). */
export function echoOverlap(heard: string, lastReply: string): number {
  const words = (s: string) => bare(s).split(/[^a-z0-9']+/).filter((w) => w.length > 2);
  const h = words(heard);
  if (!h.length || !lastReply) return 0;
  const reply = new Set(words(lastReply));
  return h.filter((w) => reply.has(w)).length / h.length;
}

// "stop" alone (or with please/now/that) stops the loop. "stop the
// music" names an object: that is a new intent for the agent, not a
// loop stop — swallowing it here would eat a real command.
const STOP = /^(stop|halt|cancel|pause|quiet|never ?mind|forget it|shut up|enough|wait)( (please|now|that|it|talking|speaking|working))?$/;
const CORRECTION =
  /^(no[, ]|actually\b|wait[, ]|make (the|it|that)\b|change\b|instead\b|use\b|call it\b|subject\b|the subject\b|faster$|slower$|go faster\b|not that\b|i meant\b|sorry[, ])/;

/** Fold a correction into the request in flight. Subject corrections replace, never stack. */
export function amendRequest(current: string, correction: string): string {
  const subject = correction.match(/\bsubject\s+(.+)$/i);
  if (subject) {
    const cleaned = current.replace(/\s*(and\s+)?(make\s+)?the subject\s+[^.]+/i, '').trim();
    return `${cleaned} and make the subject ${subject[1].trim().replace(/\.$/, '')}`;
  }
  return `${norm(current)}. Correction: ${norm(correction)}`;
}

export interface MidFlightContext {
  working: boolean;
  speaking: boolean;
  currentRequest?: string;
  lastReply?: string;
}

/**
 * What does speech heard mid-flight mean? Order matters: an exact
 * stop wins over everything, Kevo's own echo never becomes a command,
 * a correction amends the job in flight, anything else substantive
 * is a new intent that replaces it.
 */
export function classifyMidFlight(raw: string, ctx: MidFlightContext): MidFlightDecision {
  const text = norm(raw);
  const b = bare(text);
  if (!b) return { kind: 'ignore', reason: 'Heard nothing usable.' };
  if (STOP.test(b)) {
    return { kind: 'stop', reason: ctx.speaking ? 'Stopped speaking and working.' : 'Stopped the work in flight.' };
  }
  if (ctx.speaking && echoOverlap(text, ctx.lastReply ?? '') >= 0.8) {
    return { kind: 'echo', reason: 'That was my own voice coming back — ignored.' };
  }
  if (CORRECTION.test(b) && ctx.currentRequest) {
    return {
      kind: 'correction',
      reason: `Correction folded into the job in flight: "${text}"`,
      amended: amendRequest(ctx.currentRequest, text),
    };
  }
  if (b.split(' ').length < 2) {
    return { kind: 'ignore', reason: `Heard "${text}" mid-flight — too little to act on, work continues.` };
  }
  return { kind: 'new-intent', reason: 'New request replaces the one in flight.' };
}

/* ------------------------------------------------------------------ */
/* Session memory of mentions: what "this/it/that" points at.          */
/* ------------------------------------------------------------------ */

export interface Mention { label: string; kind: string; at: number }

// Bare "it" is usually grammar ("what time is it"), not a pointer:
// only demonstratives, or "it" as the object of an action verb, resolve.
const PRONOUN = /\b(this|that|these|those)\b|\b(send|move|delete|read|open|play|make|change|tell)\b[^.]*\bit\b/i;

export class MentionMemory {
  private mentions: Mention[] = [];
  constructor(private ttlMs = 10 * 60_000, private cap = 12) {}

  remember(label: string, kind = 'item', at = Date.now()): void {
    const clean = norm(label);
    if (!clean) return;
    this.mentions = this.mentions.filter((m) => m.label.toLowerCase() !== clean.toLowerCase());
    this.mentions.unshift({ label: clean, kind, at });
    this.mentions = this.mentions.slice(0, this.cap);
  }

  /** Learn mentions from a request itself ("email to Andrew", "note about the crit"). */
  learnFrom(request: string, at = Date.now()): void {
    const person = request.match(/\b(?:to|for|with)\s+([A-Z][\w'-]*(?:\s+[A-Z][\w'-]*)?)/);
    if (person && !/^(Tomorrow|Today|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/.test(person[1])) {
      this.remember(person[1], 'person', at);
    }
    const subject = request.match(/\bsubject\s+(.+)$/i);
    if (subject) this.remember(subject[1].replace(/\.$/, ''), 'subject', at);
  }

  /**
   * Resolve "this/it" in a follow-up. An explicitly named mention in
   * the text wins over recency. No fresh mention: clarify, never guess.
   */
  resolve(text: string, at = Date.now()):
    | { label: string; via: 'named' | 'recent' }
    | { clarify: string }
    | null {
    if (!PRONOUN.test(text)) return null;
    const fresh = this.mentions.filter((m) => at - m.at <= this.ttlMs);
    const named = fresh.find((m) => text.toLowerCase().includes(m.label.toLowerCase()));
    if (named) return { label: named.label, via: 'named' };
    if (!fresh.length) {
      return { clarify: '"This/it" points at nothing mentioned this session — name it and I will not guess.' };
    }
    return { label: fresh[0].label, via: 'recent' };
  }

  list(): Mention[] { return [...this.mentions]; }
  clear(): void { this.mentions = []; }
}

/* ------------------------------------------------------------------ */
/* Sentence streaming: speak finished sentences while the rest writes. */
/* ------------------------------------------------------------------ */

export class SentenceStreamer {
  private buffer = '';
  /** Feed a chunk; returns sentences now complete enough to speak. */
  push(chunk: string): string[] {
    this.buffer += chunk;
    const out: string[] = [];
    // A sentence ends at . ! ? followed by space/end; decimals (3.5)
    // and initials (e.g. "Dr. Baker" is split — acceptable for speech)
    // are guarded only where a digit follows the dot.
    let m: RegExpMatchArray | null;
    while ((m = this.buffer.match(/^([\s\S]*?[.!?])(\s+|$)(?![0-9])/)) && m[1].trim().length > 1) {
      // Do not emit a trailing fragment that may still grow ("...wait")
      if (!m[2] && this.buffer.length === m[0].length) break;
      out.push(m[1].trim());
      this.buffer = this.buffer.slice(m[0].length);
    }
    return out;
  }
  flush(): string[] {
    const rest = this.buffer.trim();
    this.buffer = '';
    return rest ? [rest] : [];
  }
  pending(): string { return this.buffer; }
}

/* ------------------------------------------------------------------ */
/* Latency receipt: measured marks, honest deltas.                     */
/* ------------------------------------------------------------------ */

export class LatencyReceipt {
  private marks = new Map<string, number>();
  constructor(private now: () => number = () => performance.now()) {}
  mark(name: string): number {
    const t = this.now();
    if (!this.marks.has(name)) this.marks.set(name, t);
    return t;
  }
  delta(from: string, to: string): number | null {
    const a = this.marks.get(from), b = this.marks.get(to);
    return a == null || b == null ? null : Math.round(b - a);
  }
  lines(): string[] {
    const pairs: [string, string, string][] = [
      ['heard', 'first-sentence', 'heard → first spoken sentence'],
      ['heard', 'done', 'heard → done'],
      ['barge-in', 'speech-stopped', 'barge-in → speech stopped'],
      ['correction', 'correction-applied', 'correction → applied'],
      ['stop', 'speech-stopped', 'stop → speech stopped'],
    ];
    return pairs.flatMap(([a, b, label]) => {
      const d = this.delta(a, b);
      return d == null ? [] : [`${label}: ${d} ms`];
    });
  }
}

/* ------------------------------------------------------------------ */
/* Session: honest states for the desk status line.                    */
/* ------------------------------------------------------------------ */

export class VoiceLoopSession {
  state: LoopState = 'idle';
  readonly mentions = new MentionMemory();
  latency = new LatencyReceipt();
  currentRequest = '';
  lastDecision: MidFlightDecision | null = null;
  /** Live transcription surface state: interim words, then the final. */
  interimTranscript = '';
  finalTranscript = '';
  private events: { kind: string; text: string }[] = [];

  constructor(readonly sttPath: SttPath) {}

  /** Where the audio goes, said plainly. Local first; never dressed up. */
  sttLabel(): string {
    return this.sttPath === 'local-ears'
      ? 'Hearing runs on this PC — audio stays here.'
      : this.sttPath === 'browser'
        ? 'Hearing uses the browser recogniser, which may send audio to its provider. Hold-to-talk still works; talk-over-me needs the on-PC ears.'
        : 'Voice input is not available in this build — type instead.';
  }

  label(): string {
    switch (this.state) {
      case 'hold-to-talk': return 'Listening — release to send. I stopped talking so you can.';
      case 'listening': return 'Listening. Keep talking while I work — say "stop" or correct me.';
      case 'working': return 'Working — keep talking: "stop", "make the subject …", or a new request.';
      case 'speaking': return this.sttPath === 'local-ears'
        ? 'Speaking — talk over me and I will stop and listen.'
        : 'Speaking — hold the talk button to interrupt me.';
      case 'barge-in': return 'Heard you over my voice — stopped speaking, listening now.';
      case 'stopped': return 'Stopped. Nothing further will run from that request.';
      case 'corrected': return 'Correction in — working on the amended request.';
      default: return 'Voice loop ready.';
    }
  }

  holdStart(): void { this.state = 'hold-to-talk'; }
  holdEnd(): void { if (this.state === 'hold-to-talk') this.state = 'listening'; }
  noteInterim(text: string): void { this.interimTranscript = norm(text); }
  noteFinal(text: string): void {
    this.finalTranscript = norm(text);
    this.interimTranscript = '';
  }
  /** What the transcription surface shows, labelled for what it is. */
  transcriptLabel(): string {
    if (this.interimTranscript) return `Hearing: ${this.interimTranscript}`;
    if (this.finalTranscript) return `Heard: ${this.finalTranscript}`;
    return 'Nothing heard yet this session.';
  }
  /** Short spoken acknowledgement for a correction, sentence-sized. */
  correctionAck(decision: MidFlightDecision): string {
    const subject = decision.amended?.match(/make the subject (.+)$/i);
    return subject ? `Correction in. Subject: ${subject[1]}.` : 'Correction in. Working on the amended request.';
  }
  /** Session summary/receipt: requests, corrections, stops, mentions, latency. */
  summary(): string {
    const lines = this.events.map((e) => `- [${e.kind}] ${e.text}`);
    const mentions = this.mentions.list().map((m) => m.label);
    return [
      '## Voice live loop session',
      ...(lines.length ? lines : ['- Nothing yet this session.']),
      mentions.length ? `Mentioned: ${mentions.join(', ')}` : 'Mentioned: nothing yet.',
      ...this.latency.lines().map((l) => `Latency — ${l}`),
      this.sttLabel(),
      'Planning and corrections sent nothing and deleted nothing by themselves.',
    ].join('\n');
  }

  beginWork(request: string): void {
    this.events.push({ kind: 'request', text: request });
    this.currentRequest = request;
    this.latency = new LatencyReceipt();
    this.latency.mark('heard');
    this.mentions.learnFrom(request);
    this.state = 'working';
  }
  beginSpeaking(): void { if (this.state === 'working') this.state = 'speaking'; }
  bargeIn(): void {
    this.latency.mark('barge-in');
    this.state = 'barge-in';
  }
  speechStopped(): void { this.latency.mark('speech-stopped'); }
  finish(): void { this.state = 'idle'; this.currentRequest = ''; }

  /** Route speech heard while working/speaking through the classifier. */
  midFlight(text: string, ctx: Omit<MidFlightContext, 'currentRequest'>): MidFlightDecision {
    const decision = classifyMidFlight(text, { ...ctx, currentRequest: this.currentRequest });
    this.lastDecision = decision;
    if (decision.kind === 'stop') {
      this.latency.mark('stop'); this.state = 'stopped';
      this.events.push({ kind: 'stop', text });
    }
    if (decision.kind === 'correction') {
      this.latency.mark('correction');
      this.currentRequest = decision.amended ?? this.currentRequest;
      this.mentions.learnFrom(text);
      this.state = 'corrected';
      this.events.push({ kind: 'correction', text });
      this.latency.mark('correction-applied');
    }
    if (decision.kind === 'new-intent') this.events.push({ kind: 'new-intent', text });
    if (decision.kind === 'echo') this.events.push({ kind: 'echo-ignored', text });
    return decision;
  }
}
