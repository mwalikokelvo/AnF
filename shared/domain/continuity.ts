// Continuity desk core — original, local only.
//
// Three adopted patterns, made functioning on-device:
// 1. Session handoff note written at close-of-work: done / half-done /
//    failed-and-why / next 3 steps / files to read first / open owner
//    questions. A fresh session resumes from the note and stops at the
//    owner questions instead of guessing them.
// 2. Quota-aware resume: when reported usage crosses a threshold the
//    user sets, a summary+progress snapshot is written BEFORE stopping,
//    and resume is one action in the same place. Usage here is what the
//    user (or a worker) reports — this is not a provider quota meter and
//    it never blocks local use.
// 3. Manager/worker brief chain: a local dispatcher queues briefs for a
//    roster of workers, issues one brief at a time (on a clock when a
//    due time is set), and requires a report-back before the next brief
//    is issued. Briefs are recorded locally; sending them to outside
//    agents is NOT wired here and is labelled as such in the panel.
//
// Nothing in this module opens the network, a microphone, or a file.

export interface HandoffFields {
  done: string[];
  halfDone: string[];
  /** Each failure carries its reason — the field that stops retries. */
  failed: { what: string; why: string }[];
  /** Capped at 3 in the note; extras are named, never silently dropped. */
  nextSteps: string[];
  filesFirst: string[];
  /** Owner-owned: a resuming session asks these, never guesses. */
  ownerQuestions: string[];
}

export const emptyHandoff = (): HandoffFields => ({
  done: [], halfDone: [], failed: [], nextSteps: [],
  filesFirst: [], ownerQuestions: [],
});

const oneLine = (x: string): string => x.replace(/\s+/g, ' ').trim();

const cleanList = (xs: unknown, cap = 50): string[] =>
  (Array.isArray(xs) ? xs : [])
    .filter((x): x is string => typeof x === 'string')
    .map((x) => oneLine(x).slice(0, 500))
    .filter(Boolean)
    .slice(0, cap);

/** Coerce untrusted stored JSON into safe handoff fields. */
export function sanitizeHandoff(raw: unknown): HandoffFields {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const failed = (Array.isArray(r.failed) ? r.failed : [])
    .filter((f): f is { what: string; why?: unknown } =>
      !!f && typeof f === 'object' && typeof (f as { what?: unknown }).what === 'string')
    .map((f) => ({
      what: oneLine(f.what).slice(0, 500),
      why: typeof f.why === 'string' ? oneLine(f.why).slice(0, 500) : '',
    }))
    .filter((f) => f.what)
    .slice(0, 50);
  return {
    done: cleanList(r.done),
    halfDone: cleanList(r.halfDone),
    failed,
    nextSteps: cleanList(r.nextSteps, 12),
    filesFirst: cleanList(r.filesFirst),
    ownerQuestions: cleanList(r.ownerQuestions),
  };
}

/** What is missing before this note can carry a fresh session. */
export function validateHandoff(f: HandoffFields): string[] {
  const missing: string[] = [];
  if (!f.done.length && !f.halfDone.length)
    missing.push('nothing recorded as done or half-done');
  for (const x of f.failed)
    if (!x.why) missing.push(`failure "${x.what}" has no why — the next session will retry it`);
  if (!f.nextSteps.length) missing.push('no next steps');
  else if (f.nextSteps.length < 3)
    missing.push(`next steps should be 3, has ${f.nextSteps.length}`);
  if (f.nextSteps.length > 3)
    missing.push(`next steps must be 3, not ${f.nextSteps.length} — extras stay listed below the note`);
  if (!f.filesFirst.length) missing.push('no files to read first');
  return missing;
}

const section = (title: string, lines: string[]): string =>
  `## ${title}\n${lines.length ? lines.map((l) => `- ${l}`).join('\n') : '- (none recorded)'}`;

