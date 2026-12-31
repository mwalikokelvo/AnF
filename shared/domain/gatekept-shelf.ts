// Gatekept Shelf: the honest, original version of "3 websites they
// gatekept from you". Three doors, one place:
//  1. Everything Shelf — every media category in one grid, legal routes
//     only (free with ads, library card, public domain, official paid,
//     open source, or the user's own files). No unofficial aggregators,
//     no torrent/adult destinations, no downloads except where a
//     licence itself allows them.
//  2. Model Shelf — every AI model kind in one place, routed through
//     what the user actually has (local, bring-your-own-key, public-only
//     free tiers, hardest-task cloud), plus a points calculator that
//     tests "free premium models" claims against published pricing.
//  3. Market Check — screenshot/text in, honest verdict out: implied
//     probability, fees, evidence checklist, PASS when evidence is
//     thin, and a paper journal with calibration. It never places a
//     trade, never copies anyone, and never promises a win.
// Pure functions, no network. Panels only open official sites on tap.

export function cleanText(raw: unknown, max = 200): string {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}
const clamp = (n: number, lo: number, hi: number) =>
  Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo;

// ---------------------------------------------------------------- shelf
export type ShelfCategory =
  | 'movies-tv' | 'anime' | 'manga' | 'live-sports' | 'live-tv'
  | 'games' | 'music' | 'ebooks' | 'comics' | 'asian-drama'
  | 'news-reference' | 'apps' | 'own-files' | 'safety';

export const SHELF_CATEGORIES: {id: ShelfCategory; label: string; note: string}[] = [
  {id: 'movies-tv', label: 'Movies & TV', note: 'Free with ads, library, public domain, official paid.'},
  {id: 'anime', label: 'Anime', note: 'Licensed streams only; current seasons are usually paid.'},
  {id: 'manga', label: 'Manga', note: 'Official free chapters, library, public domain.'},
  {id: 'live-sports', label: 'Live sports', note: 'Rights vary by league and region — the official page decides.'},
  {id: 'live-tv', label: 'Live TV', note: 'Free ad-supported channels; line-ups change.'},
  {id: 'games', label: 'Games', note: 'Free, pay-what-you-want, DRM-free, open source.'},
  {id: 'music', label: 'Music', note: 'Open and artist-direct catalogues.'},
  {id: 'ebooks', label: 'eBooks', note: 'Public domain and library lending.'},
  {id: 'comics', label: 'Comics', note: 'Library, official webcomics, public domain.'},
  {id: 'asian-drama', label: 'Asian drama', note: 'Licensed with subtitles; some free with ads.'},
  {id: 'news-reference', label: 'News & reference', note: 'Primary and reference sources, not aggregators of rumours.'},
  {id: 'apps', label: 'Apps', note: 'Open-source and official stores; verify the publisher.'},
  {id: 'own-files', label: 'Your own files', note: 'Downloads only where the licence itself allows them.'},
  {id: 'safety', label: 'Safety tools', note: 'Ad blocking and browser hygiene for the open web.'},
];

export type ShelfTier = 'free-ads' | 'free' | 'library' | 'public-domain' | 'open-source' | 'official-paid';
export interface ShelfProvider {
  id: string; name: string; tier: ShelfTier; categories: ShelfCategory[];
  cost: string; offline: string; home: string;
  /** Search URL template with {q}, only where the official site supports it. */
  search?: string;
}

