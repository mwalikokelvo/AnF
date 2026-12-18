/**
 * Live status of the request Kevo is working on, for the HUD.
 *
 * On a small laptop a local-model call can take minutes, so a spinning arc
 * is not enough: the user gets the honest facts the run already knows —
 * how long it has been going, which local model is answering, which model
 * call / tool round it is on, and which tool is running right now. This
 * is fed by the same run that writes the trace spans (main.ts); it adds
 * no logging, no model calls and no polling of anything. The only timer
 * anywhere is the HUD redrawing the elapsed seconds once a second while
 * a request runs and the view is visible.
 *
 * Honesty rules, enforced here and in the tests:
 * - never a percentage or an estimate: nobody knows how long a local
 *   call will take, so elapsed time is shown, not progress;
 * - a model name appears only once a model is really being called, so a
 *   plain command never claims one;
 * - a round is shown as x/y only where the budget is real (the bounded
 *   tool loop, the tool-set attempts), never invented;
 * - once a run is done, cancelled or in error, a late return from the
 *   abandoned work cannot resurrect it or overwrite the ending.
 */

export type KevoRunPhase = 'idle' | 'working' | 'thinking' | 'tool' | 'done' | 'error' | 'cancelled';

export interface KevoRunStatus {
  phase: KevoRunPhase;
  startedAt?: number;
  endedAt?: number;
  /** The local model really being called, when one is. */
  model?: string;
  /** Model calls started so far in this request. */
  modelCalls: number;
  /** Tool-set attempt (pruned, broader, full), only before tools run. */
  attempt?: number;
  attempts?: number;
  /** Bounded tool-loop round and its real budget. */
  round?: number;
  maxRounds?: number;
  /** The tool running right now (or the tools of one fast-path batch). */
  tool?: string;
  lastTool?: string;
}

const IDLE: KevoRunStatus = { phase: 'idle', modelCalls: 0 };
export const isKevoRunRunning = (s: KevoRunStatus): boolean =>
  s.phase === 'working' || s.phase === 'thinking' || s.phase === 'tool';

/** 9s, 2m 10s, 1h 02m — measured time only, never rounded up into a promise. */
export function formatKevoElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}m ${String(total % 60).padStart(2, '0')}s`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

/** The one status line. Empty when idle, so the HUD shows nothing at rest. */
export function formatKevoRunStatus(s: KevoRunStatus, now: number): string {
  if (s.phase === 'idle' || s.startedAt === undefined) return '';
  const elapsed = formatKevoElapsed((s.endedAt ?? now) - s.startedAt);
  if (s.phase === 'cancelled') return `Cancelled after ${elapsed}`;
  if (s.phase === 'error') return `Stopped with an error after ${elapsed}`;
  if (s.phase === 'done') {
    const parts = [`Done in ${elapsed}`];
    if (s.modelCalls > 0) parts.push(`${s.modelCalls} model call${s.modelCalls === 1 ? '' : 's'}`);
    if (s.lastTool) parts.push(`last tool ${s.lastTool}`);
    return parts.join(' · ');
  }
  const parts = [s.phase === 'tool' && s.tool ? `Running ${s.tool}` : s.phase === 'thinking' ? 'Thinking' : 'Working', elapsed];
  if (s.phase === 'thinking' && s.model) parts.push(`${s.model} (local)`);
  if (s.round !== undefined && s.maxRounds !== undefined) parts.push(`round ${s.round}/${s.maxRounds}`);
  else if (s.phase === 'thinking' && s.attempt !== undefined && (s.attempts ?? 1) > 1) parts.push(`attempt ${s.attempt}/${s.attempts}`);
  if (s.phase === 'thinking' && s.modelCalls > 1) parts.push(`model call ${s.modelCalls}`);
  if (s.phase === 'thinking' && s.lastTool) parts.push(`last tool ${s.lastTool}`);
  return parts.join(' · ');
}

export interface KevoRunStatusBus {
  get: () => KevoRunStatus;
  subscribe: (fn: (s: KevoRunStatus) => void) => () => void;
  /** A request began. Always a fresh run, whatever the last one did. */
  start: (now?: number) => void;
  /** A fact about the running request. Ignored once the run has ended. */
  update: (patch: Partial<KevoRunStatus>) => void;
  /** A model call is really starting. Counted on the run itself, so a
   *  retry or a second AI subrequest in the same desk request adds to
   *  the count instead of resetting it. Ignored once the run has ended. */
  modelCalled: (patch?: Partial<KevoRunStatus>) => void;
  /** The ending. The first ending wins: Cancel is never overwritten by a late Done. */
  finish: (phase: 'done' | 'error' | 'cancelled', now?: number) => void;
}

/** Tool names come from the model: one short plain line, never markup
 *  (the HUD uses textContent too) or a wall of text. */
const plain = (value: string | undefined, cap: number): string | undefined =>
  value === undefined ? undefined : value.replace(/[^\w +.-]/g, '').trim().slice(0, cap) || undefined;

/** How a finished desk request reads. A bounded-loop synthesis whose
 *  model call failed returns the real tool results with status success
 *  and reason MODEL_FAILED; that is still an error ending, not Done. */
export function kevoRunEnding(status: string, reason?: string): 'done' | 'error' {
  return status === 'failure' || reason === 'MODEL_FAILED' ? 'error' : 'done';
}

export function createKevoRunStatus(): KevoRunStatusBus {
  let status: KevoRunStatus = IDLE;
  const listeners = new Set<(s: KevoRunStatus) => void>();
  const tell = () => { for (const fn of listeners) fn(status); };
  return {
    get: () => status,
    subscribe: (fn) => { listeners.add(fn); fn(status); return () => { listeners.delete(fn); }; },
    start: (now = Date.now()) => { status = { phase: 'working', startedAt: now, modelCalls: 0 }; tell(); },
    update: (patch) => {
      if (!isKevoRunRunning(status)) return;
      const tool = 'tool' in patch ? plain(patch.tool, 80) : status.tool;
      status = { ...status, ...patch, tool, model: 'model' in patch ? plain(patch.model, 60) : status.model,
        lastTool: tool ?? status.lastTool };
      tell();
    },
    modelCalled: (patch = {}) => {
      if (!isKevoRunRunning(status)) return;
      const calls = status.modelCalls + 1;
      status = { ...status, ...patch, modelCalls: calls, tool: undefined,
        model: 'model' in patch ? plain(patch.model, 60) : status.model };
      tell();
    },
    finish: (phase, now = Date.now()) => {
      if (!isKevoRunRunning(status)) return;
      status = { ...status, phase, endedAt: now, tool: undefined };
      tell();
    },
  };
}

/** The one run the desk, the model path and the HUD share. */
export const kevoRunStatus = createKevoRunStatus();
