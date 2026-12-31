// Drift gates: human opinion injected along the process, not only at
// the end. Full automation with no room for a human opinion mid-run is
// how a job goes off a little, then off a lot, then has to restart.
// This core gates every stage (or by threshold / danger, owner's
// preset), measures intended-vs-actual drift per stage, batches every
// waiting opinion slot into ONE numbered decision list, and lets safe
// parallel jobs keep moving — only the drifted job's next stage waits.
// Slowing down at the gate is what makes the whole job faster: the
// receipt shows early-correction cost vs full-restart cost in numbers.
//
// Honest scope: the drift meter is lexical — it compares the words of
// the intent statement against the words of the reported actual steps/
// output. It is a tripwire, not a semantic judge; the human opinion in
// the slot is the judgement. Actuals are reported into this core (by
// the owner in the panel, or imported from the background-agent queue
// / workflow-studio run on this device); this core does not itself run
// agents, send, spend, or release anything. State + ledger persist on
// this device only, exportable.
//
// Gates are ON by default. The agent cannot disable them or loosen the
// preset — that needs the owner's explicit permission (two taps in the
// panel, same pattern as the self-improvement loop). Agent attempts are
// refused and ledgered. Danger stages pause plainly under every preset.

export const DRIFT_STORAGE_KEY = 'anf-drift-gates-v1';
export const MAX_DRIFT_JOBS = 50;
export const MAX_DRIFT_STAGES = 20;
export const MAX_DRIFT_LEDGER = 500;
export const DEFAULT_THRESHOLD = 0.35;
const MAX_TEXT = 1000;

export type GatePreset = 'every-stage' | 'threshold' | 'danger-only';
export type DriftBand = 'on-course' | 'slight' | 'drifted' | 'danger';
export type JobKind = 'background-agent' | 'workflow' | 'manual';
export type StageStatus = 'pending' | 'active' | 'waiting-opinion' | 'done';
export type JobStatus = 'running' | 'waiting-opinion' | 'done';
export type OpinionAction = 'accept' | 'redo-stage' | 'update-intent';

export interface StageDef {
  title: string;
  /** What this stage is supposed to do, in plain words. */
  intent: string;
  /** Estimated cost units for this stage (minutes, tokens, taps — one unit per job, owner's choice). */
  costUnits: number;
  /** Danger-anticipated stage: always pauses for opinion, every preset. */
  danger?: boolean;
}

export interface DriftReading {
  /** 0 = actual matches intent words, 1 = no overlap at all. */
  score: number;
  band: DriftBand;
  /** Intent terms missing from the actual. */
  missing: string[];
  /** Actual terms never in the intent. */
  extra: string[];
}

export interface DriftStage extends Required<Omit<StageDef, 'danger'>> {
  danger: boolean;
  status: StageStatus;
  actual: string;
  attempts: number;
  drift: DriftReading | null;
}

export interface DriftJob {
  id: string;
  kind: JobKind;
  title: string;
  /** The job's overall intended outcome, in plain words. */
  intent: string;
  stages: DriftStage[];
  /** Index of the current stage. Proven progress = stages[0..cursor) done. */
  cursor: number;
  status: JobStatus;
  createdAt: string;
}

export interface CostMath {
  stageIndex: number;
  stageCount: number;
  spentSoFar: number;
  /** Redo just this stage now. */
  fixNowCost: number;
  totalJobCost: number;
  /** Finish drifted, throw it away, rerun the whole job from zero. */
  restartCost: number;
  /** Same drift caught only at the end: redo this stage AND everything built on it. */
  redoIfCaughtAtEnd: number;
  /** redoIfCaughtAtEnd minus fixNowCost: what catching it here saves vs late discovery. */
  savedByCatchingHere: number;
  line: string;
}

export interface DecisionItem {
  n: number;
  jobId: string;
  jobTitle: string;
  kind: JobKind;
  stageIndex: number;
  stageTitle: string;
  intent: string;
  actual: string;
  drift: DriftReading;
  danger: boolean;
  cost: CostMath;
  options: OpinionAction[];
}

