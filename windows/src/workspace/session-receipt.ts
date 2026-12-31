// Session receipt core — original, local only.
//
// The honest local equivalent of a live-loop session's paper trail:
// a live transcript surface (interim line shown as it forms, committed
// lines kept), an extractive summary (no model runs), an exportable
// receipt, and a usage meter. The meter counts only time this panel
// was told listening was on, against a weekly budget the user sets
// for themselves. It is not a provider quota, it never blocks local
// use, and nothing here opens a microphone, stores audio or screen
// images, or sends anything anywhere. Transcript lines are only what
// was typed here or handed in as final heard text by the voice path.

export type LineSource = 'typed' | 'voice' | 'action' | 'note';

export interface SessionLine {
  atSec: number; // seconds into the session when committed
  source: LineSource;
  text: string;
}

export interface SessionState {
  startedAt: string; // ISO instant the session began
  lines: SessionLine[];
  interim: string; // live, uncommitted line (never exported as final)
  listeningSec: number; // accumulated listening time this session
  budgetMinWeek: number; // user's own weekly budget, minutes
}

export interface WeekMeter {
  weekKey: string; // ISO week, e.g. 2026-W52
  listeningSec: number;
  sessions: number;
}

export const MAX_LINES = 500;
export const MAX_LINE_CHARS = 2000;
export const DEFAULT_BUDGET_MIN_WEEK = 300; // 5 h — a starting budget, user-editable

export function emptySession(nowIso: string): SessionState {
  return {
    startedAt: nowIso, lines: [], interim: '', listeningSec: 0,
    budgetMinWeek: DEFAULT_BUDGET_MIN_WEEK,
  };
}

/** Live line as it forms. Shown, never kept until committed. */
export function setInterim(s: SessionState, text: string): SessionState {
  return { ...s, interim: text.slice(0, MAX_LINE_CHARS) };
}

/** Commit a final line. Blank lines and overflow are refused, named. */
export function commitLine(
  s: SessionState, source: LineSource, text: string, atSec: number,
): { session: SessionState; error?: string } {
  const clean = text.trim().slice(0, MAX_LINE_CHARS);
  if (!clean) return { session: s, error: 'Nothing to add — the line is empty.' };
  if (s.lines.length >= MAX_LINES) {
    return { session: s, error: `Session is full (${MAX_LINES} lines). Export the receipt, then clear.` };
  }
  const line: SessionLine = {
    atSec: Math.max(0, Math.floor(Number.isFinite(atSec) ? atSec : 0)),
    source, text: clean,
  };
  return { session: { ...s, lines: [...s.lines, line], interim: '' } };
}

export function addListening(s: SessionState, seconds: number): SessionState {
  const add = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return { ...s, listeningSec: s.listeningSec + add };
}

export function setBudget(s: SessionState, minutes: number): SessionState {
  const m = Number.isFinite(minutes) ? Math.round(minutes) : DEFAULT_BUDGET_MIN_WEEK;
  return { ...s, budgetMinWeek: Math.min(10080, Math.max(1, m)) };
}

export function isoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Fold a finished session into the week meter; a new week starts fresh. */
export function foldWeek(meter: WeekMeter | null, s: SessionState, now: Date): WeekMeter {
  const key = isoWeekKey(now);
  const base = meter && meter.weekKey === key
    ? meter : { weekKey: key, listeningSec: 0, sessions: 0 };
  return {
    weekKey: key,
    listeningSec: base.listeningSec + s.listeningSec,
    sessions: base.sessions + 1,
  };
}

export interface MeterView {
  usedMin: number;
  budgetMin: number;
  percent: number; // 0..100+, uncapped so over-budget is visible
  overBudget: boolean;
  label: string;
}

/** The stored meter only counts if it belongs to the current ISO week.
 *  A previous week's meter is never shown or exported as this week's. */
export function currentWeek(meter: WeekMeter | null, now: Date = new Date()): WeekMeter | null {
  return meter && meter.weekKey === isoWeekKey(now) ? meter : null;
}

