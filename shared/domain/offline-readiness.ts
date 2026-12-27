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

// House library: a separate home Wi-Fi serving Wikipedia, books, movies
// and a local AI from one always-on computer and a big drive — the
// "own internet" pattern. It is a local library, not an internet: no
// messaging, no reach outside the house, and it dies with the power.
// This planner sizes it honestly against the drive and RAM the user
// actually has, names the traps (default passwords, one drive with no
// backup, a hostname phones cannot resolve by magic), and ends with an
// unplug test. AnF installs and downloads nothing.

export interface LanService {
  id: string;
  title: string;
  role: string;
  /** Suggested local port (defaults moved to dodge collisions); homepage links host:port. */
  port: number;
  minRamGb: number;
}

export const LAN_SERVICES: LanService[] = [
  { id: 'homepage', title: 'Homepage', role: 'One page linking every service, so nobody memorises ports.', port: 3001, minRamGb: 0.25 },
  { id: 'knowledge', title: 'Offline Wikipedia (Kiwix)', role: 'The encyclopedia served to every phone and laptop on the house Wi-Fi.', port: 8081, minRamGb: 0.5 },
  { id: 'books', title: 'Books (Calibre-Web)', role: 'Your own and public-domain books, readable in any browser on the LAN.', port: 8083, minRamGb: 0.5 },
  { id: 'movies', title: 'Movies (Jellyfin)', role: 'Your own or licensed media streamed inside the house; direct play is light, transcoding is the heavy part.', port: 8096, minRamGb: 1 },
  { id: 'ai', title: 'Local AI chat', role: 'A model on the house computer answering with no internet; size is set by RAM, below.', port: 8080, minRamGb: 2 },
];

export interface HouseLibraryInput {
  driveGb: number;
  ramGb: number;
  /** A spare router/access point for a separate SSID, vs the main router. */
  separateRouter: boolean;
}

export interface HouseLibraryPlan {
  tier: KnowledgeTier | null;
  aiClass: string;
  services: { service: LanService; fits: boolean; note: string }[];
  blockers: string[];
  warnings: string[];
  unplugTest: string[];
  headline: string;
}

