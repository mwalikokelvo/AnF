/**
 * Undo beats confirm (Dec 21, 2026).
 *
 * Reversible actions run at once — no question, no approval card — and land
 * here with the callable that reverses them. Saying "undo" pops the newest
 * and runs its reverse, naming what was undone. Confirmation is reserved
 * for the truly irreversible (whole-list clears, forgetting everything),
 * which park behind the approval banner only the user can answer; the
 * model has no parameter that confirms itself (see kevo-actions).
 *
 * Pattern learned from studying another assistant's design; this code is
 * original. Depth is capped and entries expire, so "undo" can never reach
 * back into stale state and reverse the wrong thing.
 */

export interface UndoEntry {
  /** Spoken label, e.g. "volume back to 35 percent". */
  label: string;
  reverse: () => void | Promise<void>;
  at: number;
}

export type UndoResult =
  | { ok: true; label: string }
  | { ok: false; reason: 'empty' | 'expired' | 'failed'; label?: string; error?: string };

export const UNDO_DEPTH_CAP = 10;
export const UNDO_WINDOW_MS = 5 * 60_000;

export class UndoStack {
  private entries: UndoEntry[] = [];

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly windowMs: number = UNDO_WINDOW_MS,
    private readonly cap: number = UNDO_DEPTH_CAP,
  ) {}

  record(label: string, reverse: UndoEntry['reverse']): void {
    this.entries.push({ label, reverse, at: this.now() });
    if (this.entries.length > this.cap) {
      this.entries.splice(0, this.entries.length - this.cap);
    }
  }

  /** Labels newest first, for "what can I undo" and the history view. */
  history(): string[] {
    this.prune();
    return [...this.entries].reverse().map((e) => e.label);
  }

  get depth(): number {
    this.prune();
    return this.entries.length;
  }

  private prune(): void {
    const cutoff = this.now() - this.windowMs;
    this.entries = this.entries.filter((e) => e.at >= cutoff);
  }

  async undo(): Promise<UndoResult> {
    const hadAny = this.entries.length > 0;
    this.prune();
    const entry = this.entries.pop();
    if (!entry) return { ok: false, reason: hadAny ? 'expired' : 'empty' };
    try {
      await entry.reverse();
      return { ok: true, label: entry.label };
    } catch (err) {
      // A failed reverse is reported, never swallowed — and the entry is
      // gone, so a second "undo" cannot retry a half-reversed action.
      return {
        ok: false,
        reason: 'failed',
        label: entry.label,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