const P = (p: ShelfProvider) => p;
export const SHELF_PROVIDERS: ShelfProvider[] = [
  P({id:'tubi',name:'Tubi',tier:'free-ads',categories:['movies-tv','anime','live-tv','live-sports'],cost:'Free with ad breaks, no card',offline:'Streaming only',home:'https://tubitv.com/movies'}),
  P({id:'pluto',name:'Pluto TV',tier:'free-ads',categories:['movies-tv','live-tv','live-sports'],cost:'Free with ad breaks, no account needed',offline:'Streaming only',home:'https://pluto.tv/'}),
  P({id:'roku',name:'The Roku Channel',tier:'free-ads',categories:['movies-tv','live-tv'],cost:'Free with ad breaks',offline:'Streaming only',home:'https://therokuchannel.roku.com/'}),
  P({id:'kanopy',name:'Kanopy',tier:'library',categories:['movies-tv'],cost:'Free, no ads, with a participating library card (monthly tickets vary)',offline:'Streaming only',home:'https://www.kanopy.com/'}),
  P({id:'hoopla',name:'hoopla',tier:'library',categories:['movies-tv','anime','manga','comics','ebooks','music'],cost:'Free, no ads, with a participating library card (monthly borrows vary)',offline:'App downloads where the title allows',home:'https://www.hoopladigital.com/'}),
  P({id:'archive',name:'Internet Archive',tier:'public-domain',categories:['movies-tv','manga','comics','ebooks','music','games','own-files'],cost:'Free; keep a copy only when the item licence says public domain / CC',offline:'Download only items whose licence allows it',home:'https://archive.org/',search:'https://archive.org/search?query={q}'}),
  P({id:'youtube',name:'YouTube (official uploads)',tier:'free-ads',categories:['movies-tv','anime','live-sports','asian-drama','music'],cost:'Some full titles free with ads from the rights holder; a trailer is not the film',offline:'Only via Premium / your own uploads',home:'https://www.youtube.com/',search:'https://www.youtube.com/results?search_query={q}'}),
  P({id:'retrocrush',name:'RetroCrush',tier:'free-ads',categories:['anime'],cost:'Classic anime free with ads (US/Canada)',offline:'Streaming only',home:'https://www.retrocrush.tv/'}),
  P({id:'crunchyroll',name:'Crunchyroll',tier:'official-paid',categories:['anime','asian-drama'],cost:'Paid subscription for current seasons',offline:'App downloads on paid plans',home:'https://www.crunchyroll.com/'}),
  P({id:'mangaplus',name:'MANGA Plus (Shueisha)',tier:'free',categories:['manga'],cost:'Official free chapters; newest/oldest free, middle may need the paid plan',offline:'App reading; check chapter availability',home:'https://mangaplus.shueisha.co.jp/'}),
  P({id:'viz',name:'VIZ',tier:'official-paid',categories:['manga'],cost:'Free samples; full catalogue on paid plans',offline:'App downloads on paid plans',home:'https://www.viz.com/'}),
  P({id:'webtoon',name:'WEBTOON',tier:'free',categories:['comics','manga'],cost:'Free episodes with ads / wait-to-unlock; fast-pass is paid',offline:'App downloads for some series',home:'https://www.webtoons.com/'}),
  P({id:'itch',name:'itch.io',tier:'free',categories:['games'],cost:'Many free and pay-what-you-want indie games; check each page',offline:'Downloads the developer provides',home:'https://itch.io/games/free',search:'https://itch.io/search?q={q}'}),
  P({id:'epic',name:'Epic Games Store (free weekly)',tier:'free',categories:['games'],cost:'Free game(s) most weeks, keep them; account needed',offline:'Download and play offline where the game allows',home:'https://store.epicgames.com/en-US/free-games'}),
  P({id:'gog',name:'GOG',tier:'official-paid',categories:['games'],cost:'Paid, DRM-free; occasional free giveaways',offline:'Offline installers are the point',home:'https://www.gog.com/'}),
  P({id:'audius',name:'Audius',tier:'free',categories:['music'],cost:'Free artist-uploaded catalogue',offline:'Streaming; downloads only where the artist allows',home:'https://audius.co/'}),
  P({id:'jamendo',name:'Jamendo',tier:'free',categories:['music'],cost:'Free listening; licences vary per track',offline:'Download only tracks whose licence allows it',home:'https://www.jamendo.com/'}),
  P({id:'bandcamp',name:'Bandcamp',tier:'official-paid',categories:['music'],cost:'Artist-direct; many name-your-price, most paid',offline:'Purchases download in your format',home:'https://bandcamp.com/',search:'https://bandcamp.com/search?q={q}'}),
  P({id:'gutenberg',name:'Project Gutenberg',tier:'public-domain',categories:['ebooks','own-files'],cost:'Free public-domain books (US rules; check your country)',offline:'EPUB/Kindle/plain-text downloads',home:'https://www.gutenberg.org/',search:'https://www.gutenberg.org/ebooks/search/?query={q}'}),
  P({id:'standardebooks',name:'Standard Ebooks',tier:'public-domain',categories:['ebooks','own-files'],cost:'Free, carefully typeset public-domain books',offline:'EPUB/Kindle downloads',home:'https://standardebooks.org/',search:'https://standardebooks.org/ebooks?query={q}'}),
  P({id:'openlibrary',name:'Open Library',tier:'library',categories:['ebooks'],cost:'Free account; borrow scanned books like a library',offline:'Borrowed copies expire like library loans',home:'https://openlibrary.org/',search:'https://openlibrary.org/search?q={q}'}),
  P({id:'libby',name:'Libby',tier:'library',categories:['ebooks','comics','manga'],cost:'Free with a participating library card',offline:'Downloads inside the app for the loan period',home:'https://libbyapp.com/'}),
  P({id:'viki',name:'Rakuten Viki',tier:'free-ads',categories:['asian-drama'],cost:'Many dramas free with ads; some need the paid pass',offline:'App downloads on paid plans',home:'https://www.viki.com/'}),
  P({id:'kocowa',name:'KOCOWA',tier:'official-paid',categories:['asian-drama'],cost:'Paid Korean drama subscription',offline:'App downloads on paid plans',home:'https://www.kocowa.com/'}),
  P({id:'wikipedia',name:'Wikipedia',tier:'free',categories:['news-reference'],cost:'Free; follow citations to primary sources',offline:'Downloadable dumps; apps cache articles',home:'https://en.wikipedia.org/',search:'https://en.wikipedia.org/w/index.php?search={q}'}),
  P({id:'apnews',name:'AP News',tier:'free',categories:['news-reference','live-sports'],cost:'Free wire reporting; scores and schedules, not live video rights',offline:'Web only',home:'https://apnews.com/',search:'https://apnews.com/search?q={q}'}),
  P({id:'fdroid',name:'F-Droid',tier:'open-source',categories:['apps'],cost:'Free and open-source Android apps',offline:'APKs install and run offline where the app allows',home:'https://f-droid.org/',search:'https://search.f-droid.org/?q={q}'}),
  P({id:'flathub',name:'Flathub',tier:'open-source',categories:['apps','games'],cost:'Linux apps, mostly free/open source; verify the publisher',offline:'Installed apps run offline where they allow',home:'https://flathub.org/',search:'https://flathub.org/apps/search?q={q}'}),
  P({id:'commons',name:'Wikimedia Commons',tier:'public-domain',categories:['own-files','news-reference'],cost:'Free media; each file states its licence — follow it',offline:'Downloads with attribution where required',home:'https://commons.wikimedia.org/',search:'https://commons.wikimedia.org/w/index.php?search={q}'}),
  P({id:'ublock',name:'uBlock Origin',tier:'open-source',categories:['safety'],cost:'Free open-source ad/tracker blocker; install only from the official store listing',offline:'Works offline once installed',home:'https://github.com/gorhill/uBlock'}),
  P({id:'firefox',name:'Firefox',tier:'open-source',categories:['safety','apps'],cost:'Free browser with tracking protection built in',offline:'Works offline once installed',home:'https://www.mozilla.org/firefox/'}),
];