/** Undated or cross-week session time is unallocated, not guessed. */
export function receiptAllocation(s: SessionState, week: WeekMeter | null, now: Date = new Date()) {
  const start = new Date(s.startedAt);
  const dated = Number.isFinite(start.getTime()) && start.getTime() <= now.getTime() &&
    isoWeekKey(start) === isoWeekKey(now);
  const seconds = Math.max(0, s.listeningSec);
  return {recorded: currentWeek(week, now)?.listeningSec ?? 0,
    allocated: dated ? seconds : 0, unallocated: dated ? 0 : seconds};
}

export function receiptMeterLabel(s: SessionState, week: WeekMeter | null, now: Date = new Date()): string {
  const a = receiptAllocation(s, week, now);
  return meterView(a.recorded + a.allocated, s.budgetMinWeek).label +
    ' Finished sessions count in the week they finish; the recorded total is not verified listening time within that calendar week.' +
    (a.unallocated > 0 ? ' ' + Math.round(a.unallocated / 60 * 10) / 10 +
      ' session min unallocated until Finish (start outside current week or unknown).' : '');
}

export function sessionElapsedSec(s: SessionState, nowMs: number): number {
  const started = Date.parse(s.startedAt);
  const elapsed = Number.isFinite(started) ? Math.max(0, Math.floor((nowMs - started) / 1000)) : 0;
  return Math.max(elapsed, ...s.lines.map(l => l.atSec));
}

export function meterView(weekListeningSec: number, budgetMinWeek: number): MeterView {
  const usedMin = Math.round((weekListeningSec / 60) * 10) / 10;
  const percent = budgetMinWeek > 0
    ? Math.round((usedMin / budgetMinWeek) * 1000) / 10 : 0;
  const overBudget = usedMin > budgetMinWeek;
  return {
    usedMin, budgetMin: budgetMinWeek, percent, overBudget,
    label: `${usedMin} of ${budgetMinWeek} min this week (${percent}%)` +
      (overBudget
        ? ' — over your own budget. Local use is never blocked; raise the budget or rest.'
        : ' — your own local budget, not a provider cap.'),
  };
}

export interface SessionSummary {
  lineCount: number;
  bySource: Record<LineSource, number>;
  actions: string[];
  questions: string[];
  corrections: number;
  firstLine?: string;
  lastLine?: string;
}

/** Extractive only: counts and verbatim lines. No model, no invention. */
export function summarize(s: SessionState): SessionSummary {
  const bySource: Record<LineSource, number> = { typed: 0, voice: 0, action: 0, note: 0 };
  for (const l of s.lines) bySource[l.source] += 1;
  return {
    lineCount: s.lines.length,
    bySource,
    actions: s.lines.filter((l) => l.source === 'action').map((l) => l.text),
    questions: s.lines.filter((l) => l.text.endsWith('?')).map((l) => l.text),
    corrections: s.lines.filter((l) => /^(correction|no,|actually|change|make it)\b/i.test(l.text)).length,
    firstLine: s.lines[0]?.text,
    lastLine: s.lines[s.lines.length - 1]?.text,
  };
}