export interface DriftReceipt {
  seq: number;
  at: string;
  event: string;
  detail: string;
}

export interface DriftState {
  enabled: boolean;
  preset: GatePreset;
  threshold: number;
  jobs: DriftJob[];
  ledger: DriftReceipt[];
  seq: number;
}

export interface DriftStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

const STOP = new Set(('the a an and or to of for with in on at by from is are be this that it as into then than so '
  + 'will would should can could do does done make made use using used get got').split(' '));

export function terms(text: string): string[] {
  const seen = new Set<string>();
  for (const w of String(text ?? '').toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/[\s-]+/)) {
    if (w.length > 2 && !STOP.has(w)) seen.add(w);
  }
  return [...seen];
}

export function bandFor(score: number, danger = false): DriftBand {
  if (danger || score >= 0.7) return 'danger';
  if (score >= DEFAULT_THRESHOLD) return 'drifted';
  if (score >= 0.15) return 'slight';
  return 'on-course';
}

/**
 * Intended vs actual, lexically. Score = 0.7 * (intent terms missing
 * from actual) + 0.3 * (actual terms never intended), each as a ratio.
 * Missing intent weighs more: doing extra things is drift, not doing
 * the intended thing is worse drift. Empty actual = full drift (1):
 * a stage that reports nothing has proven nothing.
 */
export function measureDrift(intent: string, actual: string, danger = false): DriftReading {
  const want = terms(intent);
  const got = terms(actual);
  const gotSet = new Set(got);
  const wantSet = new Set(want);
  const missing = want.filter((t) => !gotSet.has(t));
  const extra = got.filter((t) => !wantSet.has(t));
  if (!got.length) return {score: 1, band: bandFor(1, danger), missing, extra};
  if (!want.length) return {score: 0, band: bandFor(0, danger), missing, extra};
  const score = Math.round((0.7 * (missing.length / want.length)
    + 0.3 * (extra.length / Math.max(got.length, 1))) * 1000) / 1000;
  return {score, band: bandFor(score, danger), missing, extra};
}

function clean(text: unknown, max = MAX_TEXT): string {
  return redactSecrets(String(text ?? '')).slice(0, max);
}

/** Ledger/panel text never carries secrets, even if pasted into a note. */
export function redactSecrets(text: string): string {
  return String(text ?? '')
    .replace(/\b(sk|pk|ghp|gho|xox[baprs]|AKIA)[-_A-Za-z0-9]{8,}\b/g, '[redacted]')
    .replace(/\b(api[_-]?key|token|secret|password|passwd)\s*[:=]\s*\S+/gi, '$1=[redacted]')
    .replace(/\bBearer\s+\S+/g, 'Bearer [redacted]');
}

function receipt(state: DriftState, at: string, event: string, detail: string): DriftReceipt {
  const row: DriftReceipt = {seq: ++state.seq, at, event, detail: clean(detail, 500)};
  state.ledger.push(row);
  if (state.ledger.length > MAX_DRIFT_LEDGER) {
    const dropped = state.ledger.length - (MAX_DRIFT_LEDGER - 1);
    state.ledger.splice(0, dropped);
    state.ledger.unshift({seq: 0, at, event: 'ledger-truncated',
      detail: `${dropped} oldest receipts dropped at the ${MAX_DRIFT_LEDGER} cap; export before it fills.`});
  }
  return row;
}

const PRESETS: GatePreset[] = ['every-stage', 'threshold', 'danger-only'];

/** Fresh state: gates ON, every-stage preset. Only an explicit owner-off persists. */
export function createDriftState(saved?: unknown): DriftState {
  const fresh: DriftState = {
    enabled: true, preset: 'every-stage', threshold: DEFAULT_THRESHOLD,
    jobs: [], ledger: [], seq: 0,
  };
  if (!saved || typeof saved !== 'object') return fresh;
  const s = saved as Partial<DriftState>;
  return {
    enabled: s.enabled === false ? false : true, // default-on; only explicit false stays off
    preset: PRESETS.includes(s.preset as GatePreset) ? (s.preset as GatePreset) : 'every-stage',
    threshold: typeof s.threshold === 'number' && s.threshold > 0 && s.threshold < 1
      ? s.threshold : DEFAULT_THRESHOLD,
    jobs: Array.isArray(s.jobs) ? sanitizeJobs(s.jobs) : [],
    ledger: Array.isArray(s.ledger) ? (s.ledger as DriftReceipt[]).slice(-MAX_DRIFT_LEDGER) : [],
    seq: typeof s.seq === 'number' && s.seq >= 0 ? s.seq : 0,
  };
}