const ALLOWED_HOSTS = new Set(SHELF_PROVIDERS.flatMap((p) =>
  [p.home, p.search].filter(Boolean).map((u) => new URL(u!.replace('{q}', 'x')).hostname)));

export interface ShelfRoute extends ShelfProvider {url: string; step: string}
const TIER_RANK: Record<ShelfTier, number> = {
  'free-ads': 0, free: 1, library: 2, 'public-domain': 3, 'open-source': 3, 'official-paid': 4,
};

/** Ranked legal routes for one category + optional title. */
export function shelfRoutes(rawTitle: string, category: ShelfCategory): ShelfRoute[] {
  const title = cleanText(rawTitle, 160);
  return SHELF_PROVIDERS
    .filter((p) => p.categories.includes(category))
    .sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier] || a.name.localeCompare(b.name))
    .map((p) => {
      const url = title && p.search ? p.search.replace('{q}', encodeURIComponent(title)) : p.home;
      const step = !title ? `Browse ${p.name}`
        : p.search ? `Opens ${p.name} search for “${title}”`
        : `Opens ${p.name}; title copied — paste it in its search`;
      return {...p, url, step};
    })
    .filter((r) => r.url.startsWith('https://') && ALLOWED_HOSTS.has(new URL(r.url).hostname));
}

export const SAFETY_CHECKLIST = [
  'Install blockers and apps only from the official store / publisher page — look-alike download buttons are the trap.',
  'Check the domain spelling before signing in anywhere; aggregator clones cycle domains to dodge blocks.',
  'Never run a “player”, “codec” or “downloader” a streaming page offers. A real service plays in the browser/app.',
  'A VPN hides traffic from your network; it does not make an unlicensed source licensed, and free VPNs may sell data.',
  'If a “free premium” offer asks for card details to “verify”, stop — that is the product being sold.',
];

