// Persistent background-task queue. Honest scope: steps run ONLY while
// the app is open and the user (or the queue button) advances them.
// Closing/sleeping the app pauses work; what survives is the checkpoint,
// and on launch an interrupted task resumes from its last proven step.
// Nothing here runs while the app is closed or the device asleep.
//
// No fake execution: a step is marked done only when a real executor
// returns a success result for it, or when the user explicitly attests
// "I did this myself". Typed local steps (note:/draft:/notify:) have a
// real local executor (createLocalExecutor). Every other step — plain
// work, send:, delete:, purchase: — has no executor in this app, so it
// becomes a recorded proposal awaiting the user, never "done".
// Send/delete/purchase additionally pause for review first; approval is
// bound to the specific step awaiting review and is receipted.
//
// The checkpoint checksum is corruption detection only — it is NOT
// authentication and does not prove a checkpoint was not tampered with.
// A corrupt checkpoint fails closed and is backed up, never overwritten
// silently. Token spend is an estimate unless an executor reports
// actuals; receipts say which. The time budget counts active (app-open,
// running) time only, never closed-app time.

export const BG_STORAGE_KEY = 'anf-background-agent-v1';
export const BG_BACKUP_KEY = 'anf-background-agent-v1-backup';
export const BG_NOTES_KEY = 'anf-background-notes-v1';
export const BG_DRAFTS_KEY = 'anf-background-drafts-v1';
export const BG_EXECUTED_KEY = 'anf-background-executed-v1';
export const MAX_BG_TASKS = 50;
export const MAX_BG_STEPS = 100;
export const MAX_BG_RECEIPTS = 200;
export const MAX_BG_LOCAL_ENTRIES = 200;
const MAX_TITLE = 200;
const MAX_LABEL = 500;
export const RISKY_KINDS: StepKind[] = ['send', 'delete', 'purchase'];

export type StepKind = 'work' | 'send' | 'delete' | 'purchase';
export type LocalAction = 'note' | 'draft' | 'notify';
export type TaskStatus =
  | 'queued' | 'running' | 'paused' | 'awaiting-review' | 'proposal'
  | 'blocked' | 'done' | 'cancelled';
export type ScheduleKind = 'once' | 'interval' | 'daily' | 'weekly';

export interface BgStep {
  label: string; kind: StepKind; tokensEst: number;
  /** Typed local action with a real executor, when present. */
  action?: LocalAction;
}
export interface BgBudget { maxTokens: number; maxMinutes: number }
export interface BgSchedule {
  kind: ScheduleKind;
  everyMinutes: number;
  nextRunAt: number;
  lastRunAt: number;
}
export interface BgReceipt { at: number; event: string; detail: string }
export interface BgTask {
  id: string;
  title: string;
  steps: BgStep[];
  status: TaskStatus;
  /** Index of the next step. Proven progress = steps[0..cursor). */
  cursor: number;
  budget: BgBudget;
  /** Estimated tokens spent, unless an executor reported actuals. */
  spentTokens: number;
  createdAt: number;
  startedAt: number;
  updatedAt: number;
  /** Active running time accumulated; closed-app time never counts. */
  elapsedMs: number;
  /** When the current running stretch began; 0 when not running. */
  runningSince: number;
  schedule: BgSchedule;
  runCount: number;
  clockMode: 'real' | 'simulated';
  blockedReason: string;
  receipts: BgReceipt[];
}
export interface BgState { tasks: BgTask[]; truncationNote?: string }
export interface BgStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}
export interface BgNotification {
  type: 'done' | 'blocked' | 'awaiting-review' | 'proposal' | 'resumed' | 'missed-schedule';
  taskId: string;
  message: string;
  at: number;
}
/** OS/lock-screen text: generic only, never task title or step text. */
export function osNotificationText(type: BgNotification['type']): string {
  switch (type) {
    case 'done': return 'A background task finished. Open AnF for the receipt.';
    case 'blocked': return 'A background task is blocked. Open AnF for details.';
    case 'awaiting-review': return 'A background task needs your review. Open AnF to decide.';
    case 'proposal': return 'A background task has a step awaiting you. Open AnF for details.';
    case 'resumed': return 'A background task resumed. Open AnF for details.';
    case 'missed-schedule': return 'A background task was due while the app was closed. Open AnF for details.';
  }
}

export interface BgStepResult { ok: boolean; detail: string; actualTokens?: number }
/** Returns a result only if it really executed the step; null = no executor. */
export type BgExecutor = (step: BgStep, task: BgTask, now: number) => BgStepResult | null;

export function emptyBgState(): BgState { return { tasks: [] }; }

function receipt(task: BgTask, at: number, event: string, detail: string): void {
  const sim = task.clockMode === 'simulated' ? ' [SIMULATED clock]' : '';
  task.receipts.push({ at, event, detail: detail + sim });
  if (task.receipts.length > MAX_BG_RECEIPTS) {
    const markerIdx = task.receipts.findIndex((r) => r.event === 'receipts-truncated');
    let dropped = 0;
    if (markerIdx >= 0) {
      const m = /(\d+) oldest/.exec(task.receipts[markerIdx].detail);
      dropped = m ? Number(m[1]) : 0;
      task.receipts.splice(markerIdx, 1);
    }
    const excess = task.receipts.length - (MAX_BG_RECEIPTS - 1);
    if (excess > 0) { task.receipts.splice(0, excess); dropped += excess; }
    task.receipts.unshift({ at, event: 'receipts-truncated',
      detail: `${dropped} oldest receipt(s) truncated at the ${MAX_BG_RECEIPTS}-receipt cap` + sim });
  }
  task.updatedAt = at;
}