/** The handoff note, NOTES.md-shaped, written at close-of-work. */
export function buildHandoffNote(f: HandoffFields, atIso: string): string {
  const next = f.nextSteps.slice(0, 3);
  const extra = f.nextSteps.slice(3);
  const parts = [
    `# Session handoff — ${atIso}`,
    '',
    'Read this first. Finish the half-done work, then the next steps.',
    'Open owner questions are the owner\'s to answer: ask, do not guess.',
    '',
    section('Done', f.done),
    '',
    section('Half done', f.halfDone),
    '',
    section('Failed and why', f.failed.map((x) => `${x.what} — why: ${x.why || '(not recorded)'}`)),
    '',
    section('Next 3 steps', next.map((s, i) => `${i + 1}. ${s}`)),
  ];
  if (extra.length) parts.push('', section('Further steps (beyond the next 3)', extra));
  parts.push(
    '',
    section('Files to read first', f.filesFirst),
    '',
    section('Open owner questions — ask, do not guess', f.ownerQuestions),
    '',
  );
  return parts.join('\n');
}

/** Parse a note built by buildHandoffNote back into fields. */
export function parseHandoffNote(md: string): HandoffFields {
  const out = emptyHandoff();
  let current: keyof HandoffFields | 'extra' | null = null;
  for (const rawLine of String(md ?? '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('## ')) {
      const title = line.slice(3).toLowerCase();
      current =
        title.startsWith('done') ? 'done' :
        title.startsWith('half') ? 'halfDone' :
        title.startsWith('failed') ? 'failed' :
        title.startsWith('next') ? 'nextSteps' :
        title.startsWith('further') ? 'extra' :
        title.startsWith('files') ? 'filesFirst' :
        title.startsWith('open owner') ? 'ownerQuestions' : null;
      continue;
    }
    if (!current || !line.startsWith('- ')) continue;
    const item = line.slice(2).trim();
    if (!item || item === '(none recorded)') continue;
    if (current === 'failed') {
      const m = item.split(/\s+—\s+why:\s*/);
      out.failed.push({ what: m[0].trim(),
        why: m.slice(1).join(' — why: ').replace('(not recorded)', '').trim() });
    } else if (current === 'nextSteps' || current === 'extra') {
      out.nextSteps.push(item.replace(/^\d+\.\s*/, ''));
    } else {
      out[current].push(item);
    }
  }
  return sanitizeHandoff(out);
}

export interface ResumePlan {
  readFirst: string[];
  /** Half-done first, then the next steps — the work to pick up. */
  doNow: string[];
  /** Questions only the owner answers; work stops here, not guesses. */
  askOwner: string[];
  doNotRetry: { what: string; why: string }[];
  /** True when owner questions exist: resume must ask before deciding. */
  stopsAtOwnerQuestions: boolean;
  summary: string;
}

export function resumePlan(f: HandoffFields): ResumePlan {
  const doNow = [...f.halfDone, ...f.nextSteps.slice(0, 3)];
  return {
    readFirst: f.filesFirst,
    doNow,
    askOwner: f.ownerQuestions,
    doNotRetry: f.failed,
    stopsAtOwnerQuestions: f.ownerQuestions.length > 0,
    summary:
      `Resume: read ${f.filesFirst.length} file(s) first, pick up ` +
      `${f.halfDone.length} half-done item(s) and ${Math.min(3, f.nextSteps.length)} next step(s)` +
      (f.ownerQuestions.length
        ? `, and ask the owner ${f.ownerQuestions.length} open question(s) instead of guessing.`
        : '. No open owner questions.'),
  };
}

// --- Quota-aware resume -------------------------------------------------

export interface QuotaSnapshot {
  atIso: string;
  usagePct: number;
  fields: HandoffFields;
  note: string;
}

export interface QuotaState {
  /** Reported usage, 0–100. Reported, not measured from a provider. */
  usagePct: number;
  /** Snapshot-and-pause threshold the user sets, 1–100. */
  thresholdPct: number;
  paused: boolean;
  snapshot: QuotaSnapshot | null;
}

export const emptyQuota = (): QuotaState => ({
  usagePct: 0, thresholdPct: 90, paused: false, snapshot: null,
});

const pct = (n: unknown, fallback: number): number =>
  typeof n === 'number' && Number.isFinite(n)
    ? Math.min(100, Math.max(0, Math.round(n))) : fallback;