function clock(atSec: number): string {
  const m = Math.floor(atSec / 60);
  const sec = atSec % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function renderReceipt(
  s: SessionState, week: WeekMeter | null, now: Date = new Date(),
): string {
  const sum = summarize(s);
  const current = currentWeek(week, now);
  const meter = receiptMeterLabel(s, week, now);
  const out: string[] = [
    'SESSION RECEIPT — local only',
    `Started: ${s.startedAt}`,
    `Listening this session: ${Math.round(s.listeningSec / 60 * 10) / 10} min`,
    `Week meter: ${meter}`,
    ...(week && !current
      ? [`(Stored meter was for ${week.weekKey}, a previous week — not counted above; this week starts fresh.)`]
      : []),
    '',
    'Summary (extractive — no model ran, lines below are verbatim):',
    `- ${sum.lineCount} lines (typed ${sum.bySource.typed}, voice ${sum.bySource.voice}, action ${sum.bySource.action}, note ${sum.bySource.note})`,
    `- ${sum.corrections} correction(s), ${sum.questions.length} open question(s)`,
  ];
  if (sum.actions.length) {
    out.push('- Actions recorded:');
    for (const a of sum.actions) out.push(`  - ${a}`);
  }
  if (sum.questions.length) {
    out.push('- Questions asked:');
    for (const q of sum.questions) out.push(`  - ${q}`);
  }
  out.push('', 'Transcript (committed lines only; interim lines are never kept):');
  if (!s.lines.length) out.push('(no lines yet)');
  for (const l of s.lines) out.push(`[${clock(l.atSec)}] (${l.source}) ${l.text}`);
  out.push(
    '',
    'Honesty: this panel opened no microphone, stored no audio or screen',
    'images, and sent nothing anywhere. The meter counts only listening',
    'time it was told about, against a budget you set; it is not a',
    'provider quota and never blocks local use. Delete the session in',
    'the panel to remove this transcript from this device.',
  );
  return out.join('\n');
}

// --- local persistence (this device only) ---

export interface ReceiptStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export const SESSION_KEY = 'anf.session-receipt.v1';
export const WEEK_KEY = 'anf.session-receipt.week.v1';

/**
 * Persist committed state only. The interim (unsubmitted) line is never
 * serialized, so an unrelated save — e.g. editing the weekly budget —
 * cannot persist a raw draft the user never added. Returns true only
 * when the write read back identical; throws propagate to the caller.
 */
export function saveSession(store: ReceiptStore, s: SessionState): boolean {
  const raw = JSON.stringify({ ...s, interim: '' });
  store.setItem(SESSION_KEY, raw);
  return store.getItem(SESSION_KEY) === raw;
}

export function loadSession(store: ReceiptStore, nowIso: string): SessionState {
  try {
    const raw = store.getItem(SESSION_KEY);
    if (!raw) return emptySession(nowIso);
    const p = JSON.parse(raw) as Partial<SessionState>;
    const base = emptySession(typeof p.startedAt === 'string' ? p.startedAt : nowIso);
    return {
      ...base,
      lines: Array.isArray(p.lines)
        ? p.lines.filter((l): l is SessionLine =>
            !!l && typeof l.text === 'string' && typeof l.atSec === 'number')
            .slice(0, MAX_LINES)
        : [],
      listeningSec: typeof p.listeningSec === 'number' && p.listeningSec >= 0
        ? Math.floor(p.listeningSec) : 0,
      budgetMinWeek: typeof p.budgetMinWeek === 'number'
        ? setBudget(base, p.budgetMinWeek).budgetMinWeek
        : DEFAULT_BUDGET_MIN_WEEK,
    };
  } catch { return emptySession(nowIso); }
}

/** Returns true only when the week meter read back identical. */
export function saveWeek(store: ReceiptStore, w: WeekMeter): boolean {
  const raw = JSON.stringify(w);
  store.setItem(WEEK_KEY, raw);
  return store.getItem(WEEK_KEY) === raw;
}

export function loadWeek(store: ReceiptStore): WeekMeter | null {
  try {
    const raw = store.getItem(WEEK_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<WeekMeter>;
    if (typeof p.weekKey !== 'string') return null;
    return {
      weekKey: p.weekKey,
      listeningSec: typeof p.listeningSec === 'number' ? Math.max(0, Math.floor(p.listeningSec)) : 0,
      sessions: typeof p.sessions === 'number' ? Math.max(0, Math.floor(p.sessions)) : 0,
    };
  } catch { return null; }
}

/** Returns true only when the stored transcript is verifiably gone. */
export function deleteSession(store: ReceiptStore): boolean {
  store.removeItem(SESSION_KEY);
  return store.getItem(SESSION_KEY) == null;
}