/** Saved jobs are untrusted input: drop anything malformed rather than crash the panel. */
function sanitizeJobs(raw: unknown[]): DriftJob[] {
  const out: DriftJob[] = [];
  for (const entry of raw.slice(-MAX_DRIFT_JOBS)) {
    const j = entry as Partial<DriftJob>;
    if (!j || typeof j.id !== 'string' || typeof j.title !== 'string'
      || typeof j.intent !== 'string' || !Array.isArray(j.stages) || !j.stages.length) continue;
    const stages: DriftStage[] = [];
    let ok = true;
    for (const s of j.stages.slice(0, MAX_DRIFT_STAGES)) {
      if (!s || typeof s.title !== 'string' || typeof s.intent !== 'string') { ok = false; break; }
      stages.push({
        title: s.title, intent: s.intent,
        costUnits: Number.isFinite(s.costUnits) && (s.costUnits as number) > 0 ? (s.costUnits as number) : 1,
        danger: s.danger === true,
        status: ['pending', 'active', 'waiting-opinion', 'done'].includes(s.status) ? s.status : 'pending',
        actual: typeof s.actual === 'string' ? s.actual : '',
        attempts: Number.isFinite(s.attempts) ? (s.attempts as number) : 0,
        drift: s.drift && typeof s.drift.score === 'number' ? s.drift : null,
      });
    }
    if (!ok) continue;
    const cursor = Number.isFinite(j.cursor)
      ? Math.min(Math.max(0, j.cursor as number), stages.length - 1) : 0;
    out.push({
      id: j.id, title: j.title, intent: j.intent, stages, cursor,
      kind: ['background-agent', 'workflow', 'manual'].includes(j.kind as string)
        ? (j.kind as JobKind) : 'manual',
      status: ['running', 'waiting-opinion', 'done'].includes(j.status as string)
        ? (j.status as JobStatus) : 'running',
      createdAt: typeof j.createdAt === 'string' ? j.createdAt : '',
    });
  }
  return out;
}

export function loadDriftState(store: DriftStore): DriftState {
  try {
    const raw = store.getItem(DRIFT_STORAGE_KEY);
    return createDriftState(raw ? JSON.parse(raw) : null);
  } catch {
    return createDriftState(null); // corrupt storage fails toward gates ON, never off
  }
}

export function saveDriftState(store: DriftStore, state: DriftState): void {
  store.setItem(DRIFT_STORAGE_KEY, JSON.stringify(state));
}

let jobCounter = 0;

