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

/** 'local-pending' = the desktop shell is present but the on-PC ears have
 *  not actually opened the microphone yet (first start downloads models).
 *  It is never dressed up as local hearing until the ears report ready. */
export type SttPath = 'local-ears' | 'local-pending' | 'browser' | 'unavailable';

export type LoopState =
  | 'idle' | 'listening' | 'hold-starting' | 'hold-to-talk' | 'hold-settling'
  | 'working' | 'speaking' | 'barge-in' | 'stopped' | 'corrected';

export type MidFlightKind = 'stop' | 'correction' | 'new-intent' | 'echo' | 'ignore';

export interface MidFlightDecision {
  kind: MidFlightKind;
  /** Plain words for the status line / log. Never claims more than happened.
   *  Built from the redacted text, never the raw transcript. */
  reason: string;
  /** For corrections: the in-flight request with the correction folded in.
   *  Execution text only — never record, log or summarise this. */
  amended?: string;
  /** Redacted amended request, safe for records/logs/summaries/acks. */
  amendedLabel?: string;
  /** Redacted transcript, safe for records/logs/summaries. */
  recordedText?: string;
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
  /** The actual sentences Kevo is speaking / just spoke this job,
   *  registered before each was spoken. This — not a stale last reply,
   *  not a voice-pack sample — is the echo reference. */
  speakingReference?: string;
}

/**
 * What does speech heard mid-flight mean? Order matters: Kevo's own
 * echo is classified FIRST, so its own voice can never self-command
 * (a spoken sentence containing "stop" heard back is echo, not a stop);
 * then an exact stop, then a correction amending the job in flight,
 * then anything else substantive as a new intent that replaces it.
 */
