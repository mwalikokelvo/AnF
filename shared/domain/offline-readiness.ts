// Offline readiness kit: if the internet goes down tomorrow, five things
// should already be on the device — offline knowledge, an on-device AI,
// offline maps, offline translate, and a no-signal way to message people
// nearby — plus power, because outages and blackouts travel together.
// This module only plans and tracks: it downloads nothing, calls no
// network or model, and never claims a pillar is ready until the user
// marks it checked on their own device. Sizes are the published pack
// sizes at study time (Dec 2026) and move between editions, so every
// plan says to re-check the listing before downloading.

export const OFFLINE_STORAGE_KEY = 'anf-offline-readiness-v1';
export const STALE_AFTER_DAYS = 90;

export type PillarId = 'knowledge' | 'ai' | 'maps' | 'translate' | 'mesh' | 'power';
export type PillarStatus = 'ready' | 'missing' | 'unknown';

export interface Pillar {
  id: PillarId;
  title: string;
  why: string;
  steps: string[];
  /** Typical on-device size in GB; 0 when it is not storage. */
  typicalGb: number;
}

export const PILLARS: Pillar[] = [
  { id: 'knowledge', title: 'Offline knowledge (Wikipedia pack)',
    why: 'Answers without search: the whole encyclopedia, or a smaller tier, in one file that opens with no internet.',
    steps: ['Install a free offline reader (e.g. Kiwix).',
      'Pick the largest Wikipedia tier that fits your free space (planner below).',
      'The estimate includes only the selected knowledge tier; any additional packs need their own storage budget.',
      'Open one article in airplane mode to prove it works.'],
    typicalGb: 6.5 },
  { id: 'ai', title: 'An AI that lives on the device',
    why: 'A small local model still answers in airplane mode when cloud assistants cannot be reached.',
    steps: ['Download a small on-device model (about 0.8 GB for a 1B-class model).',
      'Ask it one real question in airplane mode.',
      'Treat its answers as a starting point, not a source — cross-check with the offline knowledge pack.'],
    typicalGb: 0.81 },
  { id: 'maps', title: 'Offline maps',
    why: 'GPS still works without signal; downloaded map areas keep navigation and place search alive.',
    steps: ['In your maps app, open Offline maps and save your whole city.',
      'Save the areas you travel to, not only home.',
      'Prefer an offline-first maps app if walking directions matter — some apps drop them offline.',
      'Check the download expiry date; offline areas expire.'],
    typicalGb: 1.5 },
  { id: 'translate', title: 'Offline translate',
    why: 'Downloaded language packs keep text and camera translation working with no connection.',
    steps: ['Download the languages you actually need, both directions.',
      'Test camera translation on a sign in airplane mode.'],
    typicalGb: 0.2 },
  { id: 'mesh', title: 'No-signal messaging (Bluetooth mesh)',
    why: 'Mesh messaging texts people nearby over Bluetooth — no Wi-Fi, no signal, no SIM. It only works if people near you also have it, so install before you need it.',
    steps: ['Install a Bluetooth mesh messenger (about 16 MB) before any outage.',
      'Get the people you would need to reach to install it too — a mesh of one is silent.',
      'Send one test message with Wi-Fi and mobile data off.'],
    typicalGb: 0.016 },
  { id: 'power', title: 'Power',
    why: 'Internet outages often arrive with electricity loss; every pillar above dies with the battery.',
    steps: ['Keep a charged power bank with the right cable.',
      'Recharge it after every use; check it when you re-check this kit.'],
    typicalGb: 0 },
];

export interface KnowledgeTier {
  id: string;
  label: string;
  contents: string;
  gb: number;
}

