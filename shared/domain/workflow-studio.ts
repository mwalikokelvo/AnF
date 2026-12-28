// Workflow Studio core: original local workflow runs for the three
// creator-catalog workflow families no live-loop slice owned — coding
// workflows, agents-for-teams, marketing automation. A run plans and
// tracks steps with evidence/approval gates and an honest receipt.
// It does not itself write code, message a team, post, or send:
// outward steps stay gated until the user approves them here and
// carries them out on the owning surface.

export type TemplateId = 'coding' | 'team' | 'marketing';
export type Gate = 'none' | 'evidence' | 'approval' | 'approval+evidence';
export type StepStatus = 'pending' | 'active' | 'done' | 'blocked' | 'skipped';

export interface StepDef {
  id: string;
  title: string;
  detail: string;
  owner: string;
  gate: Gate;
}

export interface Template {
  id: TemplateId;
  label: string;
  blurb: string;
  steps: StepDef[];
}

export interface RunStep {
  defId: string;
  status: StepStatus;
  evidence: string;
  approved: boolean;
}

export interface WorkflowRun {
  id: string;
  templateId: TemplateId;
  goal: string;
  createdAt: string;
  steps: RunStep[];
  log: string[];
}

export const TEMPLATES: Template[] = [
  {
    id: 'coding',
    label: 'Coding workflow',
    blurb: 'Plan, branch, build small, prove with tests, independent review, then merge only green.',
    steps: [
      {id: 'plan', title: 'Plan the change', detail: 'Outcome, files likely touched, and how it will be proven.', owner: 'planner', gate: 'evidence'},
      {id: 'branch', title: 'Branch off main', detail: 'Main stays locked; work happens on its own branch.', owner: 'builder', gate: 'evidence'},
      {id: 'build', title: 'Build the smallest slice', detail: 'One theme, original code, no secrets in the diff.', owner: 'builder', gate: 'evidence'},
      {id: 'test', title: 'Run tests and checks', detail: 'Record the exact commands and their results, reds included.', owner: 'builder', gate: 'evidence'},
      {id: 'review', title: 'Independent review', detail: 'A reviewer who did not write it checks the diff; findings fixed or named.', owner: 'reviewer', gate: 'approval+evidence'},
      {id: 'merge', title: 'Merge only green', detail: 'One merge at a time, checks green, approval given here first.', owner: 'user', gate: 'approval+evidence'},
      {id: 'receipt', title: 'Receipt', detail: 'What landed, what is still unverified on a real device.', owner: 'planner', gate: 'evidence'},
    ],
  },
  {
    id: 'team',
    label: 'Agents for a team',
    blurb: 'Named roles, one claimed lane each, handoffs with receipts, nobody blocks the holder.',
    steps: [
      {id: 'roster', title: 'Name the roster', detail: 'Planner, builder(s), reviewer, verifier — who holds which lane.', owner: 'planner', gate: 'evidence'},
      {id: 'claim', title: 'Claim lanes', detail: 'Each lane claimed by one owner; first finished and merged wins.', owner: 'planner', gate: 'evidence'},
      {id: 'brief', title: 'Brief each lane', detail: 'Goal, boundaries, proof required, and what not to touch.', owner: 'planner', gate: 'evidence'},
      {id: 'build', title: 'Lanes build in parallel', detail: 'No lane waits on another unless the dependency is real and named.', owner: 'builders', gate: 'evidence'},
      {id: 'verify', title: 'Verify claims against source', detail: 'Every done claim checked where it lives, not taken on word.', owner: 'verifier', gate: 'approval+evidence'},
      {id: 'handoff', title: 'Handoff receipt', detail: 'What each lane produced, what remains, who owns the remainder.', owner: 'planner', gate: 'evidence'},
    ],
  },
  {
    id: 'marketing',
    label: 'Marketing automation',
    blurb: 'Audience first, draft, approve, schedule, measure. Nothing posts or sends on its own.',
    steps: [
      {id: 'audience', title: 'Name the audience', detail: 'Who it is for, in one sentence, and what they get from it.', owner: 'planner', gate: 'evidence'},
      {id: 'draft', title: 'Draft the piece', detail: 'Original words/media the user owns or is licensed to use.', owner: 'builder', gate: 'evidence'},
      {id: 'approve', title: 'Approve before anything outward', detail: 'Exact text/media approved here; no auto-post, no auto-send.', owner: 'user', gate: 'approval+evidence'},
      {id: 'schedule', title: 'Schedule or publish by hand', detail: 'Carried out on the owning surface by the user or a granted tool.', owner: 'user', gate: 'approval+evidence'},
      {id: 'measure', title: 'Measure honestly', detail: 'Record real numbers from the platform; no invented reach.', owner: 'planner', gate: 'evidence'},
      {id: 'learn', title: 'Keep the lesson', detail: 'What worked, what to change next time, saved with the run.', owner: 'planner', gate: 'evidence'},
    ],
  },
];