export function startJob(state: DriftState, input: {
  kind: JobKind; title: string; intent: string; stages: StageDef[]; at: string;
}): {job?: DriftJob; error?: string} {
  const title = clean(input.title, 200).trim();
  const intent = clean(input.intent).trim();
  if (!title) return {error: 'A job needs a title.'};
  if (!intent || !terms(intent).length) {
    return {error: 'A job needs an intent statement with real words — drift is measured against it.'};
  }
  if (state.jobs.some((j) => j.status !== 'done' && j.kind === input.kind && j.title === title)) {
    return {error: `"${title}" is already gated and open — not importing a duplicate.`};
  }
  if (!Array.isArray(input.stages) || !input.stages.length) {
    return {error: 'A job needs at least one stage.'};
  }
  if (input.stages.length > MAX_DRIFT_STAGES) {
    return {error: `Too many stages: ${input.stages.length} > ${MAX_DRIFT_STAGES} cap.`};
  }
  if (state.jobs.filter((j) => j.status !== 'done').length >= MAX_DRIFT_JOBS) {
    return {error: `Too many open jobs (${MAX_DRIFT_JOBS} cap); finish or accept some first.`};
  }
  const stages: DriftStage[] = [];
  for (const [i, def] of input.stages.entries()) {
    const sTitle = clean(def.title, 200).trim();
    const sIntent = clean(def.intent).trim();
    if (!sTitle || !sIntent || !terms(sIntent).length) {
      return {error: `Stage ${i + 1} needs a title and an intent with real words.`};
    }
    const cost = Number(def.costUnits);
    stages.push({
      title: sTitle, intent: sIntent,
      costUnits: Number.isFinite(cost) && cost > 0 ? cost : 1,
      danger: def.danger === true,
      status: i === 0 ? 'active' : 'pending',
      actual: '', attempts: 0, drift: null,
    });
  }
  const job: DriftJob = {
    id: `job-${Date.now().toString(36)}-${++jobCounter}`,
    kind: ['background-agent', 'workflow', 'manual'].includes(input.kind) ? input.kind : 'manual',
    title, intent, stages, cursor: 0, status: 'running', createdAt: input.at,
  };
  state.jobs.push(job);
  receipt(state, input.at, 'job-started',
    `${job.kind} "${title}" — ${stages.length} stages gated (${state.enabled ? state.preset : 'gates OFF by owner'}). Intent: ${intent}`);
  return {job};
}

export function costMath(job: DriftJob, stageIndex: number): CostMath {
  const costs = job.stages.map((s) => s.costUnits);
  const totalJobCost = costs.reduce((a, b) => a + b, 0);
  const spentSoFar = costs.slice(0, stageIndex + 1).reduce((a, b) => a + b, 0);
  const fixNowCost = costs[stageIndex] ?? 0;
  const remaining = totalJobCost - spentSoFar;
  // Drift runs to the end, the whole result is thrown away, whole job reruns.
  const restartCost = totalJobCost + totalJobCost;
  // The compounding: drift discovered late means redoing the drifted
  // stage plus every stage built on top of it. Caught here, only this
  // stage is redone — the earlier the catch, the more that saves.
  const redoIfCaughtAtEnd = fixNowCost + remaining;
  const savedByCatchingHere = redoIfCaughtAtEnd - fixNowCost;
  return {
    stageIndex, stageCount: job.stages.length, spentSoFar, fixNowCost,
    totalJobCost, restartCost, redoIfCaughtAtEnd, savedByCatchingHere,
    line: `Caught at stage ${stageIndex + 1} of ${job.stages.length}: redo this stage `
      + `(${fixNowCost} units) vs discovering it at the end and redoing this stage plus `
      + `everything built on it (${redoIfCaughtAtEnd} units), or finishing drifted and `
      + `restarting the whole job (${restartCost} units: ${totalJobCost} wasted + ${totalJobCost} rerun). `
      + `Catching it here saves ${savedByCatchingHere} units against late discovery.`,
  };
}

function gateTrips(state: DriftState, stage: DriftStage, drift: DriftReading): boolean {
  if (!state.enabled) return false;
  if (stage.danger) return true; // danger pauses plainly, every preset
  if (state.preset === 'every-stage') return true;
  if (state.preset === 'threshold') return drift.score >= state.threshold;
  return drift.band === 'danger'; // danger-only still catches total drift
}

function advance(state: DriftState, job: DriftJob, at: string): void {
  job.cursor += 1;
  if (job.cursor >= job.stages.length) {
    job.status = 'done';
    receipt(state, at, 'job-done', `"${job.title}" finished all ${job.stages.length} stages through the gates.`);
  } else {
    job.status = 'running';
    job.stages[job.cursor].status = 'active';
  }
}

/**
 * Report a stage's actual steps/output. Measures drift against the
 * stage intent + job intent, then either opens the human opinion slot
 * (this job waits; every other job keeps moving) or advances.
 */