export function sanitizeQuota(raw: unknown): QuotaState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const snap = r.snapshot as Record<string, unknown> | null;
  return {
    usagePct: pct(r.usagePct, 0),
    thresholdPct: Math.max(1, pct(r.thresholdPct, 90)),
    paused: r.paused === true && !!snap,
    snapshot: snap && typeof snap === 'object'
      ? {
          atIso: typeof snap.atIso === 'string' ? snap.atIso : '',
          usagePct: pct(snap.usagePct, 0),
          fields: sanitizeHandoff(snap.fields),
          note: typeof snap.note === 'string' ? snap.note.slice(0, 20000) : '',
        }
      : null,
  };
}

/**
 * Report usage. Crossing the threshold writes the summary+progress
 * snapshot immediately — before any stop — and pauses. Reporting again
 * while paused never overwrites the first snapshot.
 */
export function reportUsage(
  q: QuotaState, usagePct: number, fields: HandoffFields, atIso: string,
): { state: QuotaState; action: 'ok' | 'snapshot-written' | 'already-paused' } {
  const usage = pct(usagePct, q.usagePct);
  if (q.paused && q.snapshot)
    return { state: { ...q, usagePct: usage }, action: 'already-paused' };
  if (usage >= q.thresholdPct) {
    const clean = sanitizeHandoff(fields);
    return {
      state: {
        ...q, usagePct: usage, paused: true,
        snapshot: { atIso, usagePct: usage, fields: clean, note: buildHandoffNote(clean, atIso) },
      },
      action: 'snapshot-written',
    };
  }
  return { state: { ...q, usagePct: usage, paused: false }, action: 'ok' };
}

/** One-action resume from the snapshot. No re-explanation needed. */
export function resumeFromQuota(
  q: QuotaState,
): { state: QuotaState; plan: ResumePlan | null; error?: string } {
  if (!q.snapshot)
    return { state: q, plan: null, error: 'No quota snapshot to resume from.' };
  if (!q.paused)
    return { state: q, plan: null,
      error: 'Already resumed — the snapshot is kept for reference and will not overwrite newer progress.' };
  return {
    state: { ...q, paused: false },
    plan: resumePlan(q.snapshot.fields),
  };
}

// --- Manager / worker brief chain ---------------------------------------

export interface Worker { id: string; name: string; role: string }
export type BriefStatus = 'queued' | 'issued' | 'reported';
export interface Brief {
  id: string;
  workerId: string;
  title: string;
  detail: string;
  /** ISO due time, or null for issue-when-ready. */
  dueAt: string | null;
  status: BriefStatus;
  issuedAt: string | null;
  report: string;
  reportedAt: string | null;
}
export interface ChainState {
  workers: Worker[];
  briefs: Brief[];
  /** Append-only chain log: brief issued, report back, next brief. */
  log: string[];
}

export const emptyChain = (): ChainState => ({ workers: [], briefs: [], log: [] });
export const MAX_WORKERS = 30;
export const MAX_BRIEFS = 100;

export function sanitizeChain(raw: unknown): ChainState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const workers = (Array.isArray(r.workers) ? r.workers : [])
    .filter((w): w is Worker => !!w && typeof w === 'object' &&
      typeof (w as Worker).id === 'string' && typeof (w as Worker).name === 'string')
    .map((w) => ({ id: w.id.slice(0, 80), name: oneLine(w.name).slice(0, 80),
      role: typeof w.role === 'string' ? oneLine(w.role).slice(0, 120) : '' }))
    .filter((w) => w.name)
    // Duplicate stored ids would issue/report two briefs as one.
    .filter((w, i, all) => all.findIndex((x) => x.id === w.id) === i)
    .slice(0, MAX_WORKERS);
  const ids = new Set(workers.map((w) => w.id));
  const briefs = (Array.isArray(r.briefs) ? r.briefs : [])
    .filter((b): b is Brief => !!b && typeof b === 'object' &&
      typeof (b as Brief).id === 'string' && typeof (b as Brief).title === 'string' &&
      ids.has((b as Brief).workerId))
    .map((b) => ({
      id: b.id.slice(0, 80), workerId: b.workerId,
      title: oneLine(b.title).slice(0, 200),
      detail: typeof b.detail === 'string' ? b.detail.trim().slice(0, 1000) : '',
      dueAt: typeof b.dueAt === 'string' && !Number.isNaN(Date.parse(b.dueAt)) ? b.dueAt : null,
      status: (['queued', 'issued', 'reported'] as const).includes(b.status) ? b.status : 'queued',
      issuedAt: typeof b.issuedAt === 'string' ? b.issuedAt : null,
      report: typeof b.report === 'string' ? b.report.slice(0, 2000) : '',
      reportedAt: typeof b.reportedAt === 'string' ? b.reportedAt : null,
    }))
    .filter((b) => b.title)
    .filter((b, i, all) => all.findIndex((x) => x.id === b.id) === i)
    .slice(0, MAX_BRIEFS);
  // Chain invariant on reload: at most one brief out awaiting report.
  // Extra stored 'issued' briefs return to the queue, never vanish.
  let issuedSeen = false;
  for (const b of briefs) {
    if (b.status !== 'issued') continue;
    if (issuedSeen) { b.status = 'queued'; b.issuedAt = null; }
    issuedSeen = true;
  }
  return { workers, briefs, log: cleanList(r.log, 100000).slice(-200).map((l) => l.slice(0, 500)) };
}

