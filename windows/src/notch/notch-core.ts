// Always&Forever notch island — pure state and safety core (original).
// No DOM, no network, no keys. The host injects music, weather, system
// glances and the existing three-tier router; this file only decides what
// state the island is in, which lyric line is honestly current, and
// whether an ask may leave the device at all.

export type NotchState = 'idle' | 'lyric' | 'expanded' | 'ask';
export type Sensitivity = 'private' | 'public';
export type ServedTier = 'local' | 'A' | 'B';

export interface SyncedLine { time?: number; text: string }
export interface NowPlaying {
  title: string; artist?: string; playing: boolean;
  positionSec: number; durationSec?: number;
  lyrics?: { synced: boolean; lines: SyncedLine[] } | null;
}

export const AUTO_MINIMIZE_MS = 12_000;

/**
 * Deterministic state machine. Music never yanks the user out of the
 * expanded or ask states; an ask (or a parked approval) never
 * auto-minimizes; Escape always steps one level back.
 */
export class NotchMachine {
  state: NotchState = 'idle';
  hasMusic = false;
  private lastTouch = 0;

  touch(now: number): void { this.lastTouch = now; }

  musicChanged(playing: boolean, now: number): NotchState {
    this.hasMusic = playing;
    if (this.state === 'idle' && playing) this.state = 'lyric';
    else if (this.state === 'lyric' && !playing) this.state = 'idle';
    this.touch(now);
    return this.state;
  }

  expand(now: number): NotchState { this.state = 'expanded'; this.touch(now); return this.state; }
  openAsk(now: number): NotchState { this.state = 'ask'; this.touch(now); return this.state; }

  minimize(now: number): NotchState {
    this.state = this.hasMusic ? 'lyric' : 'idle';
    this.touch(now);
    return this.state;
  }

  /** Escape: ask -> expanded -> mini/idle. Never a dead end. */
  escape(now: number): NotchState {
    if (this.state === 'ask') { this.state = 'expanded'; this.touch(now); return this.state; }
    return this.minimize(now);
  }

  /**
   * Auto-minimize only the expanded card, only after real inactivity,
   * and never while an approval is parked waiting for the user.
   */
  tick(now: number, approvalParked = false): NotchState {
    if (this.state === 'expanded' && !approvalParked && now - this.lastTouch >= AUTO_MINIMIZE_MS) {
      this.state = this.hasMusic ? 'lyric' : 'idle';
    }
    return this.state;
  }
}

export type LyricGlance =
  | { kind: 'line'; text: string; index: number }
  | { kind: 'none'; note: string };

/** Current synced line only. Plain/absent lyrics are said plainly. */
export function currentLyric(track: NowPlaying | null): LyricGlance {
  if (!track) return { kind: 'none', note: 'Nothing playing.' };
  const lyrics = track.lyrics;
  if (!lyrics || !lyrics.lines.length) return { kind: 'none', note: 'No lyrics for this track.' };
  if (!lyrics.synced) return { kind: 'none', note: 'Lyrics are not time-synced.' };
  if (!Number.isFinite(track.positionSec)) return { kind: 'none', note: 'Playback position unavailable.' };
  let found = -1;
  for (let i = 0; i < lyrics.lines.length; i++) {
    const t = lyrics.lines[i].time;
    if (typeof t === 'number' && Number.isFinite(t) && t <= track.positionSec && (found < 0 || t >= (lyrics.lines[found].time ?? -1))) found = i;
  }
  if (found < 0) return { kind: 'none', note: 'Intro — first line has not started.' };
  const text = lyrics.lines[found].text.trim();
  return text ? { kind: 'line', text, index: found } : { kind: 'none', note: 'Instrumental break.' };
}

/** Time-of-day greeting, no name, no invented context. */
export function greeting(date: Date): string {
  const h = date.getHours();
  if (h < 5) return 'Hello, night owl';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

// ── Ask: local-first, approval-class parked ─────────────────────────────

/**
 * Words that mean an action with consequences, not a question. Matching
 * is deliberately broad: a false park costs one on-screen confirm, a
 * miss could let a spoken sentence sound like authorisation.
 */
const APPROVAL_CLASS =
  /\b(send|email|message|delete|remove|erase|buy|purchase|pay|order|book|release|publish|merge|deploy|install|uninstall|transfer|share|post|call|shut ?down|restart|format|wipe)\b/i;

export function isApprovalClass(prompt: string): boolean {
  return APPROVAL_CLASS.test(prompt);
}

export interface TierAnswer { text: string; servedBy: string; tier: ServedTier; note?: string }
export interface AskDeps {
  /** The existing three-tier router, injected by the host. */
  askTier: (req: { prompt: string; sensitivity: Sensitivity; preferCloud: boolean }) => Promise<TierAnswer>;
}
export interface AskOptions {
  sensitivity?: Sensitivity;          // default private
  preferCloud?: boolean;              // default false: local first, always
  /** Tier the host would use if cloud is chosen, when known up front. */
  plannedTier?: ServedTier;
  input?: 'typed' | 'voice';
  confirmed?: boolean;                // on-screen confirm only
}

export type AskOutcome =
  | { status: 'answered'; answer: TierAnswer; privacyLabel: string }
  | { status: 'parked'; prompt: string; note: string }
  | { status: 'refused'; note: string };

export function privacyLabel(sensitivity: Sensitivity, preferCloud: boolean): string {
  if (!preferCloud) return 'Local only — stays on this device.';
  return sensitivity === 'private'
    ? 'Private: local or Tier A only. Never a public-only provider.'
    : 'Public: may use a labelled public-only provider. No private details.';
}

/**
 * One ask, safely:
 * - approval-class text is parked until an on-screen confirm; voice
 *   alone never confirms, and confirming only asks the AI — the island
 *   itself executes nothing;
 * - local is the default (no cloud, no Gemini default);
 * - a private ask planned for Tier B is refused before any call, and a
 *   private answer that somehow comes back Tier B is discarded.
 */
export async function submitAsk(promptRaw: string, opts: AskOptions, deps: AskDeps): Promise<AskOutcome> {
  const prompt = promptRaw.trim();
  if (!prompt) return { status: 'refused', note: 'Nothing to ask yet.' };
  const sensitivity = opts.sensitivity ?? 'private';
  const preferCloud = opts.preferCloud ?? false;

  if (isApprovalClass(prompt) && !opts.confirmed) {
    return {
      status: 'parked', prompt,
      note: opts.input === 'voice'
        ? 'Heard, not done. Confirm on screen first — voice alone never authorises an action.'
        : 'That sounds like an action, not a question. Confirm on screen first.',
    };
  }
  if (sensitivity === 'private' && preferCloud && opts.plannedTier === 'B') {
    return { status: 'refused', note: 'Private asks never go to a public-only (Tier B) provider. Kept on this device.' };
  }
  const answer = await deps.askTier({ prompt, sensitivity, preferCloud });
  if (sensitivity === 'private' && answer.tier === 'B') {
    return { status: 'refused', note: 'A private ask came back from a public-only provider, so the answer was discarded.' };
  }
  return { status: 'answered', answer, privacyLabel: privacyLabel(sensitivity, preferCloud) };
}