export function completeStage(state: DriftState, jobId: string, actual: string, at: string):
  {ok: boolean; message: string; drift?: DriftReading; waiting?: boolean; cost?: CostMath} {
  const job = state.jobs.find((j) => j.id === jobId);
  if (!job) return {ok: false, message: 'No such job.'};
  if (job.status === 'done') return {ok: false, message: `"${job.title}" is already done.`};
  if (job.status === 'waiting-opinion') {
    return {ok: false, message: `"${job.title}" is waiting on your opinion at stage ${job.cursor + 1} — decide it in the list first; other jobs keep moving.`};
  }
  const stage = job.stages[job.cursor];
  const reported = clean(actual).trim();
  if (!reported) {
    return {ok: false, message: 'Report the actual steps/output first — an empty actual proves nothing and cannot pass a gate.'};
  }
  stage.actual = reported;
  stage.attempts += 1;
  // Stage intent is the contract; job intent rides along so a stage
  // that serves itself but abandons the job still shows drift.
  const drift = measureDrift(`${stage.intent} ${job.intent}`, reported, stage.danger);
  stage.drift = drift;
  const cost = costMath(job, job.cursor);
  if (gateTrips(state, stage, drift)) {
    stage.status = 'waiting-opinion';
    job.status = 'waiting-opinion';
    receipt(state, at, 'opinion-slot-open',
      `"${job.title}" stage ${job.cursor + 1} "${stage.title}": drift ${drift.score} (${drift.band})`
      + `${stage.danger ? ' [danger stage]' : ''}. ${cost.line} Waiting for human opinion; safe parallel jobs continue.`);
    return {ok: true, waiting: true, drift, cost,
      message: `Stage ${job.cursor + 1} drift ${drift.score} (${drift.band}) — opinion slot open. ${cost.line}`};
  }
  stage.status = 'done';
  receipt(state, at, 'stage-passed',
    `"${job.title}" stage ${job.cursor + 1} "${stage.title}": drift ${drift.score} (${drift.band})`
    + `${state.enabled ? ` under ${state.preset} preset` : ' (gates OFF by owner)'}.`);
  advance(state, job, at);
  return {ok: true, waiting: false, drift, cost,
    message: `Stage passed: drift ${drift.score} (${drift.band}).`};
}

/** Every waiting opinion slot across all jobs, as ONE numbered list. */
export function decisionList(state: DriftState): DecisionItem[] {
  const items: DecisionItem[] = [];
  for (const job of state.jobs) {
    if (job.status !== 'waiting-opinion') continue;
    const stage = job.stages[job.cursor];
    items.push({
      n: items.length + 1,
      jobId: job.id, jobTitle: job.title, kind: job.kind,
      stageIndex: job.cursor, stageTitle: stage.title,
      intent: stage.intent, actual: stage.actual,
      drift: stage.drift ?? measureDrift(stage.intent, stage.actual, stage.danger),
      danger: stage.danger,
      cost: costMath(job, job.cursor),
      options: ['accept', 'redo-stage', 'update-intent'],
    });
  }
  return items;
}

/**
 * The human opinion, injected mid-process. Owner-only: an agent
 * deciding its own drift is exactly the failure this exists to stop.
 * accept = actual stands, advance. redo-stage = stage runs again with
 * the note attached. update-intent = the human moves the intent, drift
 * is re-measured against the new intent, then advance. Every path is
 * receipted with the cost math.
 */