let seq = 0;
const nextId = (prefix: string, nowIso: string, taken: Set<string>): string => {
  let id = `${prefix}-${Date.parse(nowIso) || 0}-${++seq}`;
  while (taken.has(id)) id = `${prefix}-${Date.parse(nowIso) || 0}-${++seq}`;
  return id;
};

export function addWorker(
  s: ChainState, name: string, role: string, nowIso: string,
): { state: ChainState; error?: string } {
  const clean = name.trim().slice(0, 80);
  if (!clean) return { state: s, error: 'Name the worker first.' };
  if (s.workers.some((w) => w.name.toLowerCase() === clean.toLowerCase()))
    return { state: s, error: `Worker "${clean}" is already on the roster.` };
  if (s.workers.length >= MAX_WORKERS)
    return { state: s, error: `Roster is full (${MAX_WORKERS} workers).` };
  const worker = { id: nextId('worker', nowIso, new Set(s.workers.map((w) => w.id))), name: clean, role: role.trim().slice(0, 120) };
  return { state: { ...s, workers: [...s.workers, worker],
    log: [...s.log, `${nowIso} roster: ${clean}${worker.role ? ` (${worker.role})` : ''} added`] } };
}

export function queueBrief(
  s: ChainState, workerId: string, title: string, detail: string,
  dueAt: string | null, nowIso: string,
): { state: ChainState; error?: string } {
  const worker = s.workers.find((w) => w.id === workerId);
  if (!worker) return { state: s, error: 'Pick a worker from the roster first.' };
  const clean = title.trim().slice(0, 200);
  if (!clean) return { state: s, error: 'Give the brief a title.' };
  if (dueAt && Number.isNaN(Date.parse(dueAt)))
    return { state: s, error: 'That due time is not a readable date/time.' };
  if (s.briefs.length >= MAX_BRIEFS)
    return { state: s, error: `Chain is full (${MAX_BRIEFS} briefs). Clear reported briefs first — nothing is silently dropped.` };
  const brief: Brief = {
    id: nextId('brief', nowIso, new Set(s.briefs.map((b) => b.id))), workerId, title: clean,
    detail: detail.trim().slice(0, 1000), dueAt,
    status: 'queued', issuedAt: null, report: '', reportedAt: null,
  };
  return { state: { ...s, briefs: [...s.briefs, brief],
    log: [...s.log, `${nowIso} queued for ${worker.name}: ${clean}` +
      (dueAt ? ` (due ${dueAt})` : '')] } };
}

/** The brief currently out with a worker, awaiting its report-back. */
export const awaitingReport = (s: ChainState): Brief | null =>
  s.briefs.find((b) => b.status === 'issued') ?? null;

/** Queued briefs whose clock time has arrived (or that have no clock). */
export function dueBriefs(s: ChainState, nowIso: string): Brief[] {
  const now = Date.parse(nowIso);
  return s.briefs.filter((b) => b.status === 'queued' &&
    (!b.dueAt || Date.parse(b.dueAt) <= now));
}

