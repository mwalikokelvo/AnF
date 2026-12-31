// Driving voice gate: honest, functioning, and explicitly NOT speaker
// verification. There is no voiceprint model in AnF, so this gate never
// claims to know who spoke. While driving mode is on, a heard utterance
// only acts when it starts with the enrolled passphrase (or arrives inside
// the short unlock window that passphrase opened) AND matches the driving
// allowlist (call / navigate / music / note). Navigation-announcement
// patterns and other people's speech are ignored or refused with a receipt,
// and anything refused is queued for a visual look when stopped — never
// acted on, never silently dropped. Calls need a second, separate
// confirmation utterance. Anyone who knows the passphrase can pass the
// gate; the UI must say so (see DRIVING_GATE_HONEST_LABEL).

export const DRIVING_GATE_HONEST_LABEL =
  'Driving gate is a passphrase, not voice recognition: AnF cannot tell ' +
  'who spoke. Anyone who knows your passphrase can pass it. Navigation ' +
  'announcements are ignored by wording pattern, not by voice. Calls and ' +
  'directions are queued for you to tap when stopped — AnF does not place ' +
  'calls or start navigation by voice.';

export type DrivingCommandKind = 'call' | 'navigate' | 'music' | 'note';
export type DrivingVerdict =
  | 'acted'
  | 'needs-confirm'
  | 'ignored-navigation'
  | 'refused-unknown-speaker'
  | 'refused-not-allowlisted'
  | 'refused-no-passphrase'
  | 'cancelled'
  | 'off';

export interface DrivingDecision {
  verdict: DrivingVerdict;
  kind?: DrivingCommandKind;
  argument?: string;
  reply: string;
  queued: boolean;
}

export interface DrivingReceipt {
  at: number;
  verdict: DrivingVerdict;
  kind?: DrivingCommandKind;
  heard: string;
}

export interface QueuedUtterance {
  at: number;
  verdict: DrivingVerdict;
  text: string;
}

const UNLOCK_MS = 60_000;
const CONFIRM_MS = 30_000;
const MAX_RECEIPTS = 100;
const MAX_QUEUED = 50;

export function normalizePhrase(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

// Local obfuscation only, so the passphrase is not stored or logged in plain
// text. This is not cryptography and the UI must not claim it is.
export function hashPassphrase(normalized: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < normalized.length; i++) {
    h1 = Math.imul(h1 ^ normalized.charCodeAt(i), 0x01000193) >>> 0;
    h2 = Math.imul(h2 + normalized.charCodeAt(i), 31) >>> 0;
  }
  return `dg1:${h1.toString(16)}:${h2.toString(16)}:${normalized.length}`;
}

const WEAK = new Set([
  'yes', 'no', 'ok', 'okay', 'kevo', 'hello', 'hey kevo', 'confirm',
  'call', 'music', 'note', 'stop', 'go', 'please', 'thank you',
]);

export function passphraseProblem(raw: string): string | null {
  const p = normalizePhrase(raw);
  if (p.split(' ').filter(Boolean).length < 2) return 'Use at least two words.';
  if (p.length < 6) return 'Use at least six characters.';
  if (WEAK.has(p)) return 'That phrase is too common — pick something only you would say.';
  if (/^(call|navigate|play|pause|note|capture|confirm|cancel)\b/.test(p)) {
    return 'Do not start the passphrase with a command word.';
  }
  return null;
}

// Navigation-announcement wording, matched before the allowlist so a satnav
// can never become a command, even inside an unlock window.
const NAV_PATTERNS: RegExp[] = [
  /\bin \d+ (metres?|meters?|kilometres?|kilometers?|miles?|feet|yards?)\b/,
  /\b(turn|keep|bear|stay|continue|head|proceed|merge|exit|take the exit)\b.*\b(left|right|straight|north|south|east|west|exit|ramp)\b/,
  /\b(recalculating|rerouting|you have arrived|arriving at|destination is on)\b/,
  /\b(at the (roundabout|traffic light|next junction)|take the (first|second|third|fourth) exit)\b/,
  /\b(speed (limit|camera)|traffic (ahead|on your route)|road works ahead)\b/,
  /^(turn|keep|continue|head|merge|exit)\b/,
];

