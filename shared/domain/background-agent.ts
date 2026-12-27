// Persistent background agent: long-running tasks that survive app
// restart and sleep. Every step boundary writes a checksummed
// checkpoint into the install's own storage; on launch, interrupted
// tasks resume from their last proven step — never from a guess.
// Rules that never bend:
//  - send / delete / purchase steps pause for review before they run;
//  - a declared token/time budget is enforced, and an overrun is
//    named in the receipt, not silently absorbed;
//  - a corrupt checkpoint fails closed: the task is marked blocked
//    with the corruption named, progress is never faked;
//  - done / blocked / awaiting-review produce notification events for
//    the app's existing notify surface (and the OS Notification API
//    while the app is open; waking a sleeping device is the OS alarm
//    surface's job, not claimed here).
// Also here: a multi-task queue with a concurrency cap, scheduled and
// recurring tasks (due work missed during sleep is named on launch),
// and a handoff packet so a task can move to/from the live loop.
// This module calls no network and no model; step execution itself is
// the caller's executor. Data stays in the install.

export const BG_STORAGE_KEY = 'anf-background-agent-v1';
export const RISKY_KINDS: StepKind[] = ['send', 'delete', 'purchase'];

export type StepKind = 'work' | 'send' | 'delete' | 'purchase';
export type TaskStatus =
  | 'queued' | 'running' | 'paused' | 'awaiting-review'
  | 'blocked' | 'done' | 'cancelled';
export type ScheduleKind = 'once' | 'interval' | 'daily' | 'weekly';

export interface BgStep { label: string; kind: StepKind; tokensEst: number }
export interface BgBudget { maxTokens: number; maxMinutes: number }
export interface BgSchedule {
  kind: ScheduleKind;
  /** For interval schedules. */
  everyMinutes: number;
  nextRunAt: number;
  lastRunAt: number;
}
export interface BgReceipt {
  at: number;
  event: string;
  detail: string;
}
export interface BgTask {
  id: string;
  title: string;
  steps: BgStep[];
  status: TaskStatus;
  /** Index of the next step to run. Proven progress = steps[0..cursor). */
  cursor: number;
  budget: BgBudget;
  spentTokens: number;
  createdAt: number;
  startedAt: number;
  updatedAt: number;
  schedule: BgSchedule;
  runCount: number;
  /** 'simulated' only for accelerated-clock fixtures; receipts say so. */
  clockMode: 'real' | 'simulated';
  blockedReason: string;
  receipts: BgReceipt[];
}
export interface BgState { tasks: BgTask[] }
export interface BgStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}
export interface BgNotification {
  type: 'done' | 'blocked' | 'awaiting-review' | 'resumed' | 'missed-schedule';
  taskId: string;
  message: string;
  at: number;
}

export function emptyBgState(): BgState { return { tasks: [] }; }

function receipt(task: BgTask, at: number, event: string, detail: string): void {
  const sim = task.clockMode === 'simulated' ? ' [SIMULATED clock]' : '';
  task.receipts.push({ at, event, detail: detail + sim });
  task.updatedAt = at;
}

export function parseSteps(text: string): BgStep[] {
  const steps: BgStep[] = [];
  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^(send|delete|purchase)\s*:\s*(.+)$/i.exec(line);
    const kind = (m ? m[1].toLowerCase() : 'work') as StepKind;
    const label = (m ? m[2] : line).trim();
    if (label) steps.push({ label, kind, tokensEst: 500 });
  }
  return steps;
}

