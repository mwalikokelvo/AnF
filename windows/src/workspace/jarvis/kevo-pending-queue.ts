/**
 * Pending messages for a busy agent session, and the busy-send policy.
 *
 * While a turn runs, a new message must not vanish and must not run
 * twice. The user picks what a busy send means:
 * - `queue`: wait its turn; it can be edited, reordered or removed
 *   before it runs;
 * - `steer`: inject into the running turn — only where the running
 *   turn really accepts steering; where it does not, the honest
 *   fallback is the queue, never a silent drop or a fake injection;
 * - `interrupt`: stop the running turn, then run this message next.
 * An unknown mode fails closed: refused, nothing queued, nothing run.
 *
 * Pure and deterministic: ids are caller-supplied or a plain sequence
 * (auto-ids skip any id already queued or recently consumed, so an
 * explicit id can never collide with a future auto-id), ordering is
 * the list order (sequence breaks no ties because there are none),
 * and a consumed id is remembered — for the last 200 claims — so the
 * same message cannot be claimed, and therefore executed, a second
 * time within that window; older consumed ids age out and may be
 * reused, which is safe because the message itself is long gone.
 * Original design; patterns only from studying other agent shells.
 *
 * Turn ownership lives here too: only the current turn may clear
 * `thinking` or drain the queue. A stale turn (stopped, then a newer
 * turn started) that returns late must touch neither — clearing
 * `thinking` would let its drain claim a queued message into a
 * concurrent turn and discard the newer turn's answer. The newer
 * turn owns draining; Stop clears the queue, so a stale turn never
 * needs to drain.
 */

export type BusySendMode = 'queue' | 'steer' | 'interrupt';

export type BusySendAction = 'run-now' | 'queue' | 'steer' | 'interrupt-then-run' | 'refuse';

export interface BusySendDecision {
  action: BusySendAction;
  /** Plain reason, safe to show the user. */
  reason: string;
}

const MODES: readonly string[] = ['queue', 'steer', 'interrupt'];

/**
 * What a send means right now. `mode` is untrusted input (a setting, a
 * link message): anything that is not a known mode is refused, even
 * when idle, so a corrupt setting can never quietly change behaviour.
 */
export function decideBusySend(input: {
  running: boolean;
  mode: unknown;
  /** True only when the running turn really accepts injected steering. */
  steerAvailable?: boolean;
}): BusySendDecision {
  if (typeof input.mode !== 'string' || !MODES.includes(input.mode)) {
    return { action: 'refuse', reason: 'Unknown send mode; nothing was sent.' };
  }
  if (!input.running) return { action: 'run-now', reason: 'Nothing is running.' };
  switch (input.mode as BusySendMode) {
    case 'queue':
      return { action: 'queue', reason: 'Queued behind the running turn.' };
    case 'steer':
      return input.steerAvailable
        ? { action: 'steer', reason: 'Steering the running turn.' }
        : { action: 'queue', reason: 'This turn cannot be steered, so the message is queued instead.' };
    case 'interrupt':
      return { action: 'interrupt-then-run', reason: 'Stopping the running turn, then running this next.' };
  }
}

export type PendingSource = 'typed' | 'link' | 'voice';

export interface PendingMessage {
  id: string;
  text: string;
  mode: BusySendMode;
  /** Where the send came from: typed at this desk, spoken, or a linked device over the link bus. */
  source: PendingSource;
  /** Monotonic enqueue order; list order is the run order. */
  seq: number;
}

export type EnqueueResult =
  | { ok: true; message: PendingMessage; position: number }
  | { ok: false; reason: 'empty' | 'too-long' | 'full' | 'duplicate-id' | 'unknown-mode' };

/** Plain, honest wording per enqueue failure; only `full` says full. */
export function enqueueFailureMessage(reason: Extract<EnqueueResult, { ok: false }>['reason']): string {
  switch (reason) {
    case 'full': return 'Queue is full; that request was not queued.';
    case 'empty': return 'That request was empty; nothing was queued.';
    case 'too-long': return 'That request is too long to queue; nothing was queued.';
    case 'duplicate-id': return 'That request is already queued; it was not queued twice.';
    case 'unknown-mode': return 'Unknown send mode; that request was not queued.';
  }
}

export type ClaimResult =
  | { ok: true; message: PendingMessage }
  | { ok: false; reason: 'empty' | 'unknown-id' | 'already-consumed' };

export const PENDING_QUEUE_CAP = 20;
export const PENDING_TEXT_CAP = 2000;
/** Consumed ids remembered for double-run refusal; older ones age out. */
const CONSUMED_MEMORY = 200;

export interface PendingQueue {
  enqueue: (text: string, opts?: { id?: string; mode?: unknown; front?: boolean; source?: PendingSource }) => EnqueueResult;
  /** Snapshot copies in run order; mutating them changes nothing. */
  list: () => PendingMessage[];
  size: () => number;
  edit: (id: string, text: string) => boolean;
  remove: (id: string) => boolean;
  /** Move to a 0-based position, clamped; false for an unknown id. */
  move: (id: string, toIndex: number) => boolean;
  /** Take the next message to run, marking it consumed. */
  claimNext: () => ClaimResult;
  /** Take one named message (e.g. a steer that became runnable). */
  claim: (id: string) => ClaimResult;
  wasConsumed: (id: string) => boolean;
  clear: () => number;
}

