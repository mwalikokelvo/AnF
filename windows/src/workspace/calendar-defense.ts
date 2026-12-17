/**
 * Calendar defense — propose-only.
 *
 * Defends time the user says matters (focus, study, prayer, rest) against a
 * calendar that fills up, and works out when to actually leave. It is the
 * deliberate opposite of silent auto-scheduling:
 *
 * - This module NEVER writes to a calendar. It returns proposals.
 * - Fixed and protected events never move. Flexible events may be *proposed*
 *   for moving, with the destination shown, and nothing happens until the
 *   user approves that exact proposal.
 * - Deterministic: same input, same proposals, same ids. No model, no
 *   network, no dependencies. All times are epoch milliseconds, so time
 *   zones and DST are the caller's (already-correct) calendar data, not
 *   arithmetic invented here.
 * - If a block cannot be defended honestly, it says so and names what is in
 *   the way, instead of squeezing it in or quietly dropping it.
 */

export type EventKind = 'fixed' | 'flexible' | 'protected';

export interface DefenseEvent {
  id: string;
  title: string;
  start: number; // epoch ms
  end: number; // epoch ms, exclusive
  kind: EventKind;
  /** Set when this event is the defended block for a habit. */
  habitId?: string;
  /** Flexible events only: never propose moving outside these bounds. */
  earliest?: number;
  latest?: number;
  /** Minutes of travel to get there, if known. Caller supplies; never guessed. */
  travelMinutes?: number;
}

export interface Habit {
  id: string;
  label: string; // e.g. "Study", "Prayer", "Focus"
  minutes: number;
  windowStart: number; // block must start at/after this
  windowEnd: number; // block must end at/before this
  /** Lower runs first when time is scarce. Default 0. */
  priority?: number;
  /** Preferred start, if the user has one; used only to rank equal options. */
  preferredStart?: number;
}

export interface DefenseInput {
  events: DefenseEvent[];
  habits: Habit[];
  /** Bounds flexible events may be proposed into. */
  horizonStart: number;
  horizonEnd: number;
  /** Quiet gap kept around a defended block. Default 0. */
  bufferMinutes?: number;
}

export interface ProposedMove {
  eventId: string;
  title: string;
  fromStart: number;
  fromEnd: number;
  toStart: number;
  toEnd: number;
}

export interface DefenseProposal {
  id: string;
  habitId: string;
  label: string;
  start: number;
  end: number;
  /** Flexible events that would have to move. Empty = fits free time. */
  moves: ProposedMove[];
  /** Earlier proposals this one was planned on top of. */
  dependsOn: string[];
  status: 'proposed';
  requiresApproval: true;
  reason: string;
}

export interface Undefended {
  habitId: string;
  label: string;
  reason: string;
  /** Fixed/protected events occupying the window. */
  blockedBy: string[];
}

export interface DefenseResult {
  proposals: DefenseProposal[];
  alreadyDefended: string[]; // habit ids
  undefended: Undefended[];
}

export interface Conflict {
  aId: string;
  bId: string;
  overlapMinutes: number;
  /** True when a protected block is being invaded. */
  invadesProtected: boolean;
}

export interface LeaveBy {
  eventId: string;
  title: string;
  leaveBy: number;
  /** Events still running at leave-by time. */
  blockers: string[];
  atRisk: boolean;
}

const MIN = 60_000;
const GRID = 5 * MIN;

function checkRange(what: string, start: number, end: number): void {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    throw new Error(`${what}: end must be after start`);
  }
}

function validate(input: DefenseInput): void {
  checkRange('horizon', input.horizonStart, input.horizonEnd);
  const ids = new Set<string>();
  for (const e of input.events) {
    if (!e.id || ids.has(e.id)) throw new Error(`event id missing or duplicated: ${e.id}`);
    ids.add(e.id);
    checkRange(`event ${e.id}`, e.start, e.end);
    if (e.travelMinutes !== undefined && e.travelMinutes < 0) {
      throw new Error(`event ${e.id}: travelMinutes cannot be negative`);
    }
  }
  const habitIds = new Set<string>();
  for (const h of input.habits) {
    if (!h.id || habitIds.has(h.id)) throw new Error(`habit id missing or duplicated: ${h.id}`);
    habitIds.add(h.id);
    checkRange(`habit ${h.id} window`, h.windowStart, h.windowEnd);
    if (!(h.minutes > 0)) throw new Error(`habit ${h.id}: minutes must be positive`);
  }
  if ((input.bufferMinutes ?? 0) < 0) throw new Error('bufferMinutes cannot be negative');
}