let seq = 0;
export function createTask(input: {
  id?: string; title: string; steps: BgStep[]; budget?: Partial<BgBudget>;
  schedule?: Partial<BgSchedule>; now: number; clockMode?: 'real' | 'simulated';
}): BgTask {
  const now = input.now;
  const task: BgTask = {
    id: input.id ?? `bg-${now.toString(36)}-${(++seq).toString(36)}`,
    title: String(input.title ?? '').trim() || 'Untitled background task',
    steps: input.steps.filter((s) => s && s.label),
    status: 'queued',
    cursor: 0,
    budget: {
      maxTokens: positive(input.budget?.maxTokens, 20000),
      maxMinutes: positive(input.budget?.maxMinutes, 240),
    },
    spentTokens: 0,
    createdAt: now, startedAt: 0, updatedAt: now,
    schedule: {
      kind: input.schedule?.kind ?? 'once',
      everyMinutes: positive(input.schedule?.everyMinutes, 1440),
      nextRunAt: input.schedule?.nextRunAt ?? now,
      lastRunAt: 0,
    },
    runCount: 0,
    clockMode: input.clockMode ?? 'real',
    blockedReason: '',
    receipts: [],
  };
  receipt(task, now, 'queued',
    `${task.steps.length} step(s), budget ${task.budget.maxTokens} tokens / ` +
    `${task.budget.maxMinutes} min, schedule ${task.schedule.kind}` +
    (task.steps.some((s) => RISKY_KINDS.includes(s.kind))
      ? '; send/delete/purchase steps will pause for review' : ''));
  return task;
}

function positive(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : fallback;
}

// ---- checkpoint store: checksummed envelope, fail closed ----

export function checksum(text: string): string {
  let h1 = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h1 ^= text.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193) >>> 0;
  }
  return `${text.length.toString(36)}.${h1.toString(36)}`;
}

export function saveCheckpoint(store: BgStore, state: BgState, now: number): void {
  const payload = JSON.stringify(state);
  store.setItem(BG_STORAGE_KEY, JSON.stringify({
    v: 1, savedAt: now, payload, checksum: checksum(payload),
  }));
}

export type LoadResult =
  | { ok: true; state: BgState; savedAt: number }
  | { ok: false; reason: string };

export function loadCheckpoint(store: BgStore): LoadResult {
  const raw = store.getItem(BG_STORAGE_KEY);
  if (raw == null || raw === '') return { ok: true, state: emptyBgState(), savedAt: 0 };
  let env: unknown;
  try { env = JSON.parse(raw); } catch {
    return { ok: false, reason: 'checkpoint is not readable JSON — failing closed, no progress claimed' };
  }
  const e = env as { v?: unknown; savedAt?: unknown; payload?: unknown; checksum?: unknown };
  if (e.v !== 1 || typeof e.payload !== 'string' || typeof e.checksum !== 'string') {
    return { ok: false, reason: 'checkpoint envelope is malformed — failing closed, no progress claimed' };
  }
  if (checksum(e.payload) !== e.checksum) {
    return { ok: false, reason: 'checkpoint checksum mismatch (corrupt or tampered) — failing closed, no progress claimed' };
  }
  let parsed: unknown;
  try { parsed = JSON.parse(e.payload); } catch {
    return { ok: false, reason: 'checkpoint payload is not readable JSON — failing closed, no progress claimed' };
  }
  return {
    ok: true,
    state: normalizeState(parsed),
    savedAt: typeof e.savedAt === 'number' ? e.savedAt : 0,
  };
}

export function normalizeState(raw: unknown): BgState {
  const out = emptyBgState();
  const tasks = (raw as { tasks?: unknown })?.tasks;
  if (!Array.isArray(tasks)) return out;
  for (const t of tasks as BgTask[]) {
    if (!t || typeof t.id !== 'string' || !Array.isArray(t.steps)) continue;
    const steps = t.steps.filter((s) => s && typeof s.label === 'string')
      .map((s) => ({
        label: s.label,
        kind: (['work', 'send', 'delete', 'purchase'].includes(s.kind) ? s.kind : 'work') as StepKind,
        tokensEst: positive(s.tokensEst, 500),
      }));
    const status: TaskStatus[] =
      ['queued', 'running', 'paused', 'awaiting-review', 'blocked', 'done', 'cancelled'];
    out.tasks.push({
      id: t.id,
      title: typeof t.title === 'string' && t.title ? t.title : 'Untitled background task',
      steps,
      status: status.includes(t.status) ? t.status : 'blocked',
      cursor: Math.min(Math.max(0, Math.floor(t.cursor) || 0), steps.length),
      budget: {
        maxTokens: positive(t.budget?.maxTokens, 20000),
        maxMinutes: positive(t.budget?.maxMinutes, 240),
      },
      spentTokens: Math.max(0, Math.floor(t.spentTokens) || 0),
      createdAt: t.createdAt || 0, startedAt: t.startedAt || 0,
      updatedAt: t.updatedAt || 0,
      schedule: {
        kind: (['once', 'interval', 'daily', 'weekly'].includes(t.schedule?.kind)
          ? t.schedule.kind : 'once') as ScheduleKind,
        everyMinutes: positive(t.schedule?.everyMinutes, 1440),
        nextRunAt: t.schedule?.nextRunAt || 0,
        lastRunAt: t.schedule?.lastRunAt || 0,
      },
      runCount: Math.max(0, Math.floor(t.runCount) || 0),
      clockMode: t.clockMode === 'simulated' ? 'simulated' : 'real',
      blockedReason: typeof t.blockedReason === 'string' ? t.blockedReason : '',
      receipts: Array.isArray(t.receipts)
        ? t.receipts.filter((r) => r && typeof r.event === 'string') : [],
    });
  }
  return out;
}