export function createPendingQueue(cap: number = PENDING_QUEUE_CAP): PendingQueue {
  // Fail closed: an invalid cap is refused, never silently widened
  // (0 used to become the default 20, Infinity an unbounded queue).
  if (!Number.isFinite(cap) || cap < 1) throw new RangeError(`pending queue cap must be at least 1, got ${cap}`);
  const limit = Math.floor(cap);
  const items: PendingMessage[] = [];
  const consumed: string[] = [];
  let seq = 0;
  let autoId = 0;

  const rememberConsumed = (id: string) => {
    consumed.push(id);
    if (consumed.length > CONSUMED_MEMORY) consumed.splice(0, consumed.length - CONSUMED_MEMORY);
  };
  const takeAt = (index: number): ClaimResult => {
    const [message] = items.splice(index, 1);
    rememberConsumed(message.id);
    return { ok: true, message: { ...message } };
  };

  return {
    enqueue: (text, opts = {}) => {
      const mode = opts.mode ?? 'queue';
      if (typeof mode !== 'string' || !MODES.includes(mode)) return { ok: false, reason: 'unknown-mode' };
      const clean = typeof text === 'string' ? text.trim() : '';
      if (!clean) return { ok: false, reason: 'empty' };
      if (clean.length > PENDING_TEXT_CAP) return { ok: false, reason: 'too-long' };
      // Auto-ids skip ids already queued or recently consumed, so an
      // explicit id like `pq-2` cannot make a later auto-id collide.
      let id = opts.id;
      if (id === undefined) {
        do { id = `pq-${++autoId}`; } while (items.some((m) => m.id === id) || consumed.includes(id));
      }
      if (items.some((m) => m.id === id) || consumed.includes(id)) return { ok: false, reason: 'duplicate-id' };
      if (items.length >= limit) return { ok: false, reason: 'full' };
      const message: PendingMessage = { id, text: clean, mode: mode as BusySendMode, source: opts.source === 'link' || opts.source === 'voice' ? opts.source : 'typed', seq: ++seq };
      if (opts.front) items.unshift(message); else items.push(message);
      return { ok: true, message: { ...message }, position: items.indexOf(message) + 1 };
    },
    list: () => items.map((m) => ({ ...m })),
    size: () => items.length,
    edit: (id, text) => {
      const clean = typeof text === 'string' ? text.trim() : '';
      const found = items.find((m) => m.id === id);
      if (!found || !clean || clean.length > PENDING_TEXT_CAP) return false;
      found.text = clean;
      return true;
    },
    remove: (id) => {
      const at = items.findIndex((m) => m.id === id);
      if (at < 0) return false;
      items.splice(at, 1);
      return true;
    },
    move: (id, toIndex) => {
      const at = items.findIndex((m) => m.id === id);
      if (at < 0 || !Number.isFinite(toIndex)) return false;
      const [message] = items.splice(at, 1);
      const target = Math.min(items.length, Math.max(0, Math.floor(toIndex)));
      items.splice(target, 0, message);
      return true;
    },
    claimNext: () => (items.length ? takeAt(0) : { ok: false, reason: 'empty' }),
    claim: (id) => {
      const at = items.findIndex((m) => m.id === id);
      if (at >= 0) return takeAt(at);
      return { ok: false, reason: consumed.includes(id) ? 'already-consumed' : 'unknown-id' };
    },
    wasConsumed: (id) => consumed.includes(id),
    clear: () => items.splice(0).length,
  };
}

/**
 * Which turn owns the desk right now. `begin` starts a turn (thinking
 * from that moment, so a throw in the turn's synchronous prefix still
 * has an owner whose finish drains the queue). `endThinking` is the
 * answer being written while speech may continue; `finish` is the
 * turn fully done and is the only drain owner. Both are no-ops
 * returning false for a stale turn. `stop` invalidates the current
 * turn without granting drain ownership to anyone.
 */
export interface TurnGate {
  begin: () => number;
  stop: () => void;
  isCurrent: (id: number) => boolean;
  thinking: () => boolean;
  endThinking: (id: number) => boolean;
  finish: (id: number) => boolean;
}

export function createTurnGate(): TurnGate {
  let seq = 0;
  let current = 0; // 0 = no turn owns the desk
  let thinking = false;
  const isCurrent = (id: number) => id !== 0 && id === current;
  return {
    begin: () => { current = ++seq; thinking = true; return current; },
    stop: () => { current = 0; thinking = false; },
    isCurrent,
    thinking: () => thinking,
    endThinking: (id) => {
      if (!isCurrent(id)) return false;
      thinking = false;
      return true;
    },
    finish: (id) => {
      if (!isCurrent(id)) return false;
      current = 0;
      thinking = false;
      return true;
    },
  };
}

/**
 * Claim the next queued message only while no turn is thinking, so a
 * claimed message can never be dropped by the busy guard or run
 * concurrently with the thinking turn. Null when busy or empty.
 */
export function claimNextWhenIdle(queue: PendingQueue, gate: TurnGate): PendingMessage | null {
  if (gate.thinking()) return null;
  const next = queue.claimNext();
  return next.ok ? next.message : null;
}
