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
  { id: 'ai', title: 'Local AI chat', role: 'A model on the house computer answering with no internet; size is estimated from RAM and available storage, below.', port: 8080, minRamGb: 2 },
];

export interface HouseLibraryInput {
  /** Measured available space on the intended library volume, not total capacity. */
  driveGb: number;
  ramGb: number;
  /** A spare router/access point for a separate SSID, vs the main router. */
  separateRouter: boolean;
}

export interface HouseLibraryPlan {
  tier: KnowledgeTier | null;
  aiClass: string;
  modelWeightsGb: number;
  reserveGb: number;
  estimatedStorageGb: number | null;
  services: { service: LanService; fits: boolean; note: string }[];
  blockers: string[];
  warnings: string[];
  unplugTest: string[];
  headline: string;
}

export function planHouseLibrary(input: HouseLibraryInput): HouseLibraryPlan {
  const drive = Number.isFinite(input.driveGb) && input.driveGb >= 0 ? input.driveGb : null;
  const ram = Number.isFinite(input.ramGb) && input.ramGb > 0 ? input.ramGb : null;
  const reserveGb = 20;
  // RAM for the OS and four non-AI services first. Model RAM is an
  // approximate runtime class, not a benchmark or guarantee.
  const stackGb = 1.5 + LAN_SERVICES
    .filter((x) => x.id !== 'ai').reduce((sum, x) => sum + x.minRamGb, 0);
  // Representative quantized model weights, not downloads or fixed sizes:
  // registry.ollama.com/library/gemma3/tags (1B 806 MB, 4B 3.4 GB)
  // registry.ollama.com/library/gpt-oss/tags (20B 14 GB).
  const models = [
    {label: '20B-class', ramGb: 16, weightsGb: 14},
    {label: '4B-class', ramGb: 4.5, weightsGb: 3.4},
    {label: '1B-class', ramGb: 2, weightsGb: 0.81},
  ];
  // Budget weights separately from the reserve and two copies of Wikipedia
  // (refresh). Prefer the largest eligible model that still leaves a tier.
  const tierFor = (weightsGb: number) => drive === null || ram === null ? null :
    KNOWLEDGE_TIERS.find(t => reserveGb + weightsGb + 2 * t.gb <= drive) ?? null;
  const model = ram === null ? undefined : models.find(m =>
    ram >= stackGb + m.ramGb && tierFor(m.weightsGb) !== null);
  const modelWeightsGb = model?.weightsGb ?? 0;
  const tier = tierFor(modelWeightsGb);
  const estimatedStorageGb = tier ? reserveGb + modelWeightsGb + 2 * tier.gb : null;
  const valid = drive !== null && ram !== null;
  const aiClass = !valid ? 'enter measured storage and RAM to estimate AI' :
    model ? `${model.label} estimate beside the stack (about ${model.ramGb} GB RAM and ${model.weightsGb} GB weights)` :
      'no local AI class meets this combined storage and RAM budget — serve the library without it';
  const services = LAN_SERVICES.map((service) => {
    if (!valid) return { service, fits: false, note: 'Capacity not entered; estimate unavailable.' };
    if (service.id === 'knowledge' && !tier)
      return { service, fits: false, note: 'No Wikipedia tier meets this storage budget with reserve and refresh space.' };
    if (service.id === 'ai')
      return { service, fits: !!model, note: aiClass };
    const fits = ram! >= stackGb && drive! >= reserveGb;
    return { service, fits, note: fits
      ? `Baseline capacity estimate only; suggested LAN port ${service.port}. Actual content, software storage, setup and playback unverified.`
      : `The stack needs about ${stackGb} GB RAM including the OS and ${reserveGb} GB storage reserve.` };
  });
  const blockers: string[] = [];
  if (!valid) blockers.push('Enter measured available library storage (GB) and total computer RAM (GB).');
  else {
    if (!tier) blockers.push('Available space is too small for even the smallest Wikipedia tier with reserve and refresh space.');
    if (ram! < stackGb) blockers.push(`Under about ${stackGb} GB RAM cannot serve the stack together; use a stronger always-on computer.`);
  }
  const storageNote = estimatedStorageGb === null ? 'No complete storage estimate.' :
    `Estimated storage budget ${estimatedStorageGb.toFixed(2)} GB: Wikipedia ${tier!.gb} GB + refresh copy ${tier!.gb} GB + model weights ${modelWeightsGb} GB + separate reserve ${reserveGb} GB. AI class is prioritized (largest eligible leaving any knowledge tier); Wikipedia uses the remaining budget. Books, movies, software and other overhead are not included and need separate capacity checks.`;
  const warnings = [
    'Change every default password before anyone joins the Wi-Fi — book servers ship with a well-known admin login, and anyone on the SSID who knows it owns the library.',
    'Power is the real switch: router, computer and drive all need mains. No company can turn it off, but a blackout can; a UPS may extend runtime, but actual runtime depends on load and battery capacity.',
    'One drive is one point of failure: if it dies, the whole library dies. Keep a second copy of anything you cannot re-download.',
    'Range depends on the house, walls and access point placement; coverage is unverified. It reaches nobody outside — no messaging, calls or email; keep the mesh pillar for people.',
    'A friendly hostname (like library.home) does not come free with a stock router: phones cannot edit hosts files, so either run your own local DNS or teach people the numeric address and port.',
    'Movies and books are only as legal as their source: owned, licensed or public-domain files belong here; the server software being free does not license the content.',
    'The Wikipedia file is a snapshot that ages; refreshing means downloading the whole new file while online — the tier above is sized to fit twice so the swap has room, model weights and reserve are separate estimates; other content and software need separate capacity checks.',
  ];
  if (!input.separateRouter) {
    warnings.push('On the main router this shares fate with your normal Wi-Fi: an ISP-router reboot or replacement takes the library with it. A cheap spare router as its own SSID, WAN unplugged, is the resilient shape.');
  }
  const unplugTest = [
    'Join a phone to the house-library Wi-Fi.',
    'Unplug the internet (WAN) cable only — leave power on.',
    'Open the homepage from the phone, then Wikipedia, a book, a movie, and ask the AI one question if you set it up.',
    'Investigate each failure — a service may depend on the internet, be misconfigured, or not fit the device.',
    'Plug the WAN back in and note the date; re-run this test after every change.',
  ];
  const fitCount = services.filter((s) => s.fits).length;
  const headline = blockers.length
    ? `Not yet: ${blockers[0]}` + (valid ? ` ${storageNote}` : '')
    : `${fitCount}/${services.length} services meet baseline estimated storage and RAM budgets (content and software not included)` +
      (tier ? ` · Wikipedia: ${tier.label} (${tier.gb} GB)` : '') +
      ` · AI: ${aiClass}. ${storageNote}`;
  return { tier, aiClass, modelWeightsGb, reserveGb, estimatedStorageGb, services, blockers, warnings, unplugTest, headline };
}

export function renderHouseLibraryText(input: HouseLibraryInput): string {
  const plan = planHouseLibrary(input);
  const lines = [
    'HOUSE LIBRARY PLAN (own Wi-Fi, no internet needed)',
    plan.headline,
    '',
    `Available storage: ${Number.isFinite(input.driveGb) && input.driveGb >= 0 ? input.driveGb + ' GB' : 'not entered'} · Total RAM: ${Number.isFinite(input.ramGb) && input.ramGb > 0 ? input.ramGb + ' GB' : 'not entered'} · separate router: ${input.separateRouter ? 'yes' : 'no'}`,
    '',
    'Baseline capacity is estimated, not installed or tested. Actual content and software storage are not included; verify actual sizes and runtime.',
    '',
    'Services:',
  ];
  for (const { service, fits, note } of plan.services) {
    lines.push(`${fits ? '[estimated baseline fit]' : '[not estimated to fit]'} ${service.title} (port ${service.port}) — ${service.role}`, `    ${note}`);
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