// Queue (local only)
export interface QueueItem {title: string; category: ShelfCategory; done: boolean}
export function normalizeQueue(raw: unknown): QueueItem[] {
  if (!Array.isArray(raw)) return [];
  const cats = new Set(SHELF_CATEGORIES.map((c) => c.id));
  const seen = new Set<string>(); const out: QueueItem[] = [];
  for (const r of raw) {
    const title = cleanText((r as QueueItem)?.title, 160);
    const category = cats.has((r as QueueItem)?.category) ? (r as QueueItem).category : 'movies-tv';
    const key = `${category}:${title.toLowerCase()}`;
    if (!title || seen.has(key)) continue;
    seen.add(key);
    out.push({title, category, done: Boolean((r as QueueItem)?.done)});
    if (out.length >= 200) break;
  }
  return out;
}

// ---------------------------------------------------------------- models
export type ModelKind = 'official' | 'budget' | 'search' | 'image' | 'video' | 'audio' | 'programming';
export const MODEL_KINDS: {id: ModelKind; label: string}[] = [
  {id:'official',label:'Official / frontier'},{id:'budget',label:'Budget-friendly'},
  {id:'search',label:'Search-grounded'},{id:'image',label:'Image'},
  {id:'video',label:'Video'},{id:'audio',label:'Audio / voice'},{id:'programming',label:'Programming'},
];
export type PrivacyTier = 'local' | 'own-key' | 'public-only' | 'hardest-cloud';
export interface ModelRoute {
  id: string; name: string; kinds: ModelKind[]; privacy: PrivacyTier;
  cost: string; truth: string;
}
/** Routes the user actually has — never a bundled key or borrowed account. */
export const MODEL_ROUTES: ModelRoute[] = [
  {id:'local-brain',name:'Local brain (on-device model)',kinds:['official','budget','programming'],privacy:'local',cost:'Free after download; your electricity',truth:'Private and offline. Smaller than frontier cloud models — say so, never dress it up.'},
  {id:'own-key',name:'Your own API key (cloud)',kinds:['official','search','image','video','audio','programming'],privacy:'own-key',cost:'Metered by the provider; you see the bill',truth:'Frontier quality. Data goes to that provider under its policy.'},
  {id:'free-tier',name:'Free tiers (public work only)',kinds:['budget','search','programming'],privacy:'public-only',cost:'Free within published limits; limits change',truth:'Public/synthetic work only — never private data, never mixed into private failover.'},
  {id:'hardest',name:'Hardest-task cloud (real subscription)',kinds:['official','programming','search'],privacy:'hardest-cloud',cost:'Your existing subscription',truth:'Reserve for the hardest jobs; routine work stays local/budget.'},
  {id:'aggregator',name:'Aggregator subscription (e.g. Poe-style points)',kinds:['official','budget','search','image','video','audio','programming'],privacy:'own-key',cost:'Points per message; unused points expire — do the math below',truth:'One account, many models — but “access” is metered, not unlimited, and subscriber-only bots need a plan.'},
];
export function modelRoutes(kind: ModelKind): ModelRoute[] {
  const rank: Record<PrivacyTier, number> = {local:0,'public-only':1,'own-key':2,'hardest-cloud':3};
  return MODEL_ROUTES.filter((r) => r.kinds.includes(kind))
    .sort((a, b) => rank[a.privacy] - rank[b.privacy]);
}

/** Published aggregator plans (checked Dec 2026) — the panel tells the
 *  user to re-check the official page; prices and points change. */
export const POINTS_PLANS = [
  {name:'Free', monthlyUsd:0, points:300, period:'day', note:'Small daily allowance; amount not officially published — 300/day is reported, UNVERIFIED.'},
  {name:'10k points/day', monthlyUsd:4.99, points:10000, period:'day', note:'Daily points expire daily; no rollover.'},
  {name:'660k points/month', monthlyUsd:19.99, points:660000, period:'month', note:'Monthly points expire at cycle end; no rollover.'},
  {name:'1.65M points/month', monthlyUsd:49.99, points:1650000, period:'month', note:'Same models, more points — bigger plans do not make points cheaper.'},
  {name:'3.3M points/month', monthlyUsd:99.99, points:3300000, period:'month', note:'Same models, more points.'},
  {name:'8.25M points/month', monthlyUsd:249.99, points:8250000, period:'month', note:'Same models, more points.'},
] as const;