const overlaps = (s: number, e: number, o: DefenseEvent, pad = 0): boolean =>
  s < o.end + pad && o.start - pad < e;

/** Candidate starts: window edge, a 5-minute grid, and flush against events. */
function candidates(
  lo: number, hi: number, dur: number, events: DefenseEvent[], pad: number,
): number[] {
  const set = new Set<number>();
  const add = (t: number) => { if (t >= lo && t + dur <= hi) set.add(t); };
  add(lo);
  for (let t = Math.ceil(lo / GRID) * GRID; t + dur <= hi; t += GRID) add(t);
  for (const e of events) { add(e.end + pad); add(e.start - pad - dur); }
  return [...set].sort((a, b) => a - b);
}

/** Where a flexible event could go, closest to where it already is. */
function relocate(
  ev: DefenseEvent, others: DefenseEvent[], input: DefenseInput,
  reserved: { start: number; end: number; pad: number },
): number | null {
  const dur = ev.end - ev.start;
  const lo = Math.max(input.horizonStart, ev.earliest ?? -Infinity);
  const hi = Math.min(input.horizonEnd, ev.latest ?? Infinity);
  if (hi - lo < dur) return null;
  const free = candidates(lo, hi, dur, others, 0).filter((t) =>
    t !== ev.start
    && !overlaps(t, t + dur, { ...ev, start: reserved.start, end: reserved.end }, reserved.pad)
    && others.every((o) => !overlaps(t, t + dur, o)));
  if (!free.length) return null;
  return free.sort((a, b) => Math.abs(a - ev.start) - Math.abs(b - ev.start) || a - b)[0];
}

export function proposeDefense(input: DefenseInput): DefenseResult {
  validate(input);
  const pad = (input.bufferMinutes ?? 0) * MIN;
  // Tentative copy: proposals are planned on top of earlier proposals, the
  // caller's events are never touched.
  let state: DefenseEvent[] = input.events.map((e) => ({ ...e }));
  const result: DefenseResult = { proposals: [], alreadyDefended: [], undefended: [] };
  const habits = [...input.habits].sort(
    (a, b) => (a.priority ?? 0) - (b.priority ?? 0) || a.id.localeCompare(b.id));

  for (const habit of habits) {
    const dur = habit.minutes * MIN;
    const done = state.some((e) => e.kind === 'protected' && e.habitId === habit.id
      && e.start >= habit.windowStart && e.end <= habit.windowEnd && e.end - e.start >= dur);
    if (done) { result.alreadyDefended.push(habit.id); continue; }
    if (habit.windowEnd - habit.windowStart < dur) {
      result.undefended.push({
        habitId: habit.id, label: habit.label, blockedBy: [],
        reason: `window is shorter than the ${habit.minutes} minutes asked for`,
      });
      continue;
    }

    type Option = { start: number; moves: ProposedMove[]; cost: number };
    const options: Option[] = [];
    for (const start of candidates(habit.windowStart, habit.windowEnd, dur, state, pad)) {
      const hit = state.filter((e) => overlaps(start, start + dur, e, pad));
      if (hit.some((e) => e.kind !== 'flexible')) continue; // fixed/protected never move
      const moves: ProposedMove[] = [];
      let trial = state;
      let ok = true;
      for (const ev of hit) {
        const others = trial.filter((e) => e.id !== ev.id && !hit.some((h) => h.id === e.id && !moves.some((m) => m.eventId === e.id)));
        const to = relocate(ev, others, input, { start, end: start + dur, pad });
        if (to === null) { ok = false; break; }
        moves.push({
          eventId: ev.id, title: ev.title, fromStart: ev.start, fromEnd: ev.end,
          toStart: to, toEnd: to + (ev.end - ev.start),
        });
        trial = trial.map((e) => (e.id === ev.id ? { ...e, start: to, end: to + (ev.end - ev.start) } : e));
      }
      if (!ok) continue;
      // Fewest moves first, then least total displacement, then preferred/earliest.
      const displacement = moves.reduce((n, m) => n + Math.abs(m.toStart - m.fromStart), 0);
      options.push({ start, moves, cost: moves.length * 1e15 + displacement });
    }

    if (!options.length) {
      const blockedBy = state
        .filter((e) => e.kind !== 'flexible' && overlaps(habit.windowStart, habit.windowEnd, e))
        .map((e) => e.id);
      result.undefended.push({
        habitId: habit.id, label: habit.label, blockedBy,
        reason: blockedBy.length
          ? 'no room without moving something fixed or protected, which this never does'
          : 'flexible events in the way have nowhere else to go in the horizon',
      });
      continue;
    }

    const pref = habit.preferredStart;
    options.sort((a, b) => a.cost - b.cost
      || (pref === undefined ? a.start - b.start : Math.abs(a.start - pref) - Math.abs(b.start - pref))
      || a.start - b.start);
    const best = options[0];
    const proposal: DefenseProposal = {
      id: `defend:${habit.id}:${best.start}`,
      habitId: habit.id, label: habit.label,
      start: best.start, end: best.start + dur,
      moves: best.moves,
      dependsOn: result.proposals.map((p) => p.id),
      status: 'proposed', requiresApproval: true,
      reason: best.moves.length
        ? `fits if ${best.moves.map((m) => `"${m.title}"`).join(', ')} move${best.moves.length === 1 ? 's' : ''} — your call, nothing has moved`
        : 'fits free time; nothing else has to move',
    };
    result.proposals.push(proposal);
    state = state.map((e) => {
      const m = best.moves.find((x) => x.eventId === e.id);
      return m ? { ...e, start: m.toStart, end: m.toEnd } : e;
    });
    state.push({
      id: proposal.id, title: habit.label, start: proposal.start, end: proposal.end,
      kind: 'protected', habitId: habit.id,
    });
  }
  return result;
}