export function looksLikeNavigation(normalized: string): boolean {
  return NAV_PATTERNS.some((re) => re.test(normalized));
}

interface Parsed { kind: DrivingCommandKind; argument: string }

function parseAllowlisted(command: string): Parsed | null {
  let m = command.match(/^(?:call|phone|ring)\s+(.+)$/);
  if (m) return { kind: 'call', argument: m[1].trim() };
  m = command.match(/^(?:navigate to|directions to|take me to|drive to|route to)\s+(.+)$/);
  if (m) return { kind: 'navigate', argument: m[1].trim() };
  if (/^(pause|resume|next|skip|previous)$/.test(command)
    || /^(play|pause|resume|stop|next|skip|previous)\s+(music|song|track|the music)\b/.test(command)
    || /^play\s+\S/.test(command)) {
    return { kind: 'music', argument: command };
  }
  m = command.match(/^(?:note that|note|capture note|remember that)\s+(.+)$/);
  if (m) return { kind: 'note', argument: m[1].trim() };
  return null;
}

export class DrivingGate {
  enabled = false;
  private passphraseHash: string | null = null;
  private passphraseWords = 0;
  private unlockedUntil = 0;
  private pendingCall: { callee: string; expiresAt: number } | null = null;
  readonly receipts: DrivingReceipt[] = [];
  readonly queued: QueuedUtterance[] = [];

  constructor(private now: () => number = () => Date.now()) {}

  get enrolled(): boolean { return this.passphraseHash !== null; }
  get unlocked(): boolean { return this.enabled && this.now() < this.unlockedUntil; }
  get pendingCallee(): string | null {
    return this.pendingCall && this.now() < this.pendingCall.expiresAt
      ? this.pendingCall.callee : null;
  }

  enroll(raw: string): string | null {
    const problem = passphraseProblem(raw);
    if (problem) return problem;
    const p = normalizePhrase(raw);
    this.passphraseHash = hashPassphrase(p);
    this.passphraseWords = p.split(' ').length;
    this.lock();
    return null;
  }

  restoreHash(hash: string | null, words: number): void {
    if (hash && /^dg1:[0-9a-f]+:[0-9a-f]+:\d+$/.test(hash) && words >= 2) {
      this.passphraseHash = hash;
      this.passphraseWords = words;
    }
  }