export function parseSteps(text: string): BgStep[] {
  const steps: BgStep[] = [];
  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const risky = /^(send|delete|purchase)\s*:\s*(.+)$/i.exec(line);
    const local = /^(note|draft|notify)\s*:\s*(.+)$/i.exec(line);
    if (risky) {
      steps.push({ label: risky[2].trim(), kind: risky[1].toLowerCase() as StepKind, tokensEst: 500 });
    } else if (local) {
      steps.push({ label: local[2].trim(), kind: 'work', tokensEst: 500,
        action: local[1].toLowerCase() as LocalAction });
    } else {
      steps.push({ label: line, kind: 'work', tokensEst: 500 });
    }
  }
  return steps;
}

let seq = 0;
export function createTask(input: {
  id?: string; title: string; steps: BgStep[]; budget?: Partial<BgBudget>;
  schedule?: Partial<BgSchedule>; now: number; clockMode?: 'real' | 'simulated';
}): BgTask {
  const now = input.now;
  const rawSteps = input.steps.filter((s) => s && s.label);
  const notes: string[] = [];
  if (rawSteps.length > MAX_BG_STEPS) {
    notes.push(`steps truncated: kept first ${MAX_BG_STEPS} of ${rawSteps.length}`);
  }
  const steps = rawSteps.slice(0, MAX_BG_STEPS).map((s) => {
    if (s.label.length > MAX_LABEL) notes.push(`a step label was truncated to ${MAX_LABEL} characters`);
    return { ...s, label: s.label.slice(0, MAX_LABEL),
      tokensEst: positive(s.tokensEst, 500) };
  });
  const rawTitle = String(input.title ?? '').trim() || 'Untitled background task';
  if (rawTitle.length > MAX_TITLE) notes.push(`title truncated to ${MAX_TITLE} characters`);
  const task: BgTask = {
    id: input.id ?? `bg-${now.toString(36)}-${(++seq).toString(36)}`,
    title: rawTitle.slice(0, MAX_TITLE),
    steps,
    status: 'queued',
    cursor: 0,
    budget: {
      maxTokens: positive(input.budget?.maxTokens, 20000),
      maxMinutes: positive(input.budget?.maxMinutes, 240),
    },
    spentTokens: 0,
    createdAt: now, startedAt: 0, updatedAt: now,
    elapsedMs: 0, runningSince: 0,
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
    `${task.steps.length} step(s), budget ${task.budget.maxTokens} estimated tokens / ` +
    `${task.budget.maxMinutes} active min, schedule ${task.schedule.kind}; ` +
    'runs only while the app is open' +
    (task.steps.some((s) => RISKY_KINDS.includes(s.kind))
      ? '; send/delete/purchase steps pause for review and have no executor — they become proposals for you' : '') +
    (notes.length ? `; ${[...new Set(notes)].join('; ')}` : ''));
  return task;
}

function positive(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : fallback;
}
function finiteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

// ---- real local executor for typed steps ----

/**
 * Executes note:/draft: by appending to this install's storage and
 * reading it back; notify: via the supplied notify surface. Anything
 * else returns null (no executor) so the step becomes a proposal.
 */
