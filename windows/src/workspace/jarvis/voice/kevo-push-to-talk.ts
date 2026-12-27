/**
 * Push-to-talk guard (original implementation).
 *
 * Hold one key, speak, let go. The microphone must never stick on:
 * - a release only stops the mic after a short grace, so the last
 *   syllable is not clipped;
 * - a missed key-up (focus loss, stuck key) still stops it: blur and
 *   a hard maximum hold both end the session;
 * - a session the user already had running is never stopped by
 *   letting go of the talk key;
 * - auto-repeat keydowns and presses while typing are ignored.
 *
 * This module is pure state: the caller owns the real listener and
 * the timers, and asks the guard what to do. No polling loop here.
 */

export const PTT_KEY = 'F9';
export const PTT_RELEASE_GRACE_MS = 300;
export const PTT_MAX_HOLD_MS = 60_000;

export type PttAction =
  | 'start' // begin listening (guard opened the mic)
  | 'keep' // already listening; just accept speech
  | 'stop' // end listening now
  | 'stop-after-grace' // release seen; stop once grace passes
  | 'ignore';

export interface PttReceipt {
  startedAt: number;
  endedAt: number;
  heldMs: number;
  reason: 'released' | 'cancelled' | 'focus-lost' | 'max-hold';
  openedMic: boolean;
}

export class PushToTalkGuard {
  private holding = false;
  private startedAt = 0;
  private openedMic = false;
  private releaseAt = 0;

  /** Key went down. `alreadyListening` = mic was on before the press. */
  press(now: number, opts: { repeat?: boolean; typing?: boolean; alreadyListening?: boolean } = {}): PttAction {
    if (opts.repeat || opts.typing || this.holding) return 'ignore';
    this.holding = true;
    this.startedAt = now;
    this.releaseAt = 0;
    this.openedMic = !opts.alreadyListening;
    return this.openedMic ? 'start' : 'keep';
  }

  /** Key came up. Caller schedules the grace stop, then calls settle(). */
  release(now: number): PttAction {
    if (!this.holding) return 'ignore';
    if (!this.openedMic) { this.end(now, 'released'); return 'ignore'; }
    this.releaseAt = now;
    return 'stop-after-grace';
  }

  /** Grace elapsed after release: final verdict + receipt. */
  settle(now: number): { action: PttAction; receipt: PttReceipt | null } {
    if (!this.holding || !this.releaseAt) return { action: 'ignore', receipt: null };
    if (now - this.releaseAt < PTT_RELEASE_GRACE_MS) return { action: 'ignore', receipt: null };
    return this.end(now, 'released');
  }

  /** Escape / cancel key: stop at once, no grace. */
  cancel(now: number): { action: PttAction; receipt: PttReceipt | null } {
    if (!this.holding) return { action: 'ignore', receipt: null };
    return this.end(now, 'cancelled');
  }

  /** Window lost focus: the key-up may never arrive. Stop at once. */
  focusLost(now: number): { action: PttAction; receipt: PttReceipt | null } {
    if (!this.holding) return { action: 'ignore', receipt: null };
    return this.end(now, 'focus-lost');
  }

  /**
   * Stuck-key check the caller runs on its existing tick (never a new
   * polling loop): if the real key state is up but no release arrived,
   * or the hold passed the maximum, the mic stops.
   */
  check(now: number, keyPhysicallyDown: boolean): { action: PttAction; receipt: PttReceipt | null } {
    if (!this.holding) return { action: 'ignore', receipt: null };
    if (now - this.startedAt >= PTT_MAX_HOLD_MS) return this.end(now, 'max-hold');
    if (!keyPhysicallyDown && !this.releaseAt) {
      this.releaseAt = now;
      return { action: this.openedMic ? 'stop-after-grace' : 'ignore', receipt: null };
    }
    return this.settle(now);
  }

  get isHolding(): boolean {
    return this.holding;
  }

  private end(now: number, reason: PttReceipt['reason']): { action: PttAction; receipt: PttReceipt } {
    const receipt: PttReceipt = {
      startedAt: this.startedAt,
      endedAt: now,
      heldMs: Math.max(0, now - this.startedAt),
      reason,
      openedMic: this.openedMic,
    };
    const action: PttAction = this.openedMic ? 'stop' : 'ignore';
    this.holding = false;
    this.releaseAt = 0;
    this.openedMic = false;
    return { action, receipt };
  }
}

/** True when the event target is a place the user types into. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  return el.isContentEditable === true || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
}