export function pointsMath(planIndex: number, pointsPerMessage: number) {
  const plan = POINTS_PLANS[clamp(Math.trunc(planIndex) || 0, 0, POINTS_PLANS.length - 1)];
  const per = clamp(Number(pointsPerMessage) || 0, 1, 10_000_000);
  const messages = Math.floor(plan.points / per);
  const monthlyPoints = plan.period === 'day' ? plan.points * 30 : plan.points;
  const monthlyMessages = Math.floor(monthlyPoints / per);
  return {
    plan: plan.name, period: plan.period, points: plan.points,
    messagesPerPeriod: messages, monthlyMessages,
    costPer1000Messages: monthlyMessages > 0 && plan.monthlyUsd > 0
      ? (plan.monthlyUsd / monthlyMessages) * 1000 : 0,
    note: plan.note,
    verdict: plan.monthlyUsd === 0
      ? 'Free means a small daily allowance, not unlimited premium access.'
      : `At ${per} points/message this plan is about ${monthlyMessages} messages/month — metered access, not unlimited.`,
  };
}

/** One prompt, several routes: a copy-ready comparison packet. */
export function comparePacket(prompt: string, kind: ModelKind): string {
  const text = cleanText(prompt, 4000);
  const routes = modelRoutes(kind);
  return [
    `Compare this ${kind} task across routes. Same prompt, judge answers blind, note cost and privacy tier.`,
    ...routes.map((r) => `- ${r.name} [${r.privacy}] — ${r.cost}. ${r.truth}`),
    '', 'PROMPT:', text || '(type the prompt first)',
  ].join('\n');
}

