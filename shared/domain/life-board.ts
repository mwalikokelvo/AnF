// Life Board — a year steered by a daily board, not by resolutions.
// Pure local-data logic: vision, habits, today's tasks by part of day,
// year goals, an energy reading, a balance wheel computed from real
// checks, year-in-numbers totals, and a journal. Nothing here invents
// numbers: every stat is computed from what the user actually entered
// and checked off on this device. Empty board = honest empty states.

export const LIFE_AREAS = [
  'Health', 'Mind', 'Work', 'Money', 'People', 'Faith', 'Creative', 'Home',
] as const;
export type LifeArea = (typeof LIFE_AREAS)[number];
export type DaySlot = 'morning' | 'afternoon' | 'evening';
export const DAY_SLOTS: DaySlot[] = ['morning', 'afternoon', 'evening'];

export interface LifeHabit { id: string; label: string; area: LifeArea; created: string }
export interface LifeTask {
  id: string; text: string; slot: DaySlot; area: LifeArea;
  date: string; done: boolean;
}
export interface LifeGoal {
  id: string; text: string; area: LifeArea;
  target: number; progress: number; year: number;
}
export interface LifeBoardState {
  vision: string;
  habits: LifeHabit[];
  /** date (yyyy-mm-dd) -> habitId -> checked */
  checks: Record<string, Record<string, boolean>>;
  tasks: LifeTask[];
  goals: LifeGoal[];
  /** date -> 0..100 */
  energy: Record<string, number>;
  /** date -> entry text */
  journal: Record<string, string>;
}

export const emptyLifeBoard = (): LifeBoardState => ({
  vision: '', habits: [], checks: {}, tasks: [], goals: [],
  energy: {}, journal: {},
});

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const isDateKey = (v: unknown): v is string => {
  if (typeof v !== 'string' || !DATE_RE.test(v)) return false;
  const d = new Date(v + 'T12:00:00');
  return !Number.isNaN(d.getTime()) && dateKey(d) === v;
};

export function dateKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function addDays(key: string, days: number): string {
  const d = new Date(key + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return dateKey(d);
}
/** Monday of the week containing key. */
export function weekStart(key: string): string {
  const d = new Date(key + 'T12:00:00');
  const shift = (d.getDay() + 6) % 7;
  return addDays(key, -shift);
}
export const weekKeys = (key: string): string[] =>
  Array.from({ length: 7 }, (_, i) => addDays(weekStart(key), i));

const area = (v: unknown): LifeArea =>
  (LIFE_AREAS as readonly string[]).includes(v as string)
    ? (v as LifeArea) : 'Home';
const slot = (v: unknown): DaySlot =>
  DAY_SLOTS.includes(v as DaySlot) ? (v as DaySlot) : 'morning';
const text = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.slice(0, max) : '';
const num = (v: unknown, lo: number, hi: number): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : lo;
  return Math.min(hi, Math.max(lo, n));
};

/** Parse stored JSON defensively; anything malformed drops, never throws. */
export function parseLifeBoard(raw: string | null): LifeBoardState {
  const s = emptyLifeBoard();
  if (!raw) return s;
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return s; }
  if (!v || typeof v !== 'object') return s;
  const o = v as Record<string, unknown>;
  s.vision = text(o.vision, 280);
  if (Array.isArray(o.habits)) {
    s.habits = o.habits.slice(0, 60).flatMap((h) => {
      if (!h || typeof h !== 'object') return [];
      const r = h as Record<string, unknown>;
      const label = text(r.label, 80).trim();
      if (!label || typeof r.id !== 'string' || !r.id) return [];
      return [{ id: r.id.slice(0, 64), label, area: area(r.area),
        created: isDateKey(r.created) ? r.created : '1970-01-01' }];
    });
  }
  if (o.checks && typeof o.checks === 'object') {
    for (const [day, row] of Object.entries(o.checks as object)) {
      if (!isDateKey(day) || !row || typeof row !== 'object') continue;
      const clean: Record<string, boolean> = {};
      for (const [id, on] of Object.entries(row as object))
        if (on === true) clean[id.slice(0, 64)] = true;
      if (Object.keys(clean).length) s.checks[day] = clean;
    }
  }
  if (Array.isArray(o.tasks)) {
    s.tasks = o.tasks.slice(0, 2000).flatMap((t) => {
      if (!t || typeof t !== 'object') return [];
      const r = t as Record<string, unknown>;
      const label = text(r.text, 160).trim();
      if (!label || typeof r.id !== 'string' || !r.id || !isDateKey(r.date))
        return [];
      return [{
        id: r.id.slice(0, 64), text: label, slot: slot(r.slot),
        area: area(r.area), date: r.date, done: r.done === true,
      }];
    });
  }
  if (Array.isArray(o.goals)) {
    s.goals = o.goals.slice(0, 100).flatMap((g) => {
      if (!g || typeof g !== 'object') return [];
      const r = g as Record<string, unknown>;
      const label = text(r.text, 160).trim();
      if (!label || typeof r.id !== 'string' || !r.id) return [];
      const target = Math.max(1, num(r.target, 1, 1e9));
      return [{
        id: r.id.slice(0, 64), text: label, area: area(r.area),
        target, progress: num(r.progress, 0, target),
        year: typeof r.year === 'number' && r.year >= 1970 && r.year <= 9999
          ? Math.floor(r.year) : new Date().getFullYear(),
      }];
    });
  }
  if (o.energy && typeof o.energy === 'object') {
    for (const [day, val] of Object.entries(o.energy as object))
      if (isDateKey(day) && typeof val === 'number' && Number.isFinite(val))
        s.energy[day] = Math.round(num(val, 0, 100));
  }
  if (o.journal && typeof o.journal === 'object') {
    for (const [day, val] of Object.entries(o.journal as object)) {
      const entry = text(val, 8000).trim();
      if (isDateKey(day) && entry) s.journal[day] = entry;
    }
  }
  const dedupe = <T extends { id: string }>(xs: T[]): T[] => {
    const seen = new Set<string>();
    return xs.filter((x) => !seen.has(x.id) && seen.add(x.id));
  };
  s.habits = dedupe(s.habits); s.tasks = dedupe(s.tasks);
  s.goals = dedupe(s.goals);
  return s;
}