/** Published English Wikipedia pack sizes, Dec 2026 editions. */
export const KNOWLEDGE_TIERS: KnowledgeTier[] = [
  { id: 'all-maxi', label: 'All of Wikipedia, with pictures', contents: 'Every article, full text and images', gb: 119 },
  { id: 'all-nopic', label: 'All of Wikipedia, no pictures', contents: 'Every article, full text only', gb: 49 },
  { id: 'all-mini', label: 'All of Wikipedia, introductions', contents: 'Introduction and infobox of every article', gb: 13 },
  { id: 'top-maxi', label: 'Top articles, with pictures', contents: 'The most-read articles, with pictures', gb: 6.5 },
  { id: 'medicine-maxi', label: 'Medical Wikipedia, with pictures', contents: 'Medicine articles, with pictures', gb: 1.7 },
  { id: 'survival-minis', label: 'Survival mini-packs', contents: 'Clean water, first aid, food, knots (about 217 MB together)', gb: 0.22 },
];

/** Fixed kit besides the knowledge tier: model + maps + translate + mesh. */
export const FIXED_KIT_GB = 0.81 + 1.5 + 0.2 + 0.016;

export interface KitPlan {
  freeGb: number | null;
  headroomGb: number;
  budgetGb: number;
  fixedKitGb: number;
  tier: KnowledgeTier | null;
  totalGb: number;
  fits: boolean;
  note: string;
}

/**
 * Recommend the largest knowledge tier that fits the free space after
 * the fixed kit and a headroom reserve (10% of free space, at least
 * 2 GB when there is room) so the device is not filled to the brim.
 */
export function planKit(freeGb: number): KitPlan {
  const free = Number.isFinite(freeGb) && freeGb >= 0 ? freeGb : null;
  if (free === null) return { freeGb: null, headroomGb: 0, budgetGb: 0,
    fixedKitGb: FIXED_KIT_GB, tier: null, totalGb: FIXED_KIT_GB, fits: false,
    note: 'Enter your measured free space (GB) to size a plan.' };
  const headroomGb = free > 4 ? Math.max(2, free * 0.1) : free * 0.1;
  const budgetGb = Math.max(0, free - headroomGb - FIXED_KIT_GB);
  const tier = KNOWLEDGE_TIERS.find((t) => t.gb <= budgetGb) ?? null;
  const totalGb = FIXED_KIT_GB + (tier?.gb ?? 0);
  const fits = tier !== null;
  const note = fits
    ? `Largest tier that fits the estimated budget. Extra packs are not included; budget separately. Pack sizes move between editions — re-check the listing before downloading.`
    : `Not enough free space for a complete kit with the target reserve (fixed kit alone: ${FIXED_KIT_GB.toFixed(2)} GB). Free space or use a larger device/drive.`;
  return { freeGb: free, headroomGb, budgetGb, fixedKitGb: FIXED_KIT_GB, tier, totalGb, fits, note };
}

export interface PillarState { status: PillarStatus; checkedAt: string }
export interface ReadinessState { pillars: Partial<Record<PillarId, PillarState>> }

export function emptyReadiness(): ReadinessState { return { pillars: {} }; }

export function normalizeReadiness(raw: unknown): ReadinessState {
  const out = emptyReadiness();
  if (!raw || typeof raw !== 'object') return out;
  const pillars = (raw as { pillars?: unknown }).pillars;
  if (!pillars || typeof pillars !== 'object') return out;
  for (const p of PILLARS) {
    const entry = (pillars as Record<string, unknown>)[p.id];
    if (!entry || typeof entry !== 'object') continue;
    const { status, checkedAt } = entry as { status?: unknown; checkedAt?: unknown };
    if (status !== 'ready' && status !== 'missing' && status !== 'unknown') continue;
    out.pillars[p.id] = {
      status,
      checkedAt: typeof checkedAt === 'string' ? checkedAt : '',
    };
  }
  return out;
}