export function classifyMidFlight(raw: string, ctx: MidFlightContext): MidFlightDecision {
  const text = norm(raw);
  const b = bare(text);
  if (!b) return { kind: 'ignore', reason: 'Heard nothing usable.' };
  const reference = ctx.speakingReference ?? (ctx.speaking ? ctx.lastReply : undefined);
  if (reference && echoOverlap(text, reference) >= 0.8) {
    return { kind: 'echo', reason: 'That was my own voice coming back — ignored.' };
  }
  if (STOP.test(b)) {
    return { kind: 'stop', reason: ctx.speaking ? 'Stopped speaking and working.' : 'Stopped the work in flight.' };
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

/** The desk appends `("this" = <label>)` so the AI knows what "this"
 *  points at. That suffix must never pollute deterministic command
 *  text ("open this (\"this\" = Notes)" is not a command any parser
 *  knows): strip it for dispatch, keep the label for the AI query. */
export function stripMentionSuffix(text: string):
  { text: string; mention: string } {
  const m = text.match(/\s*\("this" = ([\s\S]*)\)\s*$/);
  if (!m) return { text, mention: '' };
  return { text: text.slice(0, m.index).trim(), mention: m[1].trim() };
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
  /** First mark wins (a receipt names the first real event), unless forced. */
  mark(name: string, force = false): number {
    const t = this.now();
    if (force || !this.marks.has(name)) this.marks.set(name, t);
    return t;
  }
  has(name: string): boolean { return this.marks.has(name); }
  delta(from: string, to: string): number | null {
    const a = this.marks.get(from), b = this.marks.get(to);
    return a == null || b == null ? null : Math.round(b - a);
  }
  lines(): string[] {
    const pairs: [string, string, string][] = [
      // 'first-sound' is marked by the speech engine's start event —
      // when sound actually plays, not when a sentence is queued.
      ['heard', 'first-sound', 'heard → first sound'],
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
/* Guards: mute ownership, hold-to-talk, one job at a time, clarify.   */
/* ------------------------------------------------------------------ */

/**
 * Who muted the microphone decides who may unmute it. An explicit user
 * mute is never undone by typed commands, Stop, speech ending, or a
 * wake tone — only by the user unmuting, or by holding talk (which
 * restores the mute on release). System mutes (Kevo speaking on the
 * browser path, wake tone) come and go underneath it.
 */
export class MutePolicy {
  userMuted = false;
  private systemMuted = false;
  private holding = false;
  /** The mute state the listener should actually be in. */
  effective(): boolean { return !this.holding && (this.userMuted || this.systemMuted); }
  setUserMuted(muted: boolean): boolean { this.userMuted = muted; return this.effective(); }
  setSystemMuted(muted: boolean): boolean { this.systemMuted = muted; return this.effective(); }
  setHolding(holding: boolean): boolean { this.holding = holding; return this.effective(); }
}

export interface HoldPriorState { listening: boolean; userMuted: boolean }

/**
 * Hold-to-talk lifecycle. Press captures the prior microphone state;
 * release flushes the phrase just spoken after a short settle grace
 * (the recogniser's last words arrive a beat after release), then
 * restores exactly the prior state — microphone off again if it was
 * off, user mute back on if it was on. The microphone never stays
 * open just because talk was held once.
 */
export class HoldToTalk {
  holding = false;
  settling = false;
  private prior: HoldPriorState | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  constructor(private opts: {
    settleMs?: number;
    onFlush: () => void;
    onRestore: (prior: HoldPriorState) => void;
    schedule?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
    cancel?: (timer: ReturnType<typeof setTimeout>) => void;
  }) {}

  start(prior: HoldPriorState): boolean {
    if (this.holding || this.settling) return false;
    this.holding = true;
    this.prior = prior;
    return true;
  }

  /** Release: finish the phrase, then restore the prior state. */
  release(): void {
    if (!this.holding) return;
    this.holding = false;
    this.settling = true;
    const schedule = this.opts.schedule ?? ((fn, ms) => setTimeout(fn, ms));
    this.timer = schedule(() => this.restoreNow(), this.opts.settleMs ?? 1400);
  }

  /** Restore immediately (mic failed to open, user turned it off, …). */
  restoreNow(): void {
    if (this.timer !== undefined) (this.opts.cancel ?? clearTimeout)(this.timer);
    this.timer = undefined;
    if (!this.holding && !this.settling) return;
    this.holding = false;
    this.settling = false;
    const prior = this.prior;
    this.prior = null;
    if (prior) { this.opts.onFlush(); this.opts.onRestore(prior); }
  }
}

/**
 * One job at a time, with a turn/token guard. A correction supersedes
 * the job in flight, but the amended job does not start its agent run
 * until the abandoned run has actually settled — never two concurrent
 * jobs. A stop during the correction acknowledgement supersedes the
 * acknowledgement token, so the amended job never starts. An abandoned
 * job finishing late cannot clear the replacement's thinking state.
 */
export class JobGate {
  private seq = 0;
  private active: Promise<unknown> | null = null;
  private thinkingOwner = 0;

  /** A new job (or the token a pending acknowledgement must still hold). */
  begin(): number { return ++this.seq; }
  /** Stop / replace: every earlier token is stale from here. */
  supersede(): number { return ++this.seq; }
  isCurrent(token: number): boolean { return token === this.seq; }

  noteThinking(token: number): void { this.thinkingOwner = token; }
  /** True only when `token` still owns the thinking state it may clear. */
  finishThinking(token: number): boolean {
    if (this.thinkingOwner !== token) return false;
    this.thinkingOwner = 0;
    return true;
  }

  /**
   * Run `fn` as job `token`, waiting for any abandoned run to settle
   * first. Returns undefined without running `fn` if the token was
   * superseded while waiting (stop during the wait cancels the job).
   */
  async run<T>(token: number, fn: () => Promise<T>, onWait?: () => void): Promise<T | undefined> {
    const prior = this.active;
    if (prior) {
      onWait?.();
      await prior.catch(() => {});
      if (!this.isCurrent(token)) return undefined;
    }
    const run = fn();
    this.active = run;
    try {
      return await run;
    } finally {
      if (this.active === run) this.active = null;
    }
  }
}

/**
 * "This/it" with nothing to point at: ask, and actually wait. The next
 * short answer is folded into the held request; a full new request
 * replaces it instead of being mangled into it; stop cancels it.
 */
export class ClarificationGate {
  private held: string | null = null;
  get waiting(): boolean { return this.held !== null; }
  ask(request: string): void { this.held = request; }
  cancel(): void { this.held = null; }
  /** Fold a short answer in, or report a fresh request. Null = not waiting. */
  answer(text: string): { combined: string } | { fresh: string } | null {
    if (this.held === null) return null;
    const held = this.held;
    this.held = null;
    const words = norm(text).split(' ').filter(Boolean);
    if (words.length <= 8 && !/^(stop|halt|cancel|never ?mind|forget it)$/i.test(bare(text))) {
      return { combined: `${held} ("this" = ${norm(text).replace(/[.!]+$/, '')})` };
    }
    return { fresh: text };
  }
}

/**
 * Keep the no-wake-word follow-up window open while a job is actually
 * active, renewing it instead of expiring mid-job on a fixed clock.
 * Returns the cancel function; cancelling stops renewal at once.
 */
export function renewWhileActive(
  active: () => boolean,
  renew: () => void,
  intervalMs = 30_000,
  schedule: (fn: () => void, ms: number) => ReturnType<typeof setTimeout> =
    (fn, ms) => setTimeout(fn, ms),
  cancel: (timer: ReturnType<typeof setTimeout>) => void = clearTimeout,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const tick = () => {
    if (stopped) return;
    if (!active()) return; // job ended: renewal ends with it
    renew();
    timer = schedule(tick, intervalMs);
  };
  renew();
  timer = schedule(tick, intervalMs);
  return () => { stopped = true; if (timer !== undefined) cancel(timer); };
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
  /** Actual sentences registered before they are spoken (echo reference). */
  private spoken: string[] = [];

  constructor(public sttPath: SttPath) {}

  /** The ears actually opened (or stopped): the label follows reality. */
  setSttPath(path: SttPath): void { this.sttPath = path; }
  get earsReady(): boolean { return this.sttPath === 'local-ears'; }

  /** Register a sentence as about to be spoken, before it is spoken. */
  noteSpeaking(sentence: string): void {
    const clean = norm(sentence);
    if (!clean) return;
    this.spoken.push(clean);
    while (this.spoken.length > 8 || this.spoken.join(' ').length > 2000) this.spoken.shift();
  }
  /** The echo reference: the actual text Kevo is speaking this job. */
  speakingReference(): string { return this.spoken.join(' '); }
  clearSpeakingReference(): void { this.spoken = []; }

  /** Where the audio goes, said plainly. Local first; never dressed up. */
  sttLabel(): string {
    return this.sttPath === 'local-ears'
      ? 'Hearing runs on this PC — audio stays here.'
      : this.sttPath === 'local-pending'
        ? 'On-PC hearing is not open yet — turn the microphone on; the first start may download its models. Until it reports ready, Kevo is not hearing locally.'
        : this.sttPath === 'browser'
          ? 'Hearing uses the browser recogniser, which may send audio to its provider. The microphone stays open while Kevo thinks and rests while Kevo speaks; hold-to-talk interrupts. Talk-over-me needs the on-PC ears.'
          : 'Voice input is not available in this build — type instead.';
  }

  label(): string {
    switch (this.state) {
      case 'hold-starting': return 'Opening the microphone…';
      case 'hold-to-talk': return 'Listening — release to send. I stopped talking so you can.';
      case 'hold-settling': return 'Released — finishing the phrase, then the microphone returns to how it was.';
      case 'listening': return 'Listening. Keep talking while I work — say "stop" or correct me.';
      case 'working': return this.sttPath === 'browser'
        ? 'Working — microphone open while I think: "stop", "make the subject …", or a new request. It rests while I speak.'
        : 'Working — keep talking: "stop", "make the subject …", or a new request.';
      case 'speaking': return this.sttPath === 'local-ears'
        ? 'Speaking — talk over me and I will stop and listen.'
        : 'Speaking — microphone resting while I talk; hold the talk button to interrupt me.';
      case 'barge-in': return 'Heard you over my voice — stopped speaking, listening now.';
      case 'stopped': return 'Stopped. Nothing further will run from that request.';
      case 'corrected': return 'Correction in — working on the amended request.';
      default: return 'Voice loop ready.';
    }
  }

  holdStarting(): void { this.state = 'hold-starting'; }
  /** Only once the microphone is actually open may the label say Listening. */
  holdStart(): void { this.state = 'hold-to-talk'; }
  holdSettling(): void { if (this.state.startsWith('hold-')) this.state = 'hold-settling'; }
  holdEnd(restore: LoopState = 'idle'): void {
    if (this.state.startsWith('hold-')) this.state = restore;
  }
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
      'A correction reruns the agent on the amended request; that rerun may send or delete only under the same approval fences as any request — the correction itself approves nothing.',
    ].join('\n');
  }

  beginWork(request: string): void {
    this.events.push({ kind: 'request', text: request });
    this.currentRequest = request;
    // An amended job keeps the receipt so correction → applied measures
    // the real gap; 'heard' restarts for the amended run.
    if (this.state !== 'corrected') this.latency = new LatencyReceipt();
    this.latency.mark('heard', true);
    this.clearSpeakingReference();
    this.mentions.learnFrom(request);
    this.state = 'working';
  }
  /** The amended job actually started: only now is the correction applied. */
  correctionApplied(): void { this.latency.mark('correction-applied'); }
  beginSpeaking(): void { if (this.state === 'working') this.state = 'speaking'; }
  bargeIn(): void {
    this.latency.mark('barge-in');
    this.state = 'barge-in';
  }
  speechStopped(): void { this.latency.mark('speech-stopped'); }
  finish(): void {
    this.state = 'idle';
    this.currentRequest = '';
    this.clearSpeakingReference();
  }

  /** New conversation: mentions, transcript, events and latency from the
   *  old conversation must not leak into the fresh one. */
  resetConversation(): void {
    this.state = 'idle';
    this.mentions.clear();
    this.interimTranscript = '';
    this.finalTranscript = '';
    this.events = [];
    this.currentRequest = '';
    this.lastDecision = null;
    this.latency = new LatencyReceipt();
    this.clearSpeakingReference();
  }

  /**
   * Route speech heard while working/speaking through the classifier.
   * `redact` is applied BEFORE anything is recorded: events, summary,
   * mentions, currentRequest, lastDecision and reason only ever hold
   * the redacted text. The raw transcript survives only in the returned
   * decision's execution fields (amended), which the desk must not log.
   */
  midFlight(
    text: string,
    ctx: Omit<MidFlightContext, 'currentRequest' | 'speakingReference'>,
    redact: (t: string) => string = (t) => t,
  ): MidFlightDecision {
    const recorded = redact(text);
    const decision = classifyMidFlight(text, {
      ...ctx,
      currentRequest: this.currentRequest,
      speakingReference: this.speakingReference() || undefined,
    });
    decision.recordedText = recorded;
    if (decision.kind === 'correction') {
      decision.reason = `Correction folded into the job in flight: "${recorded}"`;
      decision.amendedLabel = amendRequest(this.currentRequest, recorded);
    } else if (decision.kind === 'ignore' && recorded !== text) {
      decision.reason = 'Heard a private capture request mid-flight — too little to act on, work continues.';
    }
    // lastDecision is a record: store the redacted form only.
    this.lastDecision = {...decision, amended: decision.amendedLabel};
    if (decision.kind === 'stop') {
      this.latency.mark('stop'); this.state = 'stopped';
      this.events.push({ kind: 'stop', text: recorded });
    }
    if (decision.kind === 'correction') {
      this.latency.mark('correction');
      this.currentRequest = decision.amendedLabel ?? this.currentRequest;
      this.mentions.learnFrom(recorded);
      this.state = 'corrected';
      this.events.push({ kind: 'correction', text: recorded });
      // 'correction-applied' is marked when the amended job actually
      // starts (correctionApplied), not at classification time.
    }
    if (decision.kind === 'new-intent') this.events.push({ kind: 'new-intent', text: recorded });
    if (decision.kind === 'echo') this.events.push({ kind: 'echo-ignored', text: recorded });
    return decision;
  }
}