export function createLocalExecutor(
  store: BgStore, notify?: (text: string) => void,
): BgExecutor {
  return (step, task, now) => {
    // Idempotent receipt key for this exact run/step: if the checkpoint
    // write after execution is lost, a restart replays this step and
    // must find the receipt instead of duplicating the note/draft or
    // re-showing the notification.
    const receiptKey = `${task.id}:${task.runCount}:${task.cursor}`;
    if (step.action === 'notify') {
      if (!notify) return null;
      let done: string[] = [];
      try {
        const raw = store.getItem(BG_EXECUTED_KEY);
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(parsed)) throw new Error('malformed');
        done = parsed.filter((x): x is string => typeof x === 'string');
      } catch {
        return { ok: false, detail: 'notification receipt store is unreadable — ' +
          'not shown, so it cannot replay or vanish silently' };
      }
      if (done.includes(receiptKey)) {
        return { ok: true, actualTokens: 0,
          detail: 'notification already shown for this step (idempotent receipt) — not shown again' };
      }
      if (done.length >= MAX_BG_LOCAL_ENTRIES) {
        return { ok: false, detail: `notification receipt cap reached (${MAX_BG_LOCAL_ENTRIES}) — ` +
          'export/clear old receipts first; nothing was discarded to make room' };
      }
      // Receipt first, verified by readback, then show: a crash after
      // this point cannot replay the notification on restart.
      try {
        store.setItem(BG_EXECUTED_KEY, JSON.stringify([...done, receiptKey]));
        const back: unknown = JSON.parse(store.getItem(BG_EXECUTED_KEY) ?? '[]');
        if (!Array.isArray(back) || !back.includes(receiptKey)) throw new Error('readback');
      } catch {
        return { ok: false, detail: 'notification receipt could not be saved — not shown' };
      }
      try {
        notify(step.label);
      } catch {
        // Showing failed: drop the receipt (best effort) so a retry can show it.
        try { store.setItem(BG_EXECUTED_KEY, JSON.stringify(done)); } catch { /* named below */ }
        return { ok: false, detail: 'notification surface failed — step not done' };
      }
      return { ok: true, detail: `notification shown in-app: "${step.label}"`, actualTokens: 0 };
    }
    if (step.action !== 'note' && step.action !== 'draft') return null;
    const key = step.action === 'note' ? BG_NOTES_KEY : BG_DRAFTS_KEY;
    let entries: unknown[] = [];
    try {
      const raw = store.getItem(key);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) throw new Error('malformed');
        entries = parsed;
      }
    } catch {
      return { ok: false, detail: `existing ${step.action}s are unreadable — ` +
        'refusing to overwrite them; export/repair storage first' };
    }
    const prior = entries.find((e) => !!e && typeof e === 'object' &&
      (e as { receiptKey?: unknown }).receiptKey === receiptKey);
    if (prior) {
      return { ok: true, actualTokens: 0,
        detail: `${step.action} already saved for this step (idempotent receipt) — not duplicated` };
    }
    if (entries.length >= MAX_BG_LOCAL_ENTRIES) {
      return { ok: false, detail: `${step.action} cap reached (${MAX_BG_LOCAL_ENTRIES} stored) — ` +
        'export/delete old entries first; nothing was discarded to make room' };
    }
    const entry = { at: now, taskId: task.id, text: step.label, receiptKey };
    const next = [...entries, entry];
    try {
      store.setItem(key, JSON.stringify(next));
      const back: unknown = JSON.parse(store.getItem(key) ?? '[]');
      const saved = Array.isArray(back) && back.some((e) => !!e &&
        typeof e === 'object' &&
        (e as { receiptKey?: unknown }).receiptKey === receiptKey &&
        (e as { text?: unknown }).text === step.label);
      if (!saved) {
        return { ok: false, detail: `${step.action} write could not be read back — not saved` };
      }
    } catch {
      return { ok: false, detail: `${step.action} could not be saved (storage full or blocked)` };
    }
    return { ok: true, actualTokens: 0,
      detail: `${step.action} saved in this install (${next.length} stored): "${step.label}"` };
  };
}

// ---- checkpoint store: checksum = corruption detection only ----

export function checksum(text: string): string {
  let h1 = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h1 ^= text.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193) >>> 0;
  }
  return `${text.length.toString(36)}.${h1.toString(36)}`;
}

/** Saves with caps applied; returns named truncations (empty = none). */
export function saveCheckpoint(store: BgStore, state: BgState, now: number): string[] {
  const truncations: string[] = [];
  let tasks = state.tasks;
  if (tasks.length > MAX_BG_TASKS) {
    truncations.push(`tasks truncated: kept first ${MAX_BG_TASKS} of ${tasks.length}`);
    tasks = tasks.slice(0, MAX_BG_TASKS);
  }
  const capped = tasks.map((t) => {
    let out = t;
    if (t.steps.length > MAX_BG_STEPS) {
      truncations.push(`task "${t.title}": steps truncated to ${MAX_BG_STEPS}`);
      out = { ...out, steps: t.steps.slice(0, MAX_BG_STEPS) };
    }
    if (t.receipts.length > MAX_BG_RECEIPTS) {
      truncations.push(`task "${t.title}": receipts truncated to newest ${MAX_BG_RECEIPTS}`);
      out = { ...out, receipts: t.receipts.slice(-MAX_BG_RECEIPTS) };
    }
    return out;
  });
  const payload = JSON.stringify({ tasks: capped });
  store.setItem(BG_STORAGE_KEY, JSON.stringify({
    v: 1, savedAt: now, payload, checksum: checksum(payload),
  }));
  return truncations;
}

const MAX_BG_BACKUPS = 10;
function backupSlots(): string[] {
  return [BG_BACKUP_KEY,
    ...Array.from({ length: MAX_BG_BACKUPS - 1 }, (_, i) => `${BG_BACKUP_KEY}-${i + 2}`)];
}

/** Slot holding a verified copy of the current raw checkpoint, or null. */
export function verifiedBackupKey(store: BgStore): string | null {
  const raw = store.getItem(BG_STORAGE_KEY);
  if (!raw) return null;
  for (const key of backupSlots()) {
    if (store.getItem(key) === raw) return key;
  }
  return null;
}

/**
 * Copies the current raw checkpoint aside and verifies it by readback.
 * A distinct previous backup is never overwritten: the copy goes to the
 * next free slot. Returns true only when a slot read back byte-identical
 * to the current checkpoint; false means NOT backed up (write failed,
 * readback differed, or every slot holds a distinct backup).
 */
export function backupCheckpoint(store: BgStore): boolean {
  const raw = store.getItem(BG_STORAGE_KEY);
  if (!raw) return false;
  if (verifiedBackupKey(store)) return true;
  for (const key of backupSlots()) {
    if (store.getItem(key) != null) continue; // distinct backup: keep it
    store.setItem(key, raw);
    return store.getItem(key) === raw;
  }
  return false;
}

export type LoadResult =
  | { ok: true; state: BgState; savedAt: number }
  | { ok: false; reason: string };

const STEP_KINDS = ['work', 'send', 'delete', 'purchase'];
const LOCAL_ACTIONS = ['note', 'draft', 'notify'];
const STATUSES = ['queued', 'running', 'paused', 'awaiting-review', 'proposal',
  'blocked', 'done', 'cancelled'];