export interface ReadinessStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function loadReadiness(store: ReadinessStore): ReadinessState {
  const raw = store.getItem(OFFLINE_STORAGE_KEY);
  if (raw === null) return emptyReadiness();
  const parsed = JSON.parse(raw);
  const record = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === 'object' && !Array.isArray(v);
  if (!record(parsed) || Object.keys(parsed).some(k => k !== 'pillars') || !record(parsed.pillars))
    throw new Error('Invalid readiness checklist');
  for (const [id, entry] of Object.entries(parsed.pillars)) {
    if (!PILLARS.some(p => p.id === id) || !record(entry) ||
        Object.keys(entry).some(k => k !== 'status' && k !== 'checkedAt') ||
        (entry.status !== 'ready' && entry.status !== 'missing' && entry.status !== 'unknown') ||
        typeof entry.checkedAt !== 'string')
      throw new Error('Invalid readiness checklist entry');
  }
  return normalizeReadiness(parsed);
}

export function saveReadiness(store: ReadinessStore, state: ReadinessState): void {
  store.setItem(OFFLINE_STORAGE_KEY, JSON.stringify(normalizeReadiness(state)));
}

export function isStale(checkedAt: string, todayIso: string): boolean {
  const date = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
    const millis = Date.parse(value);
    return Number.isFinite(millis) && new Date(millis).toISOString().slice(0, 10) === value
      ? millis : NaN;
  };
  const ageDays = (date(todayIso) - date(checkedAt)) / 86400000;
  return !Number.isFinite(ageDays) || ageDays < 0 || ageDays > STALE_AFTER_DAYS;
}

export interface ReadinessSummary {
  ready: number;
  total: number;
  stale: PillarId[];
  next: Pillar | null;
  headline: string;
}

export function summarize(state: ReadinessState, todayIso: string): ReadinessSummary {
  let ready = 0;
  const stale: PillarId[] = [];
  let next: Pillar | null = null;
  for (const p of PILLARS) {
    const entry = state.pillars[p.id];
    if (entry?.status === 'ready') {
      if (isStale(entry.checkedAt, todayIso)) stale.push(p.id);
      else ready++;
    } else if (!next) {
      next = p;
    }
  }
  if (!next && stale.length) next = PILLARS.find((p) => p.id === stale[0]) ?? null;
  const headline = ready === PILLARS.length && !stale.length
    ? 'All pillars marked ready with fresh self-reported checks. Re-check in airplane mode every few months.'
    : `${ready}/${PILLARS.length} pillars ready (fresh self-reports)` +
      (stale.length ? ` · ${stale.length} previous ready mark${stale.length === 1 ? ' needs' : 's need'} re-checking` : '') +
      (next ? ` · next: ${next.title}` : '');
  return { ready, total: PILLARS.length, stale, next, headline };
}

export function describeKitPlan(plan: KitPlan): string {
  if (plan.freeGb === null) return plan.note;
  if (!plan.tier) return `With ${plan.freeGb} GB entered, target reserve ${plan.headroomGb.toFixed(1)} GB. ${plan.note}`;
  return `With ${plan.freeGb} GB entered: ${plan.tier.label} (${plan.tier.gb} GB) + fixed kit ` +
    `${plan.fixedKitGb.toFixed(2)} GB = ${plan.totalGb.toFixed(2)} GB estimated total, ` +
    `${plan.headroomGb.toFixed(1)} GB target reserve. ${plan.note}`;
}

export function renderKitText(state: ReadinessState, freeGb: number, todayIso: string): string {
  const plan = planKit(freeGb);
  const summary = summarize(state, todayIso);
  const lines = [
    'OFFLINE READINESS KIT',
    summary.headline,
    '',
    describeKitPlan(plan),
    '',
  ];
  for (const p of PILLARS) {
    const entry = state.pillars[p.id];
    const fresh = entry?.status === 'ready' && !isStale(entry.checkedAt, todayIso);
    const mark = fresh ? '[x]' : '[ ]';
    const checked = entry?.status === 'ready'
      ? fresh ? ` (self-reported check ${entry.checkedAt})` : ' (previous ready mark — re-check; date missing, invalid, future or stale)'
      : '';
    lines.push(`${mark} ${p.title}${checked}`, `    ${p.why}`);
    for (const step of p.steps) lines.push(`    - ${step}`);
  }
  lines.push('', 'Nothing here was downloaded by AnF; install each piece yourself and prove it in airplane mode.');
  return lines.join('\n');
}