// ---- scheduling ----

export function nextOccurrence(schedule: BgSchedule, from: number): number {
  switch (schedule.kind) {
    case 'daily': return from + 24 * 60 * 60_000;
    case 'weekly': return from + 7 * 24 * 60 * 60_000;
    case 'interval': return from + schedule.everyMinutes * 60_000;
    default: return 0;
  }
}

export function isDue(task: BgTask, now: number): boolean {
  return (task.status === 'queued' || task.status === 'running') &&
    task.schedule.nextRunAt <= now;
}

/** Multi-task queue: due tasks in FIFO order, capped by concurrency. */
export function pickRunnable(state: BgState, now: number, concurrency = 2): BgTask[] {
  const running = state.tasks.filter((t) => t.status === 'running').length;
  const slots = Math.max(0, concurrency - running);
  return state.tasks.filter((t) => isDue(t, now) && t.status === 'queued')
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(0, slots);
}

// ---- runner: one proven step at a time ----

export interface AdvanceResult {
  task: BgTask;
  notifications: BgNotification[];
  /** True when a step actually ran (caller checkpoints after this). */
  progressed: boolean;
}

function budgetOverrun(task: BgTask, now: number): string {
  if (task.spentTokens > task.budget.maxTokens) {
    return `token budget overrun: spent ${task.spentTokens} of ${task.budget.maxTokens} declared tokens`;
  }
  if (task.startedAt > 0) {
    const minutes = (now - task.startedAt) / 60_000;
    if (minutes > task.budget.maxMinutes) {
      return `time budget overrun: ${minutes.toFixed(1)} min elapsed of ${task.budget.maxMinutes} declared min`;
    }
  }
  return '';
}

export function advanceTask(
  task: BgTask, now: number,
  opts: { approveReview?: boolean; actualTokens?: number } = {},
): AdvanceResult {
  const notifications: BgNotification[] = [];
  const done = (progressed: boolean): AdvanceResult => ({ task, notifications, progressed });
  if (task.status === 'done' || task.status === 'cancelled' ||
      task.status === 'paused' || task.status === 'blocked') return done(false);
  if (task.status === 'awaiting-review' && !opts.approveReview) return done(false);
  if (task.status === 'queued') {
    if (task.schedule.nextRunAt > now) return done(false);
    task.status = 'running';
    if (!task.startedAt) task.startedAt = now;
    task.schedule.lastRunAt = now;
    receipt(task, now, 'started', `run ${task.runCount + 1} started`);
  }

  const over = budgetOverrun(task, now);
  if (over) {
    task.status = 'blocked';
    task.blockedReason = over;
    receipt(task, now, 'blocked', over + ' — task stopped, raise the budget to resume');
    notifications.push({ type: 'blocked', taskId: task.id, at: now,
      message: `Background task "${task.title}" blocked: ${over}` });
    return done(false);
  }

  const step = task.steps[task.cursor];
  if (!step) return finishRun(task, now, notifications, done);

  if (RISKY_KINDS.includes(step.kind) && !opts.approveReview) {
    task.status = 'awaiting-review';
    receipt(task, now, 'awaiting-review',
      `paused before ${step.kind} step ${task.cursor + 1}/${task.steps.length}: "${step.label}" — nothing sent, deleted or bought`);
    notifications.push({ type: 'awaiting-review', taskId: task.id, at: now,
      message: `Background task "${task.title}" needs your review before it can ${step.kind}: ${step.label}` });
    return done(false);
  }
  if (task.status === 'awaiting-review') {
    task.status = 'running';
    receipt(task, now, 'review-approved',
      `you approved ${step.kind} step ${task.cursor + 1}/${task.steps.length}: "${step.label}"`);
  }

  task.spentTokens += Math.max(0, Math.floor(opts.actualTokens ?? step.tokensEst) || 0);
  task.cursor += 1;
  receipt(task, now, 'step-done',
    `step ${task.cursor}/${task.steps.length} done: "${step.label}" ` +
    `(${task.spentTokens}/${task.budget.maxTokens} tokens)`);

  const overAfter = budgetOverrun(task, now);
  if (overAfter && task.cursor < task.steps.length) {
    task.status = 'blocked';
    task.blockedReason = overAfter;
    receipt(task, now, 'blocked', overAfter + ' — task stopped, raise the budget to resume');
    notifications.push({ type: 'blocked', taskId: task.id, at: now,
      message: `Background task "${task.title}" blocked: ${overAfter}` });
    return done(true);
  }
  if (task.cursor >= task.steps.length) {
    return finishRun(task, now, notifications, done, overAfter);
  }
  return done(true);
}