export function injectOpinion(state: DriftState, input: {
  jobId: string; action: OpinionAction; note?: string; newIntent?: string;
  by: string; at: string;
}): {ok: boolean; message: string} {
  const job = state.jobs.find((j) => j.id === input.jobId);
  if (!job) return {ok: false, message: 'No such job.'};
  if (input.by !== 'owner') {
    receipt(state, input.at, 'opinion-refused',
      `Opinion injection on "${job.title}" refused: only the owner injects opinion; agent self-approval is the drift failure itself.`);
    return {ok: false, message: 'Refused: only the owner injects opinion. The slot stays open.'};
  }
  if (job.status !== 'waiting-opinion') {
    return {ok: false, message: `"${job.title}" has no open opinion slot.`};
  }
  const stage = job.stages[job.cursor];
  const note = clean(input.note ?? '', 500).trim();
  const cost = costMath(job, job.cursor);
  if (input.action === 'accept') {
    stage.status = 'done';
    receipt(state, input.at, 'opinion-accept',
      `"${job.title}" stage ${job.cursor + 1} accepted at drift ${stage.drift?.score} (${stage.drift?.band}).`
      + `${note ? ` Owner note: ${note}` : ''} ${cost.line}`);
    advance(state, job, input.at);
    return {ok: true, message: 'Accepted — job moves to the next stage.'};
  }
  if (input.action === 'redo-stage') {
    stage.status = 'active';
    stage.actual = '';
    stage.drift = null;
    job.status = 'running';
    receipt(state, input.at, 'opinion-redo',
      `"${job.title}" stage ${job.cursor + 1} sent back for redo (attempt ${stage.attempts + 1} next).`
      + `${note ? ` Owner correction: ${note}` : ''} ${cost.line}`);
    return {ok: true, message: 'Stage sent back — correction injected before drift compounds.'};
  }
  if (input.action === 'update-intent') {
    const next = clean(input.newIntent ?? '').trim();
    if (!next) return {ok: false, message: 'Update-intent needs the new intent statement.'};
    const before = stage.intent;
    stage.intent = next;
    const drift = measureDrift(`${next} ${job.intent}`, stage.actual, stage.danger);
    stage.drift = drift;
    stage.status = 'done';
    receipt(state, input.at, 'opinion-update-intent',
      `"${job.title}" stage ${job.cursor + 1} intent moved by owner: "${before}" -> "${next}". `
      + `Drift re-measured ${drift.score} (${drift.band}).${note ? ` Owner note: ${note}` : ''} ${cost.line}`);
    advance(state, job, input.at);
    return {ok: true, message: `Intent updated; drift re-measured ${drift.score} (${drift.band}). Job advances.`};
  }
  return {ok: false, message: `Unknown opinion action: ${String(input.action)}`};
}

/** Preset/threshold changes are the owner's. The agent cannot loosen its own gates. */
export function setPreset(state: DriftState, preset: GatePreset, opts: {by: string; at: string; threshold?: number}):
  {ok: boolean; message: string} {
  if (opts.by !== 'owner') {
    receipt(state, opts.at, 'preset-refused',
      `Preset change to ${preset} refused: gates are the owner's to loosen, never the agent's.`);
    return {ok: false, message: 'Refused: only the owner changes the gate preset.'};
  }
  if (!PRESETS.includes(preset)) return {ok: false, message: `Unknown preset: ${String(preset)}`};
  state.preset = preset;
  if (typeof opts.threshold === 'number' && opts.threshold > 0 && opts.threshold < 1) {
    state.threshold = opts.threshold;
  }
  receipt(state, opts.at, 'preset-changed',
    `Gate preset now ${preset} (threshold ${state.threshold}), by owner permission.`);
  return {ok: true, message: `Preset: ${preset}.`};
}

/** Turning gates off needs the owner's explicit permission. Agent: refused + ledgered. */
export function requestDisableGates(state: DriftState, opts: {by: string; ownerPermission?: boolean; at: string}):
  {ok: boolean; message: string} {
  if (opts.by !== 'owner' || opts.ownerPermission !== true) {
    receipt(state, opts.at, 'disable-refused',
      'Disable refused: drift gates cannot be turned off without the owner\'s explicit permission.');
    return {ok: false, message: 'Refused: turning gates off needs your explicit permission.'};
  }
  state.enabled = false;
  receipt(state, opts.at, 'gates-off', 'Drift gates turned OFF by owner permission. Stages pass ungated until turned back on.');
  return {ok: true, message: 'Drift gates off, by your permission.'};
}

export function requestEnableGates(state: DriftState, opts: {by: string; at: string}):
  {ok: boolean; message: string} {
  if (opts.by !== 'owner') {
    receipt(state, opts.at, 'enable-refused', 'Enable refused: owner-only control.');
    return {ok: false, message: 'Refused: only the owner controls the gates.'};
  }
  state.enabled = true;
  receipt(state, opts.at, 'gates-on', `Drift gates ON (${state.preset} preset), by owner.`);
  return {ok: true, message: 'Drift gates on.'};
}