export function planHouseLibrary(input: HouseLibraryInput): HouseLibraryPlan {
  const drive = Number.isFinite(input.driveGb) && input.driveGb > 0 ? input.driveGb : 0;
  const ram = Number.isFinite(input.ramGb) && input.ramGb > 0 ? input.ramGb : 0;
  // Wikipedia refresh downloads the whole new file before the old one
  // can go, so the tier must fit twice over, with room left for books,
  // movies and model weights: tier <= (drive - 20 GB reserve) / 2.
  const budget = Math.max(0, (drive - 20) / 2);
  const tier = KNOWLEDGE_TIERS.find((t) => t.gb <= budget) ?? null;
  // RAM is cumulative: OS reserve plus every service at once, and only
  // what is left can hold a model. Per-service checks alone would claim
  // the whole stack fits a machine that cannot run it together.
  const OS_RESERVE_GB = 1.5;
  const stackGb = OS_RESERVE_GB + LAN_SERVICES
    .filter((x) => x.id !== 'ai').reduce((sum, x) => sum + x.minRamGb, 0);
  const modelGb = ram - stackGb;
  const aiClass = modelGb >= 16
    ? '20B-class model (about 16 GB for the model alone) fits beside the stack'
    : modelGb >= 3.5
      ? '4B-class model fits beside the stack; 20B-class needs about 16 GB for the model alone and does not'
      : modelGb >= 1.2
        ? '1B-class model only beside the stack; expect short, simple answers'
        : 'no local AI fits beside the stack on this RAM — serve the library without it';
  const services = LAN_SERVICES.map((service) => {
    if (service.id === 'knowledge' && !tier) {
      return { service, fits: false, note: 'No Wikipedia tier fits this drive with headroom kept.' };
    }
    if (service.id === 'ai') {
      const fits = modelGb >= 1.2;
      return { service, fits, note: aiClass };
    }
    const fits = ram >= stackGb;
    return { service, fits, note: fits
      ? `Runs on the house computer, reachable at its LAN address, suggested port ${service.port}.`
      : `The stack together needs about ${stackGb} GB RAM including the OS; this machine has ${ram}.` };
  });
  const blockers: string[] = [];
  if (!tier) blockers.push('Drive too small for even the smallest Wikipedia tier with headroom — free space or use a bigger drive.');
  if (ram < stackGb) blockers.push(`Under about ${stackGb} GB RAM cannot serve the stack together; use a stronger always-on computer.`);
  const warnings = [
    'Change every default password before anyone joins the Wi-Fi — book servers ship with a well-known admin login, and anyone on the SSID who knows it owns the library.',
    'Power is the real switch: router, computer and drive all need mains. No company can turn it off, but a blackout can; a small UPS is what makes it outage-proof.',
    'One drive is one point of failure: if it dies, the whole library dies. Keep a second copy of anything you cannot re-download.',
    'Range is the house, realistically one floor per access point. It reaches nobody outside — no messaging, calls or email; keep the mesh pillar for people.',
    'A friendly hostname (like library.home) does not come free with a stock router: phones cannot edit hosts files, so either run your own local DNS or teach people the numeric address and port.',
    'Movies and books are only as legal as their source: owned, licensed or public-domain files belong here; the server software being free does not license the content.',
    'The Wikipedia file is a snapshot that ages; refreshing means downloading the whole new file while online — the tier above is sized to fit twice so the swap has room, and books/movies/model weights share what is left.',
  ];
  if (!input.separateRouter) {
    warnings.push('On the main router this shares fate with your normal Wi-Fi: an ISP-router reboot or replacement takes the library with it. A cheap spare router as its own SSID, WAN unplugged, is the resilient shape.');
  }
  const unplugTest = [
    'Join a phone to the house-library Wi-Fi.',
    'Unplug the internet (WAN) cable only — leave power on.',
    'Open the homepage from the phone, then Wikipedia, a book, a movie, and ask the AI one question.',
    'Whatever fails was secretly depending on the internet; fix that piece, not the whole stack.',
    'Plug the WAN back in and note the date; re-run this test after every change.',
  ];
  const readyCount = services.filter((s) => s.fits).length;
  const headline = blockers.length
    ? `Not yet: ${blockers[0]}`
    : `${readyCount}/${services.length} services fit this drive and RAM` +
      (tier ? ` · Wikipedia: ${tier.label} (${tier.gb} GB)` : '') +
      ` · AI: ${aiClass}.`;
  return { tier, aiClass, services, blockers, warnings, unplugTest, headline };
}

export function renderHouseLibraryText(input: HouseLibraryInput): string {
  const plan = planHouseLibrary(input);
  const lines = [
    'HOUSE LIBRARY PLAN (own Wi-Fi, no internet needed)',
    plan.headline,
    '',
    `Drive: ${Number.isFinite(input.driveGb) && input.driveGb > 0 ? input.driveGb : 0} GB · RAM: ${Number.isFinite(input.ramGb) && input.ramGb > 0 ? input.ramGb : 0} GB · separate router: ${input.separateRouter ? 'yes' : 'no'}`,
    '',
    'Services:',
  ];
  for (const { service, fits, note } of plan.services) {
    lines.push(`${fits ? '[fits]' : '[no]'} ${service.title} (port ${service.port}) — ${service.role}`, `    ${note}`);
  }
  if (plan.blockers.length) {
    lines.push('', 'Blockers:');
    for (const b of plan.blockers) lines.push(`- ${b}`);
  }
  lines.push('', 'Traps to design out:');
  for (const w of plan.warnings) lines.push(`- ${w}`);
  lines.push('', 'Unplug test (the proof):');
  plan.unplugTest.forEach((step, i) => lines.push(`${i + 1}. ${step}`));
  lines.push('', 'AnF installs and downloads nothing; you set up each service yourself and prove it with the unplug test.');
  return lines.join('\n');
}