function finishRun(
  task: BgTask, now: number, notifications: BgNotification[],
  done: (p: boolean) => AdvanceResult, overAfter = '',
): AdvanceResult {
  task.runCount += 1;
  const spanH = task.startedAt ? ((now - task.startedAt) / 3_600_000).toFixed(1) : '0';
  receipt(task, now, 'done',
    `all ${task.steps.length} step(s) done in ${spanH}h, ` +
    `${task.spentTokens}/${task.budget.maxTokens} tokens` +
    (overAfter ? `; note: ${overAfter}` : ''));
  notifications.push({ type: 'done', taskId: task.id, at: now,
    message: `Background task "${task.title}" is done (${task.steps.length} steps, ${task.spentTokens} tokens).` });
  if (task.schedule.kind !== 'once') {
    task.schedule.nextRunAt = nextOccurrence(task.schedule, now);
    task.cursor = 0;
    task.spentTokens = 0;
    task.startedAt = 0;
    task.status = 'queued';
    receipt(task, now, 'rescheduled',
      `recurring (${task.schedule.kind}); next run ${new Date(task.schedule.nextRunAt).toISOString()}`);
  } else {
    task.status = 'done';
  }
  return done(true);
}

export function pauseTask(task: BgTask, now: number): boolean {
  if (task.status !== 'running' && task.status !== 'queued') return false;
  task.status = 'paused';
  receipt(task, now, 'paused', `paused at step ${task.cursor}/${task.steps.length}`);
  return true;
}

export function resumeTask(task: BgTask, now: number,
  opts: { raiseBudget?: Partial<BgBudget> } = {}): boolean {
  if (task.status !== 'paused' && task.status !== 'blocked') return false;
  if (opts.raiseBudget) {
    if (opts.raiseBudget.maxTokens) task.budget.maxTokens = opts.raiseBudget.maxTokens;
    if (opts.raiseBudget.maxMinutes) task.budget.maxMinutes = opts.raiseBudget.maxMinutes;
  }
  task.status = 'queued';
  task.blockedReason = '';
  task.schedule.nextRunAt = Math.min(task.schedule.nextRunAt || now, now);
  // A resumed run gets a fresh time window; token spend stays on record.
  if (task.startedAt) task.startedAt = now;
  receipt(task, now, 'resumed',
    `resumed at step ${task.cursor}/${task.steps.length}, budget now ` +
    `${task.budget.maxTokens} tokens / ${task.budget.maxMinutes} min`);
  return true;
}

export function cancelTask(task: BgTask, now: number): boolean {
  if (task.status === 'done' || task.status === 'cancelled') return false;
  task.status = 'cancelled';
  receipt(task, now, 'cancelled', `cancelled at step ${task.cursor}/${task.steps.length}`);
  return true;
}

// ---- launch recovery: resume after restart / sleep ----

export interface RecoverResult {
  state: BgState;
  notifications: BgNotification[];
  corruptReason: string;
}