/** Overlaps already on the calendar, protected invasions flagged. */
export function detectConflicts(events: DefenseEvent[]): Conflict[] {
  const sorted = [...events].sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
  const out: Conflict[] = [];
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length && sorted[j].start < sorted[i].end; j++) {
      const a = sorted[i]; const b = sorted[j];
      out.push({
        aId: a.id, bId: b.id,
        overlapMinutes: (Math.min(a.end, b.end) - b.start) / MIN,
        invadesProtected: (a.kind === 'protected') !== (b.kind === 'protected'),
      });
    }
  }
  return out;
}

/**
 * When to leave, from travel the caller actually knows. Events without
 * travelMinutes are skipped rather than assigned an invented drive.
 */
export function leaveByTimes(
  events: DefenseEvent[], opts: { prepMinutes?: number; bufferMinutes?: number } = {},
): LeaveBy[] {
  const extra = ((opts.prepMinutes ?? 0) + (opts.bufferMinutes ?? 0)) * MIN;
  if (extra < 0) throw new Error('prep/buffer minutes cannot be negative');
  return events
    .filter((e) => e.travelMinutes !== undefined)
    .map((e) => {
      const leaveBy = e.start - e.travelMinutes! * MIN - extra;
      const blockers = events
        .filter((o) => o.id !== e.id && o.start < e.start && o.end > leaveBy)
        .map((o) => o.id);
      return { eventId: e.id, title: e.title, leaveBy, blockers, atRisk: blockers.length > 0 };
    })
    .sort((a, b) => a.leaveBy - b.leaveBy || a.eventId.localeCompare(b.eventId));
}

export interface ApprovedPlan {
  creates: { habitId: string; label: string; start: number; end: number }[];
  moves: ProposedMove[];
  /** Still true: the caller must make the user confirm the actual write. */
  requiresExplicitCalendarWrite: true;
}

/**
 * Turn approved proposals into instructions. Unapproved proposals are simply
 * not in the plan; approving one planned on top of another, without that
 * other, is refused instead of silently producing a clashing calendar.
 */
export function approvedPlan(result: DefenseResult, approvedIds: string[]): ApprovedPlan {
  const approved = new Set(approvedIds);
  const chosen = result.proposals.filter((p) => approved.has(p.id));
  const unknown = approvedIds.filter((id) => !result.proposals.some((p) => p.id === id));
  if (unknown.length) throw new Error(`unknown proposal: ${unknown.join(', ')}`);
  for (const p of chosen) {
    const missing = p.dependsOn.filter((d) => !approved.has(d));
    if (missing.length) {
      throw new Error(`"${p.label}" was planned on top of ${missing.join(', ')}; approve those first or re-plan`);
    }
  }
  return {
    creates: chosen.map((p) => ({ habitId: p.habitId, label: p.label, start: p.start, end: p.end })),
    moves: chosen.flatMap((p) => p.moves),
    requiresExplicitCalendarWrite: true,
  };
}