export function exportLedger(state: DriftState): string {
  return JSON.stringify({
    kind: 'drift-gates-ledger',
    scope: 'On-device lexical drift meter + human opinion slots. Receipts prove gate decisions and cost math; '
      + 'they do not prove semantic quality — the owner opinion in each slot is the judgement.',
    enabled: state.enabled, preset: state.preset, threshold: state.threshold,
    jobs: state.jobs.map((j) => ({
      id: j.id, kind: j.kind, title: j.title, intent: j.intent, status: j.status,
      stages: j.stages.map((s) => ({
        title: s.title, intent: s.intent, status: s.status, attempts: s.attempts,
        drift: s.drift ? {score: s.drift.score, band: s.drift.band} : null, danger: s.danger,
      })),
    })),
    ledger: state.ledger,
  }, null, 2);
}

/**
 * Synthetic proof, runnable in-app and in tests: a 5-stage job drifts
 * at stage 2, the gate catches it there, a safe parallel job keeps
 * moving, the owner injects a redo, and the receipt math shows the
 * early-correction saving vs a full restart. Runs on a throwaway
 * state; touches nothing real.
 */
export function syntheticProof(at = '2026-12-28T00:00:00Z'): {
  caughtAtStage: number; driftScore: number; band: DriftBand;
  parallelAdvanced: boolean; fixNowCost: number; restartCost: number;
  saved: number; decisionsBatched: number; line: string;
} {
  const state = createDriftState(null); // gates on, every-stage
  state.preset = 'threshold';
  const {job} = startJob(state, {
    kind: 'workflow', title: 'Synthetic: parent email', at,
    intent: 'short friendly email to parents about Friday meeting',
    stages: [
      {title: 'Outline', intent: 'outline short friendly email parents Friday meeting points', costUnits: 10},
      {title: 'Draft', intent: 'draft short friendly email parents Friday meeting', costUnits: 20},
      {title: 'Review', intent: 'review email tone parents Friday meeting details', costUnits: 10},
      {title: 'Send prep', intent: 'prepare send list parents email addresses', costUnits: 10, danger: true},
      {title: 'Receipt', intent: 'receipt email sent parents meeting', costUnits: 5},
    ],
  });
  const {job: parallel} = startJob(state, {
    kind: 'background-agent', title: 'Synthetic: notes tidy', at,
    intent: 'tidy notes folder names dates',
    stages: [
      {title: 'List', intent: 'list notes folder names dates', costUnits: 5},
      {title: 'Rename', intent: 'rename notes folder dates names', costUnits: 5},
    ],
  });
  completeStage(state, job!.id, 'outline short friendly email parents Friday meeting points listed', at);
  // Stage 1 passed the threshold gate; every-stage would have slotted it.
  // Stage 2 drifts hard: wrong artifact, wrong audience, wrong topic.
  const drifted = completeStage(state, job!.id,
    'wrote long formal legal contract property sale clauses signatures', at);
  const decisions = decisionList(state);
  // Safe parallel job continues while the drifted one waits.
  const par = completeStage(state, parallel!.id, 'list notes folder names dates done', at);
  const cost = drifted.cost!;
  const redo = injectOpinion(state, {
    jobId: job!.id, action: 'redo-stage', by: 'owner', at,
    note: 'back to the short friendly parent email about Friday',
  });
  const fixed = completeStage(state, job!.id,
    'draft short friendly email parents Friday meeting written', at);
  return {
    caughtAtStage: 2,
    driftScore: drifted.drift!.score,
    band: drifted.drift!.band,
    parallelAdvanced: par.ok && !par.waiting && parallel!.cursor === 1,
    fixNowCost: cost.fixNowCost,
    restartCost: cost.restartCost,
    saved: cost.savedByCatchingHere,
    decisionsBatched: decisions.length,
    line: `Drift caught at stage 2 of 5 (score ${drifted.drift!.score}, ${drifted.drift!.band}); `
      + `parallel job advanced while it waited; owner redo ${redo.ok ? 'injected' : 'FAILED'}; `
      + `corrected stage ${fixed.ok ? 'passed' : 'FAILED'}. ${cost.line}`,
  };
}