export function recoverOnLaunch(store: BgStore, now: number): RecoverResult {
  const loaded = loadCheckpoint(store);
  if (!loaded.ok) {
    // Fail closed: surface the corruption, invent no tasks or progress.
    return {
      state: emptyBgState(), corruptReason: loaded.reason,
      notifications: [{ type: 'blocked', taskId: '', at: now,
        message: `Background tasks could not be restored: ${loaded.reason}` }],
    };
  }
  const notifications: BgNotification[] = [];
  for (const task of loaded.state.tasks) {
    if (task.status === 'running') {
      task.status = 'queued';
      task.schedule.nextRunAt = Math.min(task.schedule.nextRunAt || now, now);
      receipt(task, now, 'resumed-after-restart',
        `app restarted or slept; resuming from proven step ${task.cursor}/${task.steps.length}`);
      notifications.push({ type: 'resumed', taskId: task.id, at: now,
        message: `Background task "${task.title}" resumed after restart at step ${task.cursor}/${task.steps.length}.` });
    } else if (task.status === 'queued' && task.schedule.nextRunAt > 0 &&
               task.schedule.nextRunAt < now && task.runCount > 0) {
      receipt(task, now, 'missed-schedule',
        `scheduled run was due ${new Date(task.schedule.nextRunAt).toISOString()} while the app was closed; running now`);
      notifications.push({ type: 'missed-schedule', taskId: task.id, at: now,
        message: `Background task "${task.title}" was due while the app was closed; it will run now.` });
    } else if (task.status === 'blocked' || task.status === 'awaiting-review') {
      notifications.push({
        type: task.status === 'blocked' ? 'blocked' : 'awaiting-review',
        taskId: task.id, at: now,
        message: task.status === 'blocked'
          ? `Background task "${task.title}" is still blocked: ${task.blockedReason}`
          : `Background task "${task.title}" is still waiting for your review.`,
      });
    }
  }
  return { state: loaded.state, notifications, corruptReason: '' };
}

// ---- live-loop handoff packet ----

export interface HandoffPacket {
  kind: 'anf-background-handoff';
  v: 1;
  to: 'live-loop';
  task: BgTask;
  note: string;
}

export function handoffPacket(task: BgTask): HandoffPacket {
  return {
    kind: 'anf-background-handoff', v: 1, to: 'live-loop',
    task: JSON.parse(JSON.stringify(task)) as BgTask,
    note: 'Resume from cursor; send/delete/purchase steps still pause for ' +
      'review; budget and receipts travel with the task.',
  };
}

export function taskFromHandoff(raw: unknown, now: number): BgTask | null {
  const p = raw as HandoffPacket;
  if (!p || p.kind !== 'anf-background-handoff' || !p.task) return null;
  const state = normalizeState({ tasks: [p.task] });
  const task = state.tasks[0];
  if (!task) return null;
  if (task.status === 'running') task.status = 'queued';
  receipt(task, now, 'handoff-received',
    `received from live loop at step ${task.cursor}/${task.steps.length}`);
  return task;
}

export function renderTaskText(task: BgTask): string {
  const lines = [
    `BACKGROUND TASK: ${task.title}`,
    `Status: ${task.status} · step ${task.cursor}/${task.steps.length} · ` +
      `${task.spentTokens}/${task.budget.maxTokens} tokens · ` +
      `budget ${task.budget.maxMinutes} min · schedule ${task.schedule.kind}` +
      (task.clockMode === 'simulated' ? ' · SIMULATED clock (not a real elapsed run)' : ''),
  ];
  if (task.blockedReason) lines.push(`Blocked: ${task.blockedReason}`);
  task.steps.forEach((s, i) => {
    lines.push(`${i < task.cursor ? '[x]' : '[ ]'} ${s.kind}: ${s.label}`);
  });
  lines.push('Receipts:');
  for (const r of task.receipts) {
    lines.push(`- ${new Date(r.at).toISOString()} ${r.event}: ${r.detail}`);
  }
  return lines.join('\n');
}

export function summarizeQueue(state: BgState, now: number): string {
  const c = (s: TaskStatus) => state.tasks.filter((t) => t.status === s).length;
  const due = state.tasks.filter((t) => isDue(t, now)).length;
  return `${state.tasks.length} background task(s): ${c('running')} running, ` +
    `${due} due, ${c('paused')} paused, ${c('awaiting-review')} awaiting review, ` +
    `${c('blocked')} blocked, ${c('done')} done.`;
}
