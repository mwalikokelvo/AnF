/**
 * Weekly review (wins first), quarterly compass (fresh scores before old,
 * anti-anchoring), and goal hierarchy validation (annual → monthly → weekly).
 * Original, local-only: pure functions, no network, no storage of its own.
 */

const clean = (xs: string[] = []) => xs.map((x) => x.trim()).filter(Boolean);

// --- Weekly review: wins are always rendered first, whatever order the
// caller collected them in. A review that opens with misses teaches the
// week as a failure; wins-first is the point, so it is structural here.
export interface WeeklyReviewInput {
  weekLabel: string;
  wins?: string[];
  lessons?: string[];
  misses?: string[];
  nextWeek?: string[];
}

export function buildWeeklyReview(input: WeeklyReviewInput): string {
  const wins = clean(input.wins), lessons = clean(input.lessons),
    misses = clean(input.misses), next = clean(input.nextWeek);
  const section = (title: string, items: string[], empty: string) =>
    `## ${title}\n${items.length ? items.map((i) => `- ${i}`).join('\n') : `- ${empty}`}`;
  return [
    `# Weekly review · ${input.weekLabel.trim() || 'this week'}`,
    section('Wins first', wins, 'No win recorded yet — name one small thing that moved.'),
    section('Lessons', lessons, 'Nothing noted.'),
    section('Misses (after the wins, on purpose)', misses, 'None recorded.'),
    section('Next week', next, 'Pick one focus.'),
  ].join('\n\n') + '\n';
}

// --- Quarterly compass: previous scores stay sealed until fresh scores for
// every area are submitted, so last quarter cannot anchor this one.
export interface CompassArea { id: string; label: string }
export const COMPASS_AREAS: CompassArea[] = [
  { id: 'faith', label: 'Faith & prayer' },
  { id: 'study', label: 'Study & reading' },
  { id: 'health', label: 'Health & rest' },
  { id: 'people', label: 'People & family' },
  { id: 'work', label: 'Work & building' },
  { id: 'money', label: 'Money' },
];

export type CompassScores = Record<string, number>; // area id -> 1..10

export interface CompassReveal {
  area: CompassArea;
  fresh: number;
  previous: number | null;
  delta: number | null;
}