const SCHEDULES = ['once', 'interval', 'daily', 'weekly'];

/** Strict shape check; returns a corruption reason or '' when valid. */
export function validateRawState(raw: unknown): string {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return 'state is not an object';
  const tasks = (raw as { tasks?: unknown }).tasks;
  if (!Array.isArray(tasks)) return 'state.tasks is not a list';
  const ids = new Set<string>();
  for (const t of tasks as Record<string, unknown>[]) {
    if (!t || typeof t !== 'object') return 'a task is not an object';
    if (typeof t.id !== 'string' || !t.id) return 'a task has no id';
    if (ids.has(t.id)) return `duplicate task id "${t.id}"`;
    ids.add(t.id);
    if (typeof t.title !== 'string') return `task ${t.id}: title is not text`;
    if (!Array.isArray(t.steps)) return `task ${t.id}: steps is not a list`;
    for (const s of t.steps as Record<string, unknown>[]) {
      if (!s || typeof s.label !== 'string' || !s.label) return `task ${t.id}: a step has no label`;
      if (!STEP_KINDS.includes(s.kind as string)) {
        return `task ${t.id}: unknown step kind "${String(s.kind)}" — failing closed, not downgrading it to work`;
      }
      if (s.action !== undefined && !LOCAL_ACTIONS.includes(s.action as string)) {
        return `task ${t.id}: unknown step action "${String(s.action)}"`;
      }
      if (!finiteNum(s.tokensEst) || (s.tokensEst as number) <= 0) {
        return `task ${t.id}: a step token estimate is not a positive number`;
      }
    }
    if (!STATUSES.includes(t.status as string)) return `task ${t.id}: unknown status "${String(t.status)}"`;
    for (const f of ['cursor', 'spentTokens', 'createdAt', 'startedAt', 'updatedAt', 'runCount']) {
      if (!finiteNum(t[f])) return `task ${t.id}: ${f} is not a finite number`;
    }
    const budget = t.budget as Record<string, unknown> | undefined;
    if (!budget || !finiteNum(budget.maxTokens) || !finiteNum(budget.maxMinutes)) {
      return `task ${t.id}: budget is malformed`;
    }
    const schedule = t.schedule as Record<string, unknown> | undefined;
    if (!schedule || !SCHEDULES.includes(schedule.kind as string) ||
        !finiteNum(schedule.nextRunAt) || !finiteNum(schedule.lastRunAt) ||
        !finiteNum(schedule.everyMinutes)) {
      return `task ${t.id}: schedule is malformed`;
    }
    if (!Array.isArray(t.receipts)) return `task ${t.id}: receipts is not a list`;
    for (const r of t.receipts as Record<string, unknown>[]) {
      if (!r || !finiteNum(r.at) || typeof r.event !== 'string' || !r.event ||
          typeof r.detail !== 'string') {
        return `task ${t.id}: a receipt is malformed`;
      }
    }
  }
  return '';
}

export function loadCheckpoint(store: BgStore): LoadResult {
  const raw = store.getItem(BG_STORAGE_KEY);
  if (raw == null || raw === '') return { ok: true, state: emptyBgState(), savedAt: 0 };
  let env: unknown;
  try { env = JSON.parse(raw); } catch {
    return { ok: false, reason: 'checkpoint is not readable JSON — failing closed, no progress claimed' };
  }
  if (!env || typeof env !== 'object' || Array.isArray(env)) {
    return { ok: false, reason: 'checkpoint envelope is empty or not an object — failing closed, no progress claimed' };
  }
  const e = env as { v?: unknown; savedAt?: unknown; payload?: unknown; checksum?: unknown };
  if (e.v !== 1 || typeof e.payload !== 'string' || typeof e.checksum !== 'string') {
    return { ok: false, reason: 'checkpoint envelope is malformed — failing closed, no progress claimed' };
  }
  if (checksum(e.payload) !== e.checksum) {
    return { ok: false, reason: 'checkpoint checksum mismatch (corruption detected; the checksum is not authentication) — failing closed, no progress claimed' };
  }
  let parsed: unknown;
  try { parsed = JSON.parse(e.payload); } catch {
    return { ok: false, reason: 'checkpoint payload is not readable JSON — failing closed, no progress claimed' };
  }
  const invalid = validateRawState(parsed);
  if (invalid) {
    return { ok: false, reason: `checkpoint is corrupt: ${invalid} — failing closed, no progress claimed` };
  }
  return {
    ok: true,
    state: normalizeState(parsed),
    savedAt: finiteNum(e.savedAt) ? e.savedAt : 0,
  };
}

