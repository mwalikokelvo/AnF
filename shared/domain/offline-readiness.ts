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
      'Add the small medical and survival packs — they cost almost nothing.',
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
  freeGb: number;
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
  const free = Number.isFinite(freeGb) && freeGb > 0 ? freeGb : 0;
  const headroomGb = free > 4 ? Math.max(2, free * 0.1) : free * 0.1;
  const budgetGb = Math.max(0, free - headroomGb - FIXED_KIT_GB);
  const tier = KNOWLEDGE_TIERS.find((t) => t.gb <= budgetGb) ?? null;
  const totalGb = FIXED_KIT_GB + (tier?.gb ?? 0);
  const fits = tier !== null;
  const note = fits
    ? `Largest tier that fits with headroom kept. Pack sizes move between editions — re-check the listing before downloading.`
    : `Not enough free space for even the smallest knowledge pack plus the fixed kit (${FIXED_KIT_GB.toFixed(2)} GB). Free space or use a larger device/drive.`;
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
      checkedAt: typeof checkedAt === 'string' ? checkedAt.slice(0, 10) : '',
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
  try {
    const raw = store.getItem(OFFLINE_STORAGE_KEY);
    return raw ? normalizeReadiness(JSON.parse(raw)) : emptyReadiness();
  } catch { return emptyReadiness(); }
}

export function saveReadiness(store: ReadinessStore, state: ReadinessState): void {
  store.setItem(OFFLINE_STORAGE_KEY, JSON.stringify(normalizeReadiness(state)));
}

export function isStale(checkedAt: string, todayIso: string): boolean {
  if (!checkedAt) return true;
  const then = Date.parse(checkedAt);
  const now = Date.parse(todayIso);
  if (!Number.isFinite(then) || !Number.isFinite(now)) return true;
  return (now - then) / 86400000 > STALE_AFTER_DAYS;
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
      ready++;
      if (isStale(entry.checkedAt, todayIso)) stale.push(p.id);
    } else if (!next) {
      next = p;
    }
  }
  if (!next && stale.length) next = PILLARS.find((p) => p.id === stale[0]) ?? null;
  const headline = ready === PILLARS.length && !stale.length
    ? 'All pillars ready and freshly checked. Re-check in airplane mode every few months.'
    : `${ready}/${PILLARS.length} pillars ready` +
      (stale.length ? ` · ${stale.length} check${stale.length === 1 ? '' : 's'} older than ${STALE_AFTER_DAYS} days` : '') +
      (next ? ` · next: ${next.title}` : '');
  return { ready, total: PILLARS.length, stale, next, headline };
}

export function renderKitText(state: ReadinessState, freeGb: number, todayIso: string): string {
  const plan = planKit(freeGb);
  const summary = summarize(state, todayIso);
  const lines = [
    'OFFLINE READINESS KIT',
    summary.headline,
    '',
    `Free space entered: ${plan.freeGb} GB · headroom kept: ${plan.headroomGb.toFixed(1)} GB`,
    `Fixed kit (on-device AI + maps + translate + mesh): ${plan.fixedKitGb.toFixed(2)} GB`,
    plan.tier
      ? `Recommended knowledge pack: ${plan.tier.label} — ${plan.tier.contents} (${plan.tier.gb} GB)`
      : 'Recommended knowledge pack: none fits — free space first.',
    `Total kit: ${plan.totalGb.toFixed(2)} GB. ${plan.note}`,
    '',
  ];
  for (const p of PILLARS) {
    const entry = state.pillars[p.id];
    const mark = entry?.status === 'ready' ? '[x]' : '[ ]';
    const checked = entry?.checkedAt ? ` (checked ${entry.checkedAt}${isStale(entry.checkedAt, todayIso) ? ', stale — re-check' : ''})` : '';
    lines.push(`${mark} ${p.title}${checked}`, `    ${p.why}`);
    for (const step of p.steps) lines.push(`    - ${step}`);
  }
  lines.push('', 'Nothing here was downloaded by AnF; install each piece yourself and prove it in airplane mode.');
  return lines.join('\n');
}