/**
 * Issue the next brief. The chain gate: while a brief is out awaiting
 * its report-back, no next brief is issued — the stall is named, with
 * the worker who owes the report.
 */
export function issueNextBrief(
  s: ChainState, nowIso: string,
): { state: ChainState; issued: Brief | null; error?: string } {
  const waiting = awaitingReport(s);
  if (waiting) {
    const worker = s.workers.find((w) => w.id === waiting.workerId);
    return { state: s, issued: null,
      error: `Chain stalled: "${waiting.title}" is with ${worker?.name ?? 'a worker'} ` +
        'and no report has come back. The next brief waits for that report.' };
  }
  const due = dueBriefs(s, nowIso);
  if (!due.length) {
    const queued = s.briefs.filter((b) => b.status === 'queued');
    return { state: s, issued: null, error: queued.length
      ? `Nothing due yet — ${queued.length} brief(s) queued for their clock time.`
      : 'No briefs queued.' };
  }
  const brief = due[0];
  const worker = s.workers.find((w) => w.id === brief.workerId);
  const issued: Brief = { ...brief, status: 'issued', issuedAt: nowIso };
  return {
    state: { ...s,
      briefs: s.briefs.map((b) => (b.id === brief.id ? issued : b)),
      log: [...s.log, `${nowIso} brief issued to ${worker?.name ?? 'worker'}: ${brief.title}`] },
    issued,
  };
}

/** Report-back closes the issued brief and unblocks the next one. */
export function reportBack(
  s: ChainState, briefId: string, report: string, nowIso: string,
): { state: ChainState; error?: string } {
  const brief = s.briefs.find((b) => b.id === briefId);
  if (!brief) return { state: s, error: 'That brief is not in the chain.' };
  if (brief.status !== 'issued')
    return { state: s, error: `"${brief.title}" is ${brief.status}, not awaiting a report.` };
  const clean = report.trim().slice(0, 2000);
  if (!clean) return { state: s, error: 'Write the report-back first — an empty report does not close a brief.' };
  const worker = s.workers.find((w) => w.id === brief.workerId);
  return { state: { ...s,
    briefs: s.briefs.map((b) => b.id === briefId
      ? { ...b, status: 'reported' as const, report: clean, reportedAt: nowIso } : b),
    log: [...s.log, `${nowIso} report back from ${worker?.name ?? 'worker'}: ${brief.title} — ${clean.slice(0, 200)}`] } };
}

export function chainSummary(s: ChainState): string {
  const q = s.briefs.filter((b) => b.status === 'queued').length;
  const i = s.briefs.filter((b) => b.status === 'issued').length;
  const r = s.briefs.filter((b) => b.status === 'reported').length;
  return `${s.workers.length} worker(s) · ${q} queued · ${i} awaiting report · ${r} reported back.`;
}

/** Clear reported briefs (explicit, user-chosen) to free chain space. */
export function clearReported(s: ChainState, nowIso: string): ChainState {
  const kept = s.briefs.filter((b) => b.status !== 'reported');
  const cleared = s.briefs.length - kept.length;
  if (!cleared) return s;
  return { ...s, briefs: kept,
    log: [...s.log, `${nowIso} cleared ${cleared} reported brief(s) at the owner's request`] };
}

/**
 * Issue a clock brief whose due time has arrived (including overdue
 * ones after a report-back or an app reopen). Manual briefs with no
 * clock are never auto-issued; the chain gate still applies.
 */
export function issueDueClockBrief(
  s: ChainState, nowIso: string,
): { state: ChainState; issued: Brief | null } {
  if (awaitingReport(s)) return { state: s, issued: null };
  const now = Date.parse(nowIso);
  const brief = s.briefs.find((b) => b.status === 'queued' && b.dueAt &&
    Date.parse(b.dueAt) <= now);
  if (!brief) return { state: s, issued: null };
  const worker = s.workers.find((w) => w.id === brief.workerId);
  const issued: Brief = { ...brief, status: 'issued', issuedAt: nowIso };
  return {
    state: { ...s,
      briefs: s.briefs.map((b) => (b.id === brief.id ? issued : b)),
      log: [...s.log, `${nowIso} clock brief issued to ${worker?.name ?? 'worker'}: ${brief.title}`] },
    issued,
  };
}