export function normalizeState(raw: unknown): BgState {
  const out = emptyBgState();
  const tasks = (raw as { tasks?: unknown })?.tasks;
  if (!Array.isArray(tasks)) return out;
  const notes: string[] = [];
  if (tasks.length > MAX_BG_TASKS) {
    notes.push(`tasks truncated on load: kept first ${MAX_BG_TASKS} of ${tasks.length}`);
  }
  for (const t of (tasks as BgTask[]).slice(0, MAX_BG_TASKS)) {
    if (!t || typeof t.id !== 'string' || !Array.isArray(t.steps)) continue;
    const unknownKind = t.steps.some((s) => s && !STEP_KINDS.includes(s.kind));
    if (t.steps.length > MAX_BG_STEPS) {
      notes.push(`task "${t.title}": steps truncated on load to ${MAX_BG_STEPS}`);
    }
    const steps = t.steps.slice(0, MAX_BG_STEPS)
      .filter((s) => s && typeof s.label === 'string')
      .map((s) => ({
        label: s.label.slice(0, MAX_LABEL),
        kind: (STEP_KINDS.includes(s.kind) ? s.kind : 'work') as StepKind,
        tokensEst: positive(s.tokensEst, 500),
        ...(s.action && LOCAL_ACTIONS.includes(s.action) ? { action: s.action } : {}),
      }));
    if (Array.isArray(t.receipts) && t.receipts.length > MAX_BG_RECEIPTS) {
      notes.push(`task "${t.title}": receipts truncated on load to newest ${MAX_BG_RECEIPTS}`);
    }
    const status = (STATUSES.includes(t.status) ? t.status : 'blocked') as TaskStatus;
    out.tasks.push({
      id: t.id,
      title: (typeof t.title === 'string' && t.title ? t.title : 'Untitled background task').slice(0, MAX_TITLE),
      steps,
      // Unknown step kind fails closed as blocked; never silently work.
      status: unknownKind && status !== 'done' && status !== 'cancelled' ? 'blocked' : status,
      cursor: Math.min(Math.max(0, Math.floor(t.cursor) || 0), steps.length),
      budget: {
        maxTokens: positive(t.budget?.maxTokens, 20000),
        maxMinutes: positive(t.budget?.maxMinutes, 240),
      },
      spentTokens: Math.max(0, Math.floor(t.spentTokens) || 0),
      createdAt: t.createdAt || 0, startedAt: t.startedAt || 0,
      updatedAt: t.updatedAt || 0,
      elapsedMs: Math.max(0, finiteNum(t.elapsedMs) ? t.elapsedMs : 0),
      runningSince: status === 'running' && finiteNum(t.runningSince) ? t.runningSince : 0,
      schedule: {
        kind: (SCHEDULES.includes(t.schedule?.kind) ? t.schedule.kind : 'once') as ScheduleKind,
        everyMinutes: positive(t.schedule?.everyMinutes, 1440),
        nextRunAt: t.schedule?.nextRunAt || 0,
        lastRunAt: t.schedule?.lastRunAt || 0,
      },
      runCount: Math.max(0, Math.floor(t.runCount) || 0),
      clockMode: t.clockMode === 'simulated' ? 'simulated' : 'real',
      blockedReason: unknownKind
        ? 'unknown step kind in checkpoint — failing closed, not downgrading it to work'
        : (typeof t.blockedReason === 'string' ? t.blockedReason : ''),
      receipts: Array.isArray(t.receipts)
        ? t.receipts.filter((r) => r && finiteNum(r.at) &&
            typeof r.event === 'string' && typeof r.detail === 'string')
          .slice(-MAX_BG_RECEIPTS)
        : [],
    });
  }
  if (notes.length) out.truncationNote = notes.join('; ');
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

/**
 * Due tasks to advance in one pass, FIFO, concurrency-capped INCLUDING
 * already-running tasks: at most `concurrency` tasks total.
 */
export function pickRunnable(state: BgState, now: number, concurrency = 2): BgTask[] {
  const cap = Math.max(0, Math.floor(concurrency) || 0);
  const due = state.tasks.filter((t) => isDue(t, now))
    .sort((a, b) =>
      (a.status === 'running' ? 0 : 1) - (b.status === 'running' ? 0 : 1) ||
      a.createdAt - b.createdAt);
  return due.slice(0, cap);
}

// ---- runner: one proven step at a time ----

export interface AdvanceResult {
  task: BgTask;
  notifications: BgNotification[];
  /** True only when a step was really executed or attested. */
  progressed: boolean;
}
export interface ReviewApproval { stepIndex: number; label: string }

function freezeElapsed(task: BgTask, now: number): void {
  if (task.runningSince > 0) {
    task.elapsedMs += Math.max(0, now - task.runningSince);
    task.runningSince = 0;
  }
}
function activeMinutes(task: BgTask, now: number): number {
  const live = task.runningSince > 0 ? Math.max(0, now - task.runningSince) : 0;
  return (task.elapsedMs + live) / 60_000;
}
function block(task: BgTask, now: number, reason: string,
  notifications: BgNotification[]): void {
  freezeElapsed(task, now);
  task.status = 'blocked';
  task.blockedReason = reason;
  receipt(task, now, 'blocked', reason);
  notifications.push({ type: 'blocked', taskId: task.id, at: now,
    message: `Background task "${task.title}" blocked: ${reason}` });
}

/** Overrun already incurred (actuals / active time), checked before a step. */
function incurredOverrun(task: BgTask, now: number): string {
  if (task.spentTokens > task.budget.maxTokens) {
    return `token budget overrun: spent ${task.spentTokens} of ${task.budget.maxTokens} ` +
      'declared tokens (estimate unless an executor reported actuals) — raise the budget explicitly to resume';
  }
  const minutes = activeMinutes(task, now);
  if (minutes > task.budget.maxMinutes) {
    return `time budget overrun: ${minutes.toFixed(1)} active min of ${task.budget.maxMinutes} ` +
      'declared min (closed-app time excluded) — raise the budget explicitly to resume';
  }
  return '';
}

export function advanceTask(
  task: BgTask, now: number,
  opts: { approveReview?: ReviewApproval; executor?: BgExecutor } = {},
): AdvanceResult {
  const notifications: BgNotification[] = [];
  const done = (progressed: boolean): AdvanceResult => ({ task, notifications, progressed });
  if (['done', 'cancelled', 'paused', 'blocked', 'proposal'].includes(task.status)) {
    return done(false);
  }

  const step = task.steps[task.cursor];
  let approvedThisCall = false;
  if (task.status === 'awaiting-review') {
    if (!opts.approveReview) return done(false);
    const a = opts.approveReview;
    if (!step || a.stepIndex !== task.cursor || a.label !== step.label ||
        !RISKY_KINDS.includes(step.kind)) {
      receipt(task, now, 'approval-rejected',
        `approval did not match the step awaiting review ` +
        `(step ${task.cursor + 1}: "${step?.label ?? ''}") — nothing ran`);
      return done(false);
    }
    approvedThisCall = true;
    task.status = 'running';
    if (!task.runningSince) task.runningSince = now;
    receipt(task, now, 'review-approved',
      `you approved ${step.kind} step ${task.cursor + 1}/${task.steps.length}: "${step.label}"`);
  } else if (opts.approveReview) {
    // Approval is only valid from awaiting-review for that exact step.
    receipt(task, now, 'approval-rejected',
      'approval ignored: task was not awaiting review for that step — nothing ran on approval alone');
  }

  if (task.status === 'queued') {
    if (task.schedule.nextRunAt > now) return done(false);
    task.status = 'running';
    if (!task.startedAt) task.startedAt = now;
    if (!task.runningSince) task.runningSince = now;
    task.schedule.lastRunAt = now;
    receipt(task, now, 'started', `run ${task.runCount + 1} started (app open)`);
  }
  if (task.status === 'running' && !task.runningSince) task.runningSince = now;

  const incurred = incurredOverrun(task, now);
  if (incurred) { block(task, now, incurred, notifications); return done(false); }
  if (!step) return finishRun(task, now, notifications, done);

  if (RISKY_KINDS.includes(step.kind) && !approvedThisCall) {
    freezeElapsed(task, now);
    task.status = 'awaiting-review';
    receipt(task, now, 'awaiting-review',
      `paused before ${step.kind} step ${task.cursor + 1}/${task.steps.length}: "${step.label}" — nothing sent, deleted or bought`);
    notifications.push({ type: 'awaiting-review', taskId: task.id, at: now,
      message: `Background task "${task.title}" needs your review before step ${task.cursor + 1} (${step.kind}: ${step.label}). Approving records a proposal — this app cannot ${step.kind} it for you.` });
    return done(false);
  }

  // Budget is enforced BEFORE the step runs, final step included.
  if (task.spentTokens + step.tokensEst > task.budget.maxTokens) {
    block(task, now,
      `token budget would be exceeded by step ${task.cursor + 1}: estimated spend ` +
      `${task.spentTokens} + ${step.tokensEst} > ${task.budget.maxTokens} declared tokens ` +
      '(estimate) — step not run; raise the budget explicitly to resume', notifications);
    return done(false);
  }

  let result: BgStepResult | null = null;
  if (step.action && opts.executor) {
    try { result = opts.executor(step, task, now); } catch (err) {
      result = { ok: false, detail: `executor threw: ${err instanceof Error ? err.message : 'unknown error'}` };
    }
  }
  if (!result) {
    freezeElapsed(task, now);
    task.status = 'proposal';
    receipt(task, now, 'proposal-recorded',
      `step ${task.cursor + 1}/${task.steps.length} recorded as a proposal awaiting you: ` +
      `"${step.label}" — NOT done; no executor in this app can run it. ` +
      'Do it yourself, then "Mark done by me", or cancel the task.');
    notifications.push({ type: 'proposal', taskId: task.id, at: now,
      message: `Background task "${task.title}": step ${task.cursor + 1} ("${step.label}") is a proposal awaiting you — it has not been done.` });
    return done(false);
  }
  if (!result.ok) {
    block(task, now, `step ${task.cursor + 1} failed: ${result.detail} — step not done`,
      notifications);
    return done(false);
  }

  const actual = finiteNum(result.actualTokens);
  const charged = actual
    ? Math.max(0, Math.floor(result.actualTokens as number))
    : step.tokensEst;
  task.spentTokens += charged;
  task.cursor += 1;
  receipt(task, now, 'step-done',
    `step ${task.cursor}/${task.steps.length} done by local executor: ${result.detail} ` +
    `(${task.spentTokens}/${task.budget.maxTokens} tokens, ${actual ? 'actual' : 'estimate'})`);

  const overAfter = incurredOverrun(task, now);
  if (overAfter) { block(task, now, overAfter, notifications); return done(true); }
  if (task.cursor >= task.steps.length) return finishRun(task, now, notifications, done);
  return done(true);
}

/** The user records they did a proposal step themselves. Never app-executed. */
export function attestStep(task: BgTask, now: number, att: ReviewApproval): AdvanceResult {
  const notifications: BgNotification[] = [];
  const done = (progressed: boolean): AdvanceResult => ({ task, notifications, progressed });
  const step = task.steps[task.cursor];
  if (task.status !== 'proposal' || !step ||
      att.stepIndex !== task.cursor || att.label !== step.label) {
    receipt(task, now, 'attestation-rejected',
      'attestation did not match a proposal step awaiting you — nothing marked done');
    return done(false);
  }
  task.cursor += 1;
  task.status = 'running';
  task.runningSince = now;
  receipt(task, now, 'user-attested',
    `step ${task.cursor}/${task.steps.length} marked done by you: "${step.label}" — ` +
    'the app did not execute it');
  if (task.cursor >= task.steps.length) return finishRun(task, now, notifications, done);
  return done(true);
}

function finishRun(
  task: BgTask, now: number, notifications: BgNotification[],
  done: (p: boolean) => AdvanceResult,
): AdvanceResult {
  freezeElapsed(task, now);
  task.runCount += 1;
  const activeH = (task.elapsedMs / 3_600_000).toFixed(1);
  receipt(task, now, 'done',
    `all ${task.steps.length} step(s) proven done (local executor or your attestation; see receipts), ` +
    `${activeH}h active time (closed-app time excluded), ` +
    `${task.spentTokens}/${task.budget.maxTokens} tokens (estimate unless actuals were reported)`);
  notifications.push({ type: 'done', taskId: task.id, at: now,
    message: `Background task "${task.title}" is done (${task.steps.length} steps proven in receipts).` });
  if (task.schedule.kind !== 'once') {
    task.schedule.nextRunAt = nextOccurrence(task.schedule, now);
    task.cursor = 0;
    task.spentTokens = 0;
    task.startedAt = 0;
    task.elapsedMs = 0;
    task.status = 'queued';
    receipt(task, now, 'rescheduled',
      `recurring (${task.schedule.kind}); next run ${new Date(task.schedule.nextRunAt).toISOString()} ` +
      '(runs only while the app is open; a missed run is named on launch)');
  } else {
    task.status = 'done';
  }
  return done(true);
}

export function pauseTask(task: BgTask, now: number): boolean {
  if (task.status !== 'running' && task.status !== 'queued') return false;
  freezeElapsed(task, now);
  task.status = 'paused';
  receipt(task, now, 'paused', `paused at step ${task.cursor}/${task.steps.length}`);
  return true;
}

export function isBudgetBlocked(task: BgTask): boolean {
  return task.status === 'blocked' && /budget/.test(task.blockedReason);
}

export function resumeTask(task: BgTask, now: number,
  opts: { raiseBudget?: Partial<BgBudget> } = {}): boolean {
  if (task.status !== 'paused' && task.status !== 'blocked') return false;
  const notes: string[] = [];
  if (opts.raiseBudget) {
    if (isBudgetBlocked(task)) {
      if (finiteNum(opts.raiseBudget.maxTokens) &&
          (opts.raiseBudget.maxTokens as number) > task.budget.maxTokens) {
        notes.push(`token budget explicitly raised ${task.budget.maxTokens} -> ${opts.raiseBudget.maxTokens}`);
        task.budget.maxTokens = opts.raiseBudget.maxTokens as number;
      }
      if (finiteNum(opts.raiseBudget.maxMinutes) &&
          (opts.raiseBudget.maxMinutes as number) > task.budget.maxMinutes) {
        notes.push(`time budget explicitly raised ${task.budget.maxMinutes} -> ${opts.raiseBudget.maxMinutes} active min`);
        task.budget.maxMinutes = opts.raiseBudget.maxMinutes as number;
      }
      if (!notes.length) notes.push('budget raise ignored: new budget was not higher');
    } else {
      notes.push('budget raise ignored: task was not blocked for budget (Resume never raises budgets silently)');
    }
  }
  task.status = 'queued';
  task.blockedReason = '';
  task.schedule.nextRunAt = Math.min(task.schedule.nextRunAt || now, now);
  receipt(task, now, 'resumed',
    `resumed at step ${task.cursor}/${task.steps.length}, budget ` +
    `${task.budget.maxTokens} estimated tokens / ${task.budget.maxMinutes} active min` +
    (notes.length ? `; ${notes.join('; ')}` : ''));
  return true;
}

export function cancelTask(task: BgTask, now: number): boolean {
  if (task.status === 'done' || task.status === 'cancelled') return false;
  freezeElapsed(task, now);
  task.status = 'cancelled';
  receipt(task, now, 'cancelled', `cancelled at step ${task.cursor}/${task.steps.length}`);
  return true;
}

// ---- launch recovery: checkpoint survives; work resumes on launch ----

export interface RecoverResult {
  state: BgState;
  notifications: BgNotification[];
  corruptReason: string;
  /** True only when a backup slot read back identical to the corrupt raw. */
  backupVerified: boolean;
}

export function recoverOnLaunch(store: BgStore, now: number): RecoverResult {
  const loaded = loadCheckpoint(store);
  if (!loaded.ok) {
    // Fail closed; back up the corrupt checkpoint and verify by readback
    // before claiming it. A failed backup is named, never papered over,
    // and the original is left exactly where it was.
    let backupVerified = false;
    try { backupVerified = backupCheckpoint(store); } catch { backupVerified = false; }
    return {
      state: emptyBgState(), corruptReason: loaded.reason, backupVerified,
      notifications: [{ type: 'blocked', taskId: '', at: now,
        message: `Background tasks could not be restored: ${loaded.reason}. ` +
          (backupVerified
            ? 'The corrupt checkpoint was backed up (verified by readback), not overwritten.'
            : 'The corrupt checkpoint could NOT be backed up (storage failed or every ' +
              'backup slot holds a distinct backup) — the original is untouched; ' +
              'do not start fresh until a backup is verified.') }],
    };
  }
  const notifications: BgNotification[] = [];
  for (const task of loaded.state.tasks) {
    if (task.status === 'running') {
      // Closed-app time never counts: credit only up to the last
      // checkpointed update, never the closed gap after it.
      if (task.runningSince > 0 && task.updatedAt > task.runningSince) {
        task.elapsedMs += task.updatedAt - task.runningSince;
      }
      task.runningSince = 0;
      task.status = 'queued';
      task.schedule.nextRunAt = Math.min(task.schedule.nextRunAt || now, now);
      receipt(task, now, 'resumed-after-restart',
        `app was closed/asleep — no steps ran meanwhile; resuming from proven step ${task.cursor}/${task.steps.length}`);
      notifications.push({ type: 'resumed', taskId: task.id, at: now,
        message: `Background task "${task.title}" resumed after restart at step ${task.cursor}/${task.steps.length}. No steps ran while the app was closed.` });
    } else if (task.status === 'queued' && task.schedule.nextRunAt > 0 &&
               task.schedule.nextRunAt < now) {
      const first = task.runCount === 0 && task.cursor === 0 && !task.startedAt;
      receipt(task, now, 'missed-schedule',
        `${first ? 'first scheduled run' : 'scheduled run'} was due ` +
        `${new Date(task.schedule.nextRunAt).toISOString()} while the app was closed — ` +
        'nothing ran meanwhile; it is due now while the app is open');
      notifications.push({ type: 'missed-schedule', taskId: task.id, at: now,
        message: `Background task "${task.title}" ${first ? '(first run) ' : ''}was due while the app was closed; nothing ran meanwhile — it is due now.` });
    } else if (task.status === 'blocked' || task.status === 'awaiting-review' ||
               task.status === 'proposal') {
      notifications.push({
        type: task.status === 'blocked' ? 'blocked'
          : task.status === 'proposal' ? 'proposal' : 'awaiting-review',
        taskId: task.id, at: now,
        message: task.status === 'blocked'
          ? `Background task "${task.title}" is still blocked: ${task.blockedReason}`
          : task.status === 'proposal'
            ? `Background task "${task.title}" still has a proposal step awaiting you — not done.`
            : `Background task "${task.title}" is still waiting for your review.`,
      });
    }
  }
  return { state: loaded.state, notifications, corruptReason: '', backupVerified: false };
}

// ---- handoff packet: display/export only unless an importer wires it ----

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
    note: 'Export/display packet only — showing it sends nothing anywhere. ' +
      'An importer must resume from cursor; send/delete/purchase steps ' +
      'still pause for review and remain proposals without an executor; ' +
      'budget and receipts travel with the task.',
  };
}