  get storedHash(): string | null { return this.passphraseHash; }
  get storedWords(): number { return this.passphraseWords; }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) this.lock();
  }

  lock(): void {
    this.unlockedUntil = 0;
    this.pendingCall = null;
  }

  clearQueued(): void { this.queued.length = 0; }

  private record(verdict: DrivingVerdict, heard: string, kind?: DrivingCommandKind): void {
    this.receipts.push({ at: this.now(), verdict, kind, heard: heard.slice(0, 120) });
    if (this.receipts.length > MAX_RECEIPTS) this.receipts.splice(0, this.receipts.length - MAX_RECEIPTS);
  }

  private queue(verdict: DrivingVerdict, text: string): void {
    this.queued.push({ at: this.now(), verdict, text: text.slice(0, 200) });
    if (this.queued.length > MAX_QUEUED) this.queued.splice(0, this.queued.length - MAX_QUEUED);
  }

  private decide(d: DrivingDecision, heardForReceipt: string): DrivingDecision {
    this.record(d.verdict, heardForReceipt, d.kind);
    return d;
  }

  /**
   * Judge one heard utterance. The caller acts only on verdict 'acted'
   * (note/music for real; call/navigate queued for a tap when stopped —
   * this gate never places a call or starts navigation itself).
   */
  hear(raw: string): DrivingDecision {
    const heard = normalizePhrase(raw);
    if (!this.enabled) return { verdict: 'off', reply: '', queued: false };
    if (!heard) {
      return this.decide({ verdict: 'refused-unknown-speaker', reply: '', queued: false }, '(empty)');
    }
    if (!this.enrolled) {
      if (looksLikeNavigation(heard)) {
        return this.decide({ verdict: 'ignored-navigation', reply: '', queued: false }, heard);
      }
      this.queue('refused-no-passphrase', heard);
      return this.decide({
        verdict: 'refused-no-passphrase', queued: true,
        reply: 'Driving mode is on but no passphrase is set. Nothing acted on.',
      }, heard);
    }

    const words = heard.split(' ');
    let command = heard;
    let proved = this.unlocked;
    let provedByPassphrase = false;
    let redacted = heard;
    if (words.length >= this.passphraseWords) {
      const head = words.slice(0, this.passphraseWords).join(' ');
      if (hashPassphrase(head) === this.passphraseHash) {
        proved = true;
        provedByPassphrase = true;
        command = words.slice(this.passphraseWords).join(' ');
        redacted = command ? `[passphrase] ${command}` : '[passphrase]';
        this.unlockedUntil = this.now() + UNLOCK_MS;
      }
    }

    // Navigation wording is ignored unless the passphrase was spoken in
    // this same utterance (then it is a deliberate command, e.g. a note
    // mentioning a turn). This also covers satnav speech inside an
    // unlock window: no passphrase in the utterance, no action.
    if (!provedByPassphrase && looksLikeNavigation(heard)) {
      return this.decide({ verdict: 'ignored-navigation', reply: '', queued: false }, heard);
    }

    if (!proved) {
      this.queue('refused-unknown-speaker', heard);
      return this.decide({ verdict: 'refused-unknown-speaker', reply: '', queued: true }, heard);
    }

    if (!command) {
      return this.decide({
        verdict: 'acted', queued: false,
        reply: 'Driving gate open for one minute. Say call, navigate, music, or note.',
      }, redacted);
    }

    if (/^(confirm|confirm call|yes call|call now)$/.test(command)) {
      if (!provedByPassphrase) {
        return this.decide({
          verdict: 'refused-unknown-speaker', queued: false,
          reply: 'Say your passphrase, then confirm call.',
        }, redacted);
      }
      const callee = this.pendingCallee;
      if (!callee) {
        return this.decide({
          verdict: 'refused-not-allowlisted', queued: false,
          reply: 'Nothing to confirm. Say call, then the name.',
        }, redacted);
      }
      this.pendingCall = null;
      this.queue('acted', `call ${callee} (confirmed; tap to place when stopped)`);
      return this.decide({
        verdict: 'acted', kind: 'call', argument: callee, queued: true,
        reply: `Call to ${callee} queued. Tap to place it when stopped — I do not dial by voice.`,
      }, redacted);
    }
    if (/^(cancel|cancel call|never mind|forget it)$/.test(command)) {
      const had = this.pendingCall !== null;
      this.pendingCall = null;
      return this.decide({
        verdict: 'cancelled', queued: false,
        reply: had ? 'Call cancelled.' : 'Nothing to cancel.',
      }, redacted);
    }

    const parsed = parseAllowlisted(command);
    if (!parsed) {
      this.queue('refused-not-allowlisted', command);
      return this.decide({
        verdict: 'refused-not-allowlisted', queued: true,
        reply: 'Not while driving. Queued for when you stop.',
      }, redacted);
    }

    if (parsed.kind === 'call') {
      this.pendingCall = { callee: parsed.argument, expiresAt: this.now() + CONFIRM_MS };
      return this.decide({
        verdict: 'needs-confirm', kind: 'call', argument: parsed.argument, queued: false,
        reply: `Call ${parsed.argument}? Say your passphrase, then confirm call. Or cancel.`,
      }, redacted);
    }
    if (parsed.kind === 'navigate') {
      this.queue('acted', `navigate to ${parsed.argument} (tap to start when stopped)`);
      return this.decide({
        verdict: 'acted', kind: 'navigate', argument: parsed.argument, queued: true,
        reply: `Directions to ${parsed.argument} queued. Tap to start when stopped.`,
      }, redacted);
    }
    if (parsed.kind === 'note') {
      return this.decide({
        verdict: 'acted', kind: 'note', argument: parsed.argument, queued: false,
        reply: 'Note captured.',
      }, redacted);
    }
    return this.decide({
      verdict: 'acted', kind: 'music', argument: parsed.argument, queued: false,
      reply: 'Opening Music. Playback controls are there — AnF does not pause or skip by voice yet.',
    }, redacted);
  }
}