export function templateById(id: TemplateId): Template {
  const t = TEMPLATES.find((x) => x.id === id);
  if (!t) throw new Error(`unknown template ${id}`);
  return t;
}

/** Guess a template from the goal's words; null when nothing matches. */
export function inferTemplate(goal: string): TemplateId | null {
  const g = goal.toLowerCase();
  if (/\b(campaign|audience|post|publish|marketing|newsletter|promo|social)\b/.test(g)) return 'marketing';
  if (/\b(team|agents?|lanes?|roster|handoff|coordinate)\b/.test(g)) return 'team';
  if (/\b(code|coding|bug|fix|feature|branch|pull request|pr|refactor|test)\b/.test(g)) return 'coding';
  return null;
}

export function createRun(
  templateId: TemplateId, goal: string, nowIso: string,
): {run?: WorkflowRun; error?: string} {
  const clean = goal.trim().slice(0, 500);
  if (!clean) return {error: 'Give the run a goal first.'};
  const t = templateById(templateId);
  return {
    run: {
      id: `${templateId}-${nowIso}`,
      templateId,
      goal: clean,
      createdAt: nowIso,
      steps: t.steps.map((s, i) => ({
        defId: s.id,
        status: i === 0 ? 'active' as StepStatus : 'pending' as StepStatus,
        evidence: '',
        approved: false,
      })),
      log: [`Run created (${t.label}): ${clean}`],
    },
  };
}

function clone(run: WorkflowRun): WorkflowRun {
  return {...run, steps: run.steps.map((s) => ({...s})), log: [...run.log]};
}

export function currentStep(run: WorkflowRun): {def: StepDef; step: RunStep} | null {
  const t = templateById(run.templateId);
  const idx = run.steps.findIndex((s) => s.status === 'active' || s.status === 'blocked');
  if (idx < 0) return null;
  return {def: t.steps[idx], step: run.steps[idx]};
}

export function completeStep(
  run: WorkflowRun, opts: {evidence?: string; approved?: boolean},
): {run: WorkflowRun; error?: string} {
  const cur = currentStep(run);
  if (!cur) return {run, error: 'No step is waiting — the run is finished.'};
  const evidence = (opts.evidence ?? '').trim().slice(0, 1000);
  if ((cur.def.gate === 'evidence' || cur.def.gate === 'approval+evidence') && evidence.length < 3) {
    return {run, error: `“${cur.def.title}” needs evidence (what proves it) before it can be marked done.`};
  }
  if ((cur.def.gate === 'approval' || cur.def.gate === 'approval+evidence') && !opts.approved) {
    return {run, error: `“${cur.def.title}” needs your approval tick before it can be marked done.`};
  }
  const next = clone(run);
  const idx = next.steps.findIndex((s) => s.defId === cur.def.id);
  next.steps[idx] = {...next.steps[idx], status: 'done', evidence, approved: !!opts.approved};
  const upcoming = next.steps.find((s) => s.status === 'pending');
  if (upcoming) upcoming.status = 'active';
  next.log.push(`Done: ${cur.def.title}${evidence ? ` — ${evidence}` : ''}`);
  return {run: next};
}