// ---------------------------------------------------------------- markets
export interface ParsedMarket {question: string; yesCents: number | null; noCents: number | null}
export function parseMarketText(raw: string): ParsedMarket {
  const text = String(raw ?? '').slice(0, 8000);
  const find = (label: string) => {
    const m = text.match(new RegExp(`\\b${label}\\b[^0-9$]{0,12}(\\$)?(\\d+(?:\\.\\d+)?)\\s*(?:¢|c\\b|%)?`, 'i'))
      ?? text.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:¢|%)[^a-z]{0,6}\\b${label}\\b`, 'i'));
    if (!m) return null;
    // $0.049 is 4.9 cents; a bare number after Yes/No is cents.
    const v = m[1] === '$' ? Number(m[2]) * 100 : Number(m[2] ?? m[1]);
    return v > 0 && v < 100 ? v : null;
  };
  const lines = text.split(/\n+/).map((l) => cleanText(l, 240)).filter(Boolean);
  const question = lines.find((l) => l.includes('?') && l.length > 12)
    ?? lines.find((l) => l.length > 20 && !/^(buy|sell|yes|no|amount|trade)\b/i.test(l)) ?? '';
  return {question, yesCents: find('yes'), noCents: find('no')};
}

export interface MarketInput {
  question: string; side: 'yes' | 'no'; priceCents: number;
  /** User's own probability estimate for the chosen side, 0..1. Null = none. */
  userProb: number | null; stake: number; feePct: number;
  evidence: {resolutionSource: boolean; deadlineKnown: boolean; baseRate: boolean;
             datedSources: boolean; liquidityOk: boolean};
}
export interface MarketVerdict {
  verdict: 'YES' | 'NO' | 'PASS'; reasons: string[];
  impliedProb: number; edge: number | null; shares: number;
  payoutIfWin: number; profitIfWin: number; expectedValue: number | null;
  evidenceScore: number; coachQuestions: string[];
}
export function analyzeMarket(input: MarketInput): MarketVerdict {
  const price = clamp(Number(input.priceCents) || 0, 0.1, 99.9);
  const stake = clamp(Number(input.stake) || 0, 0, 1_000_000);
  const feePct = clamp(Number(input.feePct) || 0, 0, 50);
  const implied = price / 100;
  const shares = stake > 0 ? stake / implied : 0;
  const payout = shares; // each share pays $1 if the side wins
  const fees = stake * (feePct / 100);
  const profit = payout - stake - fees;
  const ev = input.userProb === null ? null
    : clamp(input.userProb, 0, 1) * payout - stake - fees;
  const edge = input.userProb === null ? null : clamp(input.userProb, 0, 1) - implied;
  const evScore = Object.values(input.evidence).filter(Boolean).length;
  const reasons: string[] = [];
  let verdict: MarketVerdict['verdict'] = 'PASS';
  if (!cleanText(input.question)) reasons.push('No market question — screenshot text or type it first.');
  if (input.userProb === null) reasons.push('No probability estimate of your own — an AI pick without your number is not analysis.');
  if (evScore < 4) reasons.push(`Evidence ${evScore}/5 — need at least 4 (resolution source, deadline, base rate, dated sources, liquidity).`);
  if (edge !== null && edge <= feePct / 100 + 0.02) {
    reasons.push(`Edge ${(edge * 100).toFixed(1)}pts does not clear fees + 2pt safety buffer.`);
  }
  if (!reasons.length && edge !== null && ev !== null && ev > 0) {
    verdict = input.side === 'yes' ? 'YES' : 'NO';
    reasons.push(`Paper verdict ${verdict}: your ${(clamp(input.userProb!,0,1)*100).toFixed(0)}% vs market ${(implied*100).toFixed(1)}%, EV $${ev.toFixed(2)} on $${stake.toFixed(2)} after fees. Paper only — this tool never trades.`);
  } else if (!reasons.length) {
    reasons.push('Numbers do not clear the bar. PASS is a position.');
  }
  return {
    verdict, reasons, impliedProb: implied, edge, shares,
    payoutIfWin: payout, profitIfWin: profit, expectedValue: ev,
    evidenceScore: evScore,
    coachQuestions: [
      'What exactly settles this market, and who is the resolution source?',
      'What is the base rate — how often does this kind of thing happen?',
      'What dated evidence would change your probability by 10 points?',
      'If you are wrong, what did the market know that you did not?',
      'Would you still take this side at 5 cents worse? If not, the edge is noise.',
    ],
  };
}

// Paper journal + calibration (local only; never real money)
export interface PaperEntry {
  question: string; side: 'yes' | 'no'; priceCents: number;
  userProb: number; stake: number; settled: boolean; won: boolean | null;
}
export function normalizeJournal(raw: unknown): PaperEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: PaperEntry[] = [];
  for (const r of raw) {
    const e = r as PaperEntry;
    const question = cleanText(e?.question, 240);
    if (!question) continue;
    out.push({
      question, side: e.side === 'no' ? 'no' : 'yes',
      priceCents: clamp(Number(e.priceCents) || 50, 0.1, 99.9),
      userProb: clamp(Number(e.userProb) || 0, 0, 1),
      stake: clamp(Number(e.stake) || 0, 0, 1_000_000),
      settled: Boolean(e.settled),
      won: e.won === null || e.won === undefined ? null : Boolean(e.won),
    });
    if (out.length >= 200) break;
  }
  return out;
}
export function calibration(entries: PaperEntry[]) {
  const settled = entries.filter((e) => e.settled && e.won !== null);
  if (!settled.length) return {settled: 0, brier: null as number | null,
    paperPnl: 0, note: 'No settled paper entries yet — calibration needs outcomes, not confidence.'};
  const brier = settled.reduce((s, e) => s + (e.userProb - (e.won ? 1 : 0)) ** 2, 0) / settled.length;
  const pnl = settled.reduce((s, e) => s + (e.won ? e.stake / (e.priceCents / 100) - e.stake : -e.stake), 0);
  return {settled: settled.length, brier, paperPnl: pnl,
    note: `Brier ${brier.toFixed(3)} (0 perfect, 0.25 coin-flip). Paper P/L $${pnl.toFixed(2)} — paper only, proves calibration, not profit.`};
}
/** Research shortlist: rank open paper entries by edge × evidence honesty.
 *  Labelled research, never "handpicked winners". */
export function researchShortlist(entries: PaperEntry[]) {
  return entries.filter((e) => !e.settled)
    .map((e) => ({...e, edge: e.userProb - e.priceCents / 100}))
    .sort((a, b) => b.edge - a.edge).slice(0, 10);
}

export interface ShelfStore {getItem(k: string): string | null; setItem(k: string, v: string): void}
export const QUEUE_KEY = 'anf-gatekept-queue-v1';
export const JOURNAL_KEY = 'anf-gatekept-journal-v1';
export function loadQueue(store: ShelfStore): QueueItem[] {
  try { return normalizeQueue(JSON.parse(store.getItem(QUEUE_KEY) ?? '[]')); } catch { return []; }
}
export function saveQueue(store: ShelfStore, items: QueueItem[]): void {
  store.setItem(QUEUE_KEY, JSON.stringify(normalizeQueue(items)));
}
export function loadJournal(store: ShelfStore): PaperEntry[] {
  try { return normalizeJournal(JSON.parse(store.getItem(JOURNAL_KEY) ?? '[]')); } catch { return []; }
}
export function saveJournal(store: ShelfStore, items: PaperEntry[]): void {
  store.setItem(JOURNAL_KEY, JSON.stringify(normalizeJournal(items)));
}