export const serializeLifeBoard = (s: LifeBoardState): string =>
  JSON.stringify(s);

// ---- mutations (return new state pieces via in-place edits by caller) ----

export function toggleCheck(s: LifeBoardState, day: string, habitId: string): boolean {
  const row = (s.checks[day] ??= {});
  if (row[habitId]) { delete row[habitId]; if (!Object.keys(row).length) delete s.checks[day]; return false; }
  row[habitId] = true;
  return true;
}
export const checkedOn = (s: LifeBoardState, day: string, habitId: string): boolean =>
  s.checks[day]?.[habitId] === true;

// ---- computed stats: only from entered data ----

export interface TodayStats {
  habitsDone: number; habitsTotal: number;
  tasksDone: number; tasksTotal: number; openTasks: number;
}
export function todayStats(s: LifeBoardState, day: string): TodayStats {
  const tasks = s.tasks.filter((t) => t.date === day);
  return {
    habitsDone: s.habits.filter((h) => checkedOn(s, day, h.id)).length,
    habitsTotal: s.habits.length,
    tasksDone: tasks.filter((t) => t.done).length,
    tasksTotal: tasks.length,
    openTasks: s.tasks.filter((t) => !t.done && t.date <= day).length,
  };
}

/** Per-habit checked days this week (0..7), and the week's overall rate. */
export function weekHabitCounts(s: LifeBoardState, day: string): Map<string, number> {
  const keys = weekKeys(day);
  const out = new Map<string, number>();
  for (const h of s.habits)
    out.set(h.id, keys.filter((k) =>
      k <= day && k >= h.created && checkedOn(s, k, h.id)).length);
  return out;
}
export function weekRate(s: LifeBoardState, day: string): number | null {
  if (!s.habits.length) return null;
  // Denominator: habit-days elapsed this week up to today and since the
  // habit was created, so Monday morning and a brand-new habit are not
  // scored against days that had not happened / did not exist.
  let done = 0, possible = 0;
  for (const h of s.habits) {
    for (const k of weekKeys(day)) {
      if (k > day || k < h.created) continue;
      possible++;
      if (checkedOn(s, k, h.id)) done++;
    }
  }
  return possible ? Math.round((done / possible) * 100) : null;
}

export interface EnergyStats {
  today: number | null; weekAverage: number | null;
  bestDay: string | null; yearAverage: number | null; goodDays: number;
}
export function energyStats(s: LifeBoardState, day: string): EnergyStats {
  const year = day.slice(0, 4);
  const yearVals = Object.entries(s.energy)
    .filter(([k]) => k.startsWith(year) && k <= day).map(([, v]) => v);
  const weekVals = weekKeys(day)
    .filter((k) => k <= day && k in s.energy).map((k) => s.energy[k]);
  let bestDay: string | null = null, best = -1;
  for (const k of weekKeys(day))
    if (k <= day && k in s.energy && s.energy[k] > best) { best = s.energy[k]; bestDay = k; }
  const avg = (xs: number[]) =>
    xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
  return {
    today: day in s.energy ? s.energy[day] : null,
    weekAverage: avg(weekVals),
    bestDay,
    yearAverage: avg(yearVals),
    goodDays: yearVals.filter((v) => v >= 70).length,
  };
}