export class CompassSession {
  #previous: CompassScores;
  #fresh: CompassScores | null = null;
  constructor(previous: CompassScores = {}, readonly areas: CompassArea[] = COMPASS_AREAS) {
    this.#previous = { ...previous };
  }
  /** True while old scores are still sealed (before fresh submission). */
  get sealed(): boolean { return this.#fresh === null; }
  /** Previous scores are unreachable until fresh scores are in. */
  previousScores(): CompassScores | null {
    return this.sealed ? null : { ...this.#previous };
  }
  submitFresh(fresh: CompassScores): CompassReveal[] {
    for (const a of this.areas) {
      const v = fresh[a.id];
      if (!Number.isInteger(v) || v < 1 || v > 10)
        throw new Error(`Score "${a.label}" 1–10 before revealing last quarter.`);
    }
    this.#fresh = { ...fresh };
    return this.areas.map((area) => {
      const prev = this.#previous[area.id];
      const has = Number.isInteger(prev) && prev >= 1 && prev <= 10;
      return { area, fresh: fresh[area.id], previous: has ? prev : null,
        delta: has ? fresh[area.id] - prev : null };
    });
  }
}

export function compassToMarkdown(quarterLabel: string, rows: CompassReveal[], legacyUndated = false): string {
  const line = (r: CompassReveal) =>
    `- ${r.area.label}: ${r.fresh}/10` +
    (r.previous === null ? ' (no previous-quarter score)' :
      ` (was ${r.previous}/10, ${r.delta! > 0 ? '+' : ''}${r.delta})`);
  return `# Quarterly compass · ${quarterLabel.trim() || 'this quarter'}\n\n` +
    `${rows.some(r => r.previous !== null) ? 'Scored fresh before last quarter was shown.' : 'Scored fresh; no dated scores for last quarter.'}\n\n${legacyUndated ? 'Older undated scores are retained but cannot identify last quarter.\n\n' : ''}${rows.map(line).join('\n')}\n`;
}

// --- Goal hierarchy: annual parents monthly, monthly parents weekly.
// Periods: annual "2027", monthly "2027-03", weekly "2027-W10" (the week
// must start inside its parent month, derived from its real ISO week).
export type GoalLevel = 'annual' | 'monthly' | 'weekly';
export interface Goal {
  id: string; title: string; level: GoalLevel; period: string;
  parentId?: string; weekStart?: string;
}

const PARENT_LEVEL: Record<GoalLevel, GoalLevel | null> = {
  annual: null, monthly: 'annual', weekly: 'monthly',
};
const PERIOD_RE: Record<GoalLevel, RegExp> = {
  annual: /^\d{4}$/, monthly: /^\d{4}-(0[1-9]|1[0-2])$/, weekly: /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/,
};

export function validateGoalTree(goals: Goal[]): string[] {
  const errors: string[] = [];
  const byId = new Map<string, Goal>();
  for (const g of goals) {
    if (!g.id.trim() || !g.title.trim()) errors.push(`Goal "${g.id || '(no id)'}" needs an id and a title.`);
    if (byId.has(g.id)) errors.push(`Duplicate goal id "${g.id}".`);
    byId.set(g.id, g);
    if (!PERIOD_RE[g.level].test(g.period))
      errors.push(`"${g.title}" (${g.level}) period "${g.period}" does not match its level.`);
  }
  for (const g of goals) {
    const want = PARENT_LEVEL[g.level];
    if (want === null) {
      if (g.parentId) errors.push(`Annual goal "${g.title}" must not have a parent.`);
      continue;
    }
    const parent = g.parentId ? byId.get(g.parentId) : undefined;
    if (!parent) { errors.push(`${g.level} goal "${g.title}" needs a ${want} parent.`); continue; }
    if (parent.level !== want) {
      errors.push(`"${g.title}" is ${g.level} but its parent "${parent.title}" is ${parent.level}, not ${want}.`);
      continue;
    }
    // Period containment: monthly inside its year; weekly inside its month.
    if (g.level === 'monthly' && !g.period.startsWith(parent.period + '-'))
      errors.push(`Monthly goal "${g.title}" (${g.period}) is outside its annual parent (${parent.period}).`);
    if (g.level === 'weekly' && PERIOD_RE.weekly.test(g.period)) {
      // Containment is derived from the ISO week itself, so the panel path
      // (which supplies no weekStart) is checked exactly like the API path.
      const start = isoWeekMonday(g.period);
      if (!start) errors.push(`Weekly goal "${g.title}" (${g.period}) is not a real ISO week.`);
      else if (g.weekStart && g.weekStart !== start) errors.push(`Weekly goal "${g.title}" specifies a start that does not match ${g.period} (${start}).`);
      if (start && !start.startsWith(parent.period + '-'))
        errors.push(`Weekly goal "${g.title}" (${g.period}, starts ${start}) is outside its monthly parent (${parent.period}).`);
    }
  }
  // Cycles (possible only via wrong levels, but name them plainly).
  for (const g of goals) {
    const seen = new Set<string>(); let cur: Goal | undefined = g;
    while (cur?.parentId) {
      if (seen.has(cur.id)) { errors.push(`Goal cycle through "${g.title}".`); break; }
      seen.add(cur.id); cur = byId.get(cur.parentId);
    }
  }
  return [...new Set(errors)];
}

/** Children grouped under parents, annual first — for display. */
export function goalTreeLines(goals: Goal[]): string[] {
  const kids = new Map<string, Goal[]>();
  for (const g of goals) if (g.parentId) kids.set(g.parentId, [...(kids.get(g.parentId) ?? []), g]);
  const lines: string[] = [];
  const walk = (g: Goal, depth: number) => {
    lines.push(`${'  '.repeat(depth)}- [${g.level} ${g.period}] ${g.title}`);
    for (const k of kids.get(g.id) ?? []) walk(k, depth + 1);
  };
  for (const g of goals.filter((x) => x.level === 'annual')) walk(g, 0);
  return lines;
}

/** Monday of a real ISO week, or null when that week does not exist. */
export function isoWeekMonday(period: string): string | null {
  if (!PERIOD_RE.weekly.test(period)) return null;
  const [year, week] = period.split('-W').map(Number);
  const firstMonday = (y: number) => {
    const jan4 = new Date(0);
    jan4.setUTCFullYear(y, 0, 4);
    jan4.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() + 6) % 7));
    return jan4;
  };
  const monday = firstMonday(year);
  monday.setUTCDate(monday.getUTCDate() + (week - 1) * 7);
  if (monday >= firstMonday(year + 1)) return null;
  return monday.toISOString().split('T')[0];
}

// Compass scores are stored BY QUARTER: re-scoring in the same quarter
// updates that quarter and never replaces the previous quarter's baseline.
export type CompassStore = Record<string, CompassScores>; // "2026-Q4" -> scores
export function quarterLabel(date = new Date()): string {
  return `${date.getFullYear()}-Q${Math.floor(date.getMonth() / 3) + 1}`;
}
/** Only the actual immediately preceding quarter is a comparison baseline. */
export function compassBaseline(store: CompassStore, current: string): CompassScores {
  const [year, quarter] = current.split('-Q').map(Number);
  const previous = quarter === 1 ? `${year - 1}-Q4` : `${year}-Q${quarter - 1}`;
  return { ...store[previous] };
}
export function recordCompassScores(store: CompassStore, quarter: string, scores: CompassScores): CompassStore {
  return { ...store, [quarter]: { ...scores } };
}