export function taskFromHandoff(raw: unknown, now: number): BgTask | null {
  const p = raw as HandoffPacket;
  if (!p || typeof p !== 'object' || p.kind !== 'anf-background-handoff' || !p.task) return null;
  if (validateRawState({ tasks: [p.task] })) return null;
  const task = normalizeState({ tasks: [p.task] }).tasks[0];
  if (!task) return null;
  if (task.status === 'running') { task.status = 'queued'; task.runningSince = 0; }
  receipt(task, now, 'handoff-received',
    `received from live loop at step ${task.cursor}/${task.steps.length}`);
  return task;
}

export function renderTaskText(task: BgTask): string {
  const lines = [
    `BACKGROUND TASK: ${task.title}`,
    `Status: ${task.status} · step ${task.cursor}/${task.steps.length} · ` +
      `${task.spentTokens}/${task.budget.maxTokens} tokens (estimate unless actuals reported) · ` +
      `budget ${task.budget.maxMinutes} active min (closed-app time excluded) · ` +
      `schedule ${task.schedule.kind} · runs only while the app is open` +
      (task.clockMode === 'simulated' ? ' · SIMULATED clock (not a real elapsed run)' : ''),
  ];
  if (task.blockedReason) lines.push(`Blocked: ${task.blockedReason}`);
  task.steps.forEach((s, i) => {
    lines.push(`${i < task.cursor ? '[x]' : '[ ]'} ${s.action ?? s.kind}: ${s.label}` +
      (i === task.cursor && task.status === 'proposal' ? ' (proposal awaiting you — NOT done)' : ''));
  });
  lines.push('Receipts:');
  for (const r of task.receipts) {
    const detail = /^notification (already shown for this step|shown in-app:)/.test(r.detail)
      ? 'Notification receipt recorded; whether it was displayed or seen is unverified.' +
        (r.detail.endsWith(' [SIMULATED clock]') ? ' [SIMULATED clock]' : '')
      : r.detail;
    lines.push(`- ${new Date(r.at).toISOString()} ${r.event}: ${detail}`);
  }
  return lines.join('\n');
}

export function summarizeQueue(state: BgState, now: number): string {
  const c = (s: TaskStatus) => state.tasks.filter((t) => t.status === s).length;
  const due = state.tasks.filter((t) => isDue(t, now)).length;
  return `${state.tasks.length} background task(s): ${c('running')} running, ` +
    `${due} due, ${c('paused')} paused, ${c('awaiting-review')} awaiting review, ` +
    `${c('proposal')} proposal(s) awaiting you, ${c('blocked')} blocked, ${c('done')} done.` +
    (state.truncationNote ? ` Truncation: ${state.truncationNote}.` : '');
}