/** Plain-language reading of today's energy, original wording. */
export function energyLine(value: number): string {
  if (value >= 85) return 'Full tank. Spend it on the hard thing.';
  if (value >= 65) return 'Steady. A few good things, done well.';
  if (value >= 45) return 'Half tank. Pick one thing that matters.';
  if (value >= 25) return 'Low. Small steps and rest count today.';
  return 'Running on fumes. Rest is the task.';
}

export interface AreaBalance { area: LifeArea; percent: number | null; basis: string }
/**
 * Balance per area, computed — never decorative. Basis, in order:
 * goal progress in that area this year; else habit checks in that area
 * over the last 28 days; else null (shown as "no data yet").
 */
export function areaBalance(s: LifeBoardState, day: string): AreaBalance[] {
  const since = addDays(day, -27);
  return LIFE_AREAS.map((a) => {
    const goals = s.goals.filter((g) => g.area === a && g.year === Number(day.slice(0, 4)));
    if (goals.length) {
      const pct = Math.round(
        goals.reduce((sum, g) => sum + g.progress / g.target, 0) /
        goals.length * 100);
      return { area: a, percent: pct, basis: `${goals.length} goal${goals.length === 1 ? '' : 's'}` };
    }
    const habits = s.habits.filter((h) => h.area === a);
    if (habits.length) {
      let done = 0, possible = 0;
      for (const h of habits) {
        for (let i = 0; i < 28; i++) {
          const k = addDays(since, i);
          if (k > day || k < h.created) continue;
          possible++;
          if (checkedOn(s, k, h.id)) done++;
        }
      }
      return {
        area: a,
        percent: possible ? Math.round(done / possible * 100) : null,
        basis: `${habits.length} habit${habits.length === 1 ? '' : 's'}, 28 days`,
      };
    }
    return { area: a, percent: null, basis: 'no data yet' };
  });
}

export interface YearNumbers {
  tasksDone: number; goalsReached: number; habitChecks: number;
  journalDays: number; goodEnergyDays: number; bestHabit: string | null;
}
export function yearNumbers(s: LifeBoardState, day: string): YearNumbers {
  const year = day.slice(0, 4);
  const inYear = (k: string) => k.startsWith(year);
  let habitChecks = 0;
  const perHabit = new Map<string, number>();
  for (const [k, row] of Object.entries(s.checks)) {
    if (!inYear(k) || k > day) continue;
    for (const id of Object.keys(row)) {
      if (!s.habits.some((h) => h.id === id && k >= h.created)) continue;
      habitChecks++;
      perHabit.set(id, (perHabit.get(id) ?? 0) + 1);
    }
  }
  let bestHabit: string | null = null, best = 0;
  for (const h of s.habits) {
    const n = perHabit.get(h.id) ?? 0;
    if (n > best) { best = n; bestHabit = `${h.label} · ${n}`; }
  }
  return {
    tasksDone: s.tasks.filter((t) => t.done && inYear(t.date) && t.date <= day).length,
    goalsReached: s.goals.filter((g) => g.year === Number(year) && g.progress >= g.target).length,
    habitChecks,
    journalDays: Object.keys(s.journal).filter((k) => inYear(k) && k <= day).length,
    goodEnergyDays: energyStats(s, day).goodDays,
    bestHabit,
  };
}

/** One cell per calendar week touching the year (52-54): for the year: average energy that week, or null. */
export function yearWeeks(s: LifeBoardState, day: string): (number | null)[] {
  const jan1 = `${day.slice(0, 4)}-01-01`;
  const firstMonday = weekStart(jan1);
  const cells = Math.floor(
    (Date.parse(`${day.slice(0, 4)}-12-31`) - Date.parse(firstMonday)) /
    604800000) + 1;
  return Array.from({ length: cells }, (_, w) => {
    const vals: number[] = [];
    for (let i = 0; i < 7; i++) {
      const k = addDays(firstMonday, w * 7 + i);
      if (k.startsWith(day.slice(0, 4)) && k <= day && k in s.energy) vals.push(s.energy[k]);
    }
    return vals.length
      ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  });
}
export function weeksLeftInYear(day: string): number {
  const end = `${day.slice(0, 4)}-12-31`;
  const days = Math.floor((Date.parse(end) - Date.parse(day)) / 86400000);
  return Math.max(0, Math.ceil(days / 7));
}
export const slotForHour = (hour: number): DaySlot =>
  hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