export function blockStep(run: WorkflowRun, reason: string): {run: WorkflowRun; error?: string} {
  const cur = currentStep(run);
  if (!cur) return {run, error: 'No step is waiting — the run is finished.'};
  const clean = reason.trim().slice(0, 500);
  if (!clean) return {run, error: 'Name the blocker so the receipt is honest.'};
  const next = clone(run);
  const idx = next.steps.findIndex((s) => s.defId === cur.def.id);
  next.steps[idx] = {...next.steps[idx], status: 'blocked', evidence: clean};
  next.log.push(`Blocked: ${cur.def.title} — ${clean}`);
  return {run: next};
}

export function unblockStep(run: WorkflowRun): WorkflowRun {
  const next = clone(run);
  const idx = next.steps.findIndex((s) => s.status === 'blocked');
  if (idx >= 0) {
    next.steps[idx] = {...next.steps[idx], status: 'active'};
    next.log.push(`Unblocked: ${templateById(run.templateId).steps[idx].title}`);
  }
  return next;
}

/** Gate steps can never be skipped; plain steps can, with the skip logged. */
export function skipStep(run: WorkflowRun): {run: WorkflowRun; error?: string} {
  const cur = currentStep(run);
  if (!cur) return {run, error: 'No step is waiting — the run is finished.'};
  if (cur.def.gate !== 'none') {
    return {run, error: `“${cur.def.title}” is a gate step (${cur.def.gate}) and cannot be skipped.`};
  }
  const next = clone(run);
  const idx = next.steps.findIndex((s) => s.defId === cur.def.id);
  next.steps[idx] = {...next.steps[idx], status: 'skipped'};
  const upcoming = next.steps.find((s) => s.status === 'pending');
  if (upcoming) upcoming.status = 'active';
  next.log.push(`Skipped: ${cur.def.title}`);
  return {run: next};
}

export function progress(run: WorkflowRun): {done: number; total: number; finished: boolean} {
  const done = run.steps.filter((s) => s.status === 'done').length;
  return {done, total: run.steps.length, finished: !currentStep(run)};
}

export function receiptText(run: WorkflowRun): string {
  const t = templateById(run.templateId);
  const p = progress(run);
  const lines = [
    `WORKFLOW RUN — local only (${t.label})`,
    `Goal: ${run.goal}`,
    `Started: ${run.createdAt} · ${p.done}/${p.total} steps done${p.finished ? ' · finished' : ''}`,
    '',
    ...run.steps.map((s, i) => {
      const def = t.steps[i];
      const mark = s.status === 'done' ? 'x' : s.status === 'blocked' ? '!' : ' ';
      return `- [${mark}] ${def.title} (${def.owner}, gate: ${def.gate}) — ${s.status}` +
        (s.evidence ? `\n  evidence: ${s.evidence}` : '') +
        (s.approved ? '\n  approved: yes' : '');
    }),
    '',
    'Log:',
    ...run.log.map((line) => `- ${line}`),
    '',
    'Honesty: this run planned and tracked steps on this device only.',
    'It wrote no code, messaged no team, posted and sent nothing.',
    'Outward steps were gated on approval + evidence recorded above.',
  ];
  return lines.join('\n');
}

export interface RunStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

const RUN_KEY = 'anf-workflow-studio-run-v1';

export function saveRun(store: RunStore, run: WorkflowRun | null): void {
  if (run) store.setItem(RUN_KEY, JSON.stringify(run));
  else store.removeItem(RUN_KEY);
}

export function loadRun(store: RunStore): WorkflowRun | null {
  try {
    const raw = store.getItem(RUN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkflowRun;
    const t = TEMPLATES.find((x) => x.id === parsed.templateId);
    if (!t || !Array.isArray(parsed.steps) || parsed.steps.length !== t.steps.length) return null;
    if (typeof parsed.goal !== 'string' || !parsed.goal) return null;
    return parsed;
  } catch {
    return null;
  }
}
