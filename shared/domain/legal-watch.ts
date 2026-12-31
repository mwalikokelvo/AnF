// Legal Watch Shelf: the honest version of "cancel everything, watch
// free". One title in, ranked legal routes out — free with ads, free
// with a library card, public-domain, or the user's own subscriptions.
// No unofficial aggregators, no downloads except where a service or a
// public-domain licence itself allows them. Pure functions, no network;
// the panel only opens official sites on the user's tap.

export type WatchKind = 'movie' | 'tv' | 'anime';
export type RouteTier = 'owned' | 'free-ads' | 'library' | 'public-domain' | 'creator' | 'rent-buy' | 'official-paid';

export interface WatchProvider {
  id: string;
  name: string;
  tier: RouteTier;
  kinds: WatchKind[];
  /** What the user actually pays / needs, in plain words. */
  cost: string;
  /** Offline truth for this route. */
  offline: string;
  /** Official site (allowlisted host). */
  home: string;
  /** True when `searchUrl` deep-links the title; false = open home,
   *  title is copied for the site's own search box. */
  deepSearch: boolean;
}

export const WATCH_PROVIDERS: WatchProvider[] = [
  { id: 'tubi', name: 'Tubi', tier: 'free-ads', kinds: ['movie', 'tv', 'anime'],
    cost: 'Free with ad breaks, no card', offline: 'Streaming only',
    home: 'https://tubitv.com/movies', deepSearch: false },
  { id: 'pluto', name: 'Pluto TV', tier: 'free-ads', kinds: ['movie', 'tv', 'anime'],
    cost: 'Free with ad breaks, no account needed', offline: 'Streaming only',
    home: 'https://pluto.tv/', deepSearch: false },
  { id: 'roku', name: 'The Roku Channel', tier: 'free-ads', kinds: ['movie', 'tv'],
    cost: 'Free with ad breaks', offline: 'Streaming only',
    home: 'https://therokuchannel.roku.com/', deepSearch: false },
  { id: 'plex', name: 'Plex (free section)', tier: 'free-ads', kinds: ['movie', 'tv'],
    cost: 'Free titles carry ads; check the title says Free', offline: 'Streaming only for free titles',
    home: 'https://watch.plex.tv/', deepSearch: false },
  { id: 'retrocrush', name: 'RetroCrush', tier: 'free-ads', kinds: ['anime'],
    cost: 'Classic anime free with ads (US/Canada)', offline: 'Streaming only',
    home: 'https://www.retrocrush.tv/', deepSearch: false },
  { id: 'kanopy', name: 'Kanopy', tier: 'library', kinds: ['movie', 'tv'],
    cost: 'Free, no ads, with a participating library card (monthly tickets vary)',
    offline: 'Streaming only',
    home: 'https://www.kanopy.com/', deepSearch: false },
  { id: 'hoopla', name: 'hoopla', tier: 'library', kinds: ['movie', 'tv', 'anime'],
    cost: 'Free, no ads, with a participating library card (monthly borrows vary)',
    offline: 'App downloads for offline where the title allows',
    home: 'https://www.hoopladigital.com/', deepSearch: false },
  { id: 'archive', name: 'Internet Archive', tier: 'public-domain', kinds: ['movie', 'tv'],
    cost: 'Free; check the item licence says public domain / CC before keeping a copy',
    offline: 'Download only items whose licence allows it',
    home: 'https://archive.org/details/movies', deepSearch: true },
  { id: 'youtube', name: 'YouTube (official uploads)', tier: 'free-ads', kinds: ['movie', 'tv', 'anime'],
    cost: 'Some full titles free with ads from the rights holder; trailers are not the film',
    offline: 'Only via YouTube Premium / your own uploads',
    home: 'https://www.youtube.com/', deepSearch: true },
  { id: 'crunchyroll', name: 'Crunchyroll', tier: 'official-paid', kinds: ['anime'],
    cost: 'Paid subscription for current seasons', offline: 'App downloads on paid plans',
    home: 'https://www.crunchyroll.com/', deepSearch: false },

  { id: 'owned', name: 'Your own shelf', tier: 'owned', kinds: ['movie', 'tv', 'anime'],
    cost: 'Already yours: discs, bought downloads, your own files — check here first',
    offline: 'Fully offline; it is on your shelf or drive',
    home: '', deepSearch: false },
  { id: 'antenna', name: 'Antenna (over the air)', tier: 'free-ads', kinds: ['movie', 'tv'],
    cost: 'Free broadcast TV with an antenna; no subscription, no account',
    offline: 'Live broadcast; record only with your own DVR where allowed',
    home: 'https://www.fcc.gov/consumers/guides/antenna-tv', deepSearch: false },
  { id: 'pbs', name: 'PBS', tier: 'free-ads', kinds: ['movie', 'tv'],
    cost: 'Much is free to stream (US); Passport is the paid member tier',
    offline: 'Streaming; downloads only where the app offers them',
    home: 'https://www.pbs.org/', deepSearch: false },
  { id: 'school-library', name: 'School / institution library', tier: 'library', kinds: ['movie', 'tv', 'anime'],
    cost: 'Free through a school or institution you belong to — ask its library what film services it licenses',
    offline: 'Depends on the service; ask before you rely on it offline',
    home: '', deepSearch: false },
  { id: 'creator', name: 'Creator-direct (official channel / Patreon)', tier: 'creator', kinds: ['movie', 'tv', 'anime'],
    cost: 'Free or paid direct from the maker; only the creator\'s own page counts',
    offline: 'Only downloads the creator themselves offers',
    home: 'https://www.patreon.com/', deepSearch: false },
  { id: 'apple-tv-store', name: 'Apple TV (rent / buy)', tier: 'rent-buy', kinds: ['movie', 'tv'],
    cost: 'Rent or buy per title; no subscription needed',
    offline: 'Purchases/rentals download in the app within its window',
    home: 'https://tv.apple.com/', deepSearch: false },
  { id: 'prime-rent', name: 'Prime Video (rent / buy)', tier: 'rent-buy', kinds: ['movie', 'tv', 'anime'],
    cost: 'Rent or buy per title; check it does not say subscription-only',
    offline: 'App downloads within the rental window / for purchases',
    home: 'https://www.amazon.com/gp/video/storefront', deepSearch: false },
  { id: 'fandango', name: 'Fandango at Home (rent / buy)', tier: 'rent-buy', kinds: ['movie', 'tv', 'anime'],
    cost: 'Rent or buy per title; some titles free with ads',
    offline: 'App downloads for purchases/rentals within their window',
    home: 'https://athome.fandango.com/', deepSearch: false },
  { id: 'netflix', name: 'Netflix (your subscription)', tier: 'official-paid', kinds: ['movie', 'tv', 'anime'],
    cost: 'Paid subscription; only counts if you already pay for it',
    offline: 'App downloads on plans that allow them',
    home: 'https://www.netflix.com/', deepSearch: false },
  { id: 'disney', name: 'Disney+ (your subscription)', tier: 'official-paid', kinds: ['movie', 'tv', 'anime'],
    cost: 'Paid subscription; only counts if you already pay for it',
    offline: 'App downloads on paid plans',
    home: 'https://www.disneyplus.com/', deepSearch: false },
  { id: 'max', name: 'Max (your subscription)', tier: 'official-paid', kinds: ['movie', 'tv', 'anime'],
    cost: 'Paid subscription; only counts if you already pay for it',
    offline: 'App downloads on plans that allow them',
    home: 'https://www.max.com/', deepSearch: false },
  { id: 'hulu', name: 'Hulu (your subscription)', tier: 'official-paid', kinds: ['movie', 'tv', 'anime'],
    cost: 'Paid subscription; only counts if you already pay for it',
    offline: 'App downloads on plans that allow them',
    home: 'https://www.hulu.com/', deepSearch: false },
  { id: 'paramount', name: 'Paramount+ (your subscription)', tier: 'official-paid', kinds: ['movie', 'tv'],
    cost: 'Paid subscription; only counts if you already pay for it',
    offline: 'App downloads on paid plans',
    home: 'https://www.paramountplus.com/', deepSearch: false },
  { id: 'peacock', name: 'Peacock (your subscription)', tier: 'official-paid', kinds: ['movie', 'tv'],
    cost: 'Paid subscription; only counts if you already pay for it',
    offline: 'App downloads on paid plans',
    home: 'https://www.peacocktv.com/', deepSearch: false },
  { id: 'hidive', name: 'HIDIVE', tier: 'official-paid', kinds: ['anime'],
    cost: 'Paid subscription for its anime catalogue',
    offline: 'App downloads on paid plans',
    home: 'https://www.hidive.com/', deepSearch: false },
];

const ALLOWED_HOSTS = new Set(WATCH_PROVIDERS.filter((p) => p.home).map((p) => new URL(p.home).hostname));

export interface WatchRoute extends WatchProvider { url: string; step: string }

export function cleanTitle(raw: string): string {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 160);
}

/** Ranked legal routes for one title. Empty title = browse routes. */
export function routesFor(rawTitle: string, kind: WatchKind, ownedTitles: string[] = []): WatchRoute[] {
  const title = cleanTitle(rawTitle);
  const tierRank: Record<RouteTier, number> = {
    owned: 0, 'free-ads': 1, library: 2, 'public-domain': 3,
    creator: 4, 'rent-buy': 5, 'official-paid': 6,
  };
  return WATCH_PROVIDERS
    .filter((p) => p.kinds.includes(kind))
    .sort((a, b) => tierRank[a.tier] - tierRank[b.tier])
    .map((p) => {
      let url = p.home;
      if (title && p.id === 'archive') {
        url = 'https://archive.org/search?query=' +
          encodeURIComponent(`"${title}" AND mediatype:movies`);
      } else if (title && p.id === 'youtube') {
        url = 'https://www.youtube.com/results?search_query=' +
          encodeURIComponent(`${title} full movie official`);
      }
      const step = !p.home
        ? (p.id === 'owned'
          ? (title && matchOwned(title, ownedTitles)
            ? `You own “${title}” — it is on your shelf list, watch it offline`
            : `Manual check: look on your own shelf/drive for “${title || 'it'}”, or add it to your shelf list below`)
          : `Ask your school/institution library about “${title || 'it'}”`)
        : !title
          ? `Browse ${p.name}`
          : p.deepSearch
            ? `Opens ${p.name} search for “${title}”`
            : `Opens ${p.name} home page (manual search there — AnF cannot see its catalogue)`;
      return { ...p, url, step };
    })
    .filter((r) => !r.url || ALLOWED_HOSTS.has(new URL(r.url).hostname));
}

// --- Subscription audit: what cancelling actually saves ---------------

export interface Subscription { name: string; monthly: number; usedThisMonth: boolean }

export function auditSubscriptions(subs: Subscription[]) {
  const clean = (Array.isArray(subs) ? subs : [])
    .map((s) => ({
      name: cleanTitle(s?.name ?? ''),
      monthly: Math.max(0, Math.min(10000, Number(s?.monthly) || 0)),
      usedThisMonth: Boolean(s?.usedThisMonth),
    }))
    .filter((s) => s.name);
  const monthlyTotal = clean.reduce((n, s) => n + s.monthly, 0);
  const idle = clean.filter((s) => !s.usedThisMonth);
  const idleMonthly = idle.reduce((n, s) => n + s.monthly, 0);
  return {
    count: clean.length,
    monthlyTotal,
    yearlyTotal: monthlyTotal * 12,
    idle,
    idleMonthly,
    idleYearly: idleMonthly * 12,
  };
}

// --- Watchlist (local only) --------------------------------------------

export const WATCH_STORAGE_KEY = 'anf-legal-watch-v1';
export type WatchStatus = 'want' | 'watching' | 'done';
/** Why this entry is on the shelf: the user owns it, watches it under a
 *  licence/subscription/library route, or has not decided yet. */
export type WatchBasis = 'own' | 'licensed' | 'undecided';
export interface WatchItem {
  title: string; kind: WatchKind; done: boolean; status: WatchStatus;
  basis: WatchBasis;
  /** User-pasted where-to-watch link, validated to an official provider
   *  host (see validateWhereToWatch); '' when none. Never an index or
   *  unofficial source: unknown hosts are refused, not stored. */
  link: string;
}

export interface WhereToWatchVerdict {
  ok: boolean; url: string; host: string; providerName: string; reason: string;
  /** True when the official host also carries user-uploaded content, so
   *  an official host alone does not prove the upload is licensed. */
  ugc: boolean;
}

const UGC_PROVIDER_IDS = new Set(['youtube', 'archive', 'creator']);
const REDIRECT_PARAMS = new Set(['redirect', 'redirect_to', 'next', 'url', 'return',
  'return_to', 'returnto', 'continue', 'dest', 'destination', 'target', 'goto',
  'out', 'link', 'u', 'r']);

/** Validate a user-pasted where-to-watch link. Only https links whose
 *  host exactly matches an official provider host already allowlisted
 *  above are accepted — no subdomains, no bare-domain variants, no
 *  explicit port, no embedded sign-in, and no redirect-style query
 *  parameters that could bounce the open elsewhere. Anything else is
 *  refused with a plain reason and is never stored. Empty input is
 *  fine: it just means no link. */
export function validateWhereToWatch(raw: string): WhereToWatchVerdict {
  const fail = (host: string, reason: string): WhereToWatchVerdict =>
    ({ok: false, url: '', host, providerName: '', reason, ugc: false});
  const text = String(raw ?? '').trim();
  if (!text) return {ok: true, url: '', host: '', providerName: '', reason: 'No link.', ugc: false};
  if (text.length > 500) return fail('', 'Link is too long to store.');
  let u: URL;
  try { u = new URL(text); } catch {
    return fail('', 'That is not a complete link. Paste the full https link from the official title page.');
  }
  const host = u.hostname.toLowerCase();
  if (u.protocol !== 'https:')
    return fail(host, 'Only https links from official sites are kept here.');
  if (u.username || u.password)
    return fail(host, 'Links with a sign-in embedded are refused; paste the plain title-page link.');
  if (u.port)
    return fail(host, 'Links with an explicit port are refused; paste the plain title-page link.');
  for (const key of u.searchParams.keys()) {
    if (REDIRECT_PARAMS.has(key.toLowerCase()))
      return fail(host, 'Links carrying a redirect parameter are refused; paste the plain title-page link.');
  }
  const provider = WATCH_PROVIDERS.find((p) => p.home &&
    host === new URL(p.home).hostname.toLowerCase());
  if (!provider)
    return fail(host, `${host} is not exactly one of the official service hosts on this shelf, so the link was not saved. ` +
      'Paste a title-page link from a service listed in the legal routes above.');
  const ugc = UGC_PROVIDER_IDS.has(provider.id);
  return {ok: true, url: u.toString(), host, providerName: provider.name, ugc,
    reason: ugc
      ? `Official ${provider.name} host, but that host also carries user uploads — ` +
        'the host alone does not prove this upload is licensed; check it is the rights holder.'
      : `Official ${provider.name} link.`};
}
export function nextWatchStatus(s: WatchStatus): WatchStatus {
  return s === 'want' ? 'watching' : s === 'watching' ? 'done' : 'want';
}
export interface WatchStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export const WATCHLIST_CAP = 200;

export function normalizeWatchlist(raw: unknown): WatchItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: WatchItem[] = [];
  for (const r of raw) {
    const title = cleanTitle((r as WatchItem)?.title ?? '');
    const kind = (['movie', 'tv', 'anime'] as const).includes((r as WatchItem)?.kind)
      ? (r as WatchItem).kind : 'movie';
    const key = `${kind}:${title.toLowerCase()}`;
    if (!title || seen.has(key)) continue;
    seen.add(key);
    const status: WatchStatus = (['want', 'watching', 'done'] as const).includes((r as WatchItem)?.status)
      ? (r as WatchItem).status : ((r as WatchItem)?.done ? 'done' : 'want');
    const basis: WatchBasis = (['own', 'licensed', 'undecided'] as const).includes((r as WatchItem)?.basis)
      ? (r as WatchItem).basis : 'undecided';
    // A stored link that no longer validates is dropped, never opened.
    const link = validateWhereToWatch(String((r as WatchItem)?.link ?? '')).url;
    out.push({ title, kind, done: status === 'done', status, basis, link });
    if (out.length >= WATCHLIST_CAP) break;
  }
  return out;
}

export function loadWatchlist(store: WatchStore): WatchItem[] {
  try { return normalizeWatchlist(JSON.parse(store.getItem(WATCH_STORAGE_KEY) ?? '[]')); }
  catch { return []; }
}
export function saveWatchlist(store: WatchStore, items: WatchItem[]): void {
  store.setItem(WATCH_STORAGE_KEY, JSON.stringify(normalizeWatchlist(items)));
}

/** Add one entry, or update basis/link on the existing entry with the
 *  same title+kind. A refused link refuses the whole add (nothing is
 *  silently saved without it) and the reason says why. */
export function addWatchItem(items: WatchItem[], input: {
  title: string; kind: WatchKind; basis?: WatchBasis; link?: string;
}): {items: WatchItem[]; added: boolean; updated: boolean; reason: string} {
  const title = cleanTitle(input.title);
  if (!title) return {items: normalizeWatchlist(items), added: false, updated: false,
    reason: 'Type a title first.'};
  const verdict = validateWhereToWatch(input.link ?? '');
  if (!verdict.ok) return {items: normalizeWatchlist(items), added: false, updated: false,
    reason: verdict.reason};
  const basis: WatchBasis = (['own', 'licensed', 'undecided'] as const).includes(input.basis as WatchBasis)
    ? input.basis as WatchBasis : 'undecided';
  const clean = normalizeWatchlist(items);
  const existing = clean.find((i) => i.kind === input.kind &&
    i.title.toLowerCase() === title.toLowerCase());
  if (existing) {
    existing.basis = basis;
    if (verdict.url) existing.link = verdict.url;
    return {items: clean, added: false, updated: true,
      reason: `“${existing.title}” was already on the watchlist; its basis${verdict.url ? ' and link' : ''} updated.`};
  }
  if (clean.length >= WATCHLIST_CAP)
    return {items: clean, added: false, updated: false,
      reason: `Watchlist is full (${WATCHLIST_CAP} entries) — remove one before adding “${title}”. Nothing was added.`};
  clean.push({title, kind: input.kind, done: false, status: 'want', basis, link: verdict.url});
  return {items: normalizeWatchlist(clean), added: true, updated: false,
    reason: `Added “${title}” (${basis === 'own' ? 'you own it' : basis === 'licensed'
      ? 'licensed route' : 'basis not decided'}${verdict.url ? `, ${verdict.providerName} link kept${verdict.ugc ? ' (user uploads possible on that host — check it is the rights holder)' : ''}` : ''}).`};
}

export function filterWatchlist(items: WatchItem[],
    filter: {basis?: WatchBasis | 'all'; status?: WatchStatus | 'all'} = {}): WatchItem[] {
  return normalizeWatchlist(items).filter((i) =>
    (!filter.basis || filter.basis === 'all' || i.basis === filter.basis) &&
    (!filter.status || filter.status === 'all' || i.status === filter.status));
}

export function watchlistCounts(items: WatchItem[]) {
  const clean = normalizeWatchlist(items);
  return {
    total: clean.length,
    own: clean.filter((i) => i.basis === 'own').length,
    licensed: clean.filter((i) => i.basis === 'licensed').length,
    undecided: clean.filter((i) => i.basis === 'undecided').length,
    withLink: clean.filter((i) => i.link).length,
  };
}

/** Stable row identity: title+kind. Row actions must address rows by
 *  this key, never by object identity — filtered/normalized lists hold
 *  copies, so identity-based edits silently miss the stored row. */
export function watchKey(item: {title: string; kind: WatchKind}): string {
  return `${item.kind}:${cleanTitle(item.title).toLowerCase()}`;
}

function mutateWatchItem(items: WatchItem[], key: string,
    change: (item: WatchItem) => void): {items: WatchItem[]; changed: boolean} {
  const clean = normalizeWatchlist(items);
  const item = clean.find((i) => watchKey(i) === key);
  if (!item) return {items: clean, changed: false};
  change(item);
  item.done = item.status === 'done';
  return {items: clean, changed: true};
}

export function removeWatchItem(items: WatchItem[], key: string) {
  const clean = normalizeWatchlist(items);
  const next = clean.filter((i) => watchKey(i) !== key);
  return {items: next, changed: next.length !== clean.length};
}

export function setWatchStatus(items: WatchItem[], key: string, status: WatchStatus) {
  return mutateWatchItem(items, key, (i) => { i.status = status; });
}

export function cycleWatchStatus(items: WatchItem[], key: string) {
  return mutateWatchItem(items, key, (i) => { i.status = nextWatchStatus(i.status); });
}

export function setWatchBasis(items: WatchItem[], key: string, basis: WatchBasis) {
  return mutateWatchItem(items, key, (i) => { i.basis = basis; });
}

export function clearWatchLink(items: WatchItem[], key: string) {
  return mutateWatchItem(items, key, (i) => { i.link = ''; });
}

export const SUBS_STORAGE_KEY = 'anf-legal-watch-subs-v1';
export function normalizeSubscriptions(raw: unknown): Subscription[] {
  if (!Array.isArray(raw)) return [];
  return (raw as Subscription[]).map((x) => ({
    name: cleanTitle(x?.name ?? ''),
    monthly: Math.max(0, Math.min(10000, Number(x?.monthly) || 0)),
    usedThisMonth: Boolean(x?.usedThisMonth),
  })).filter((x) => x.name).slice(0, 100);
}
export function loadSubscriptions(store: WatchStore): Subscription[] {
  try { return normalizeSubscriptions(JSON.parse(store.getItem(SUBS_STORAGE_KEY) ?? '[]')); }
  catch { return []; }
}
export function saveSubscriptions(store: WatchStore, subs: Subscription[]): void {
  store.setItem(SUBS_STORAGE_KEY, JSON.stringify(normalizeSubscriptions(subs)));
}

// --- Owned shelf (local only): titles the user already owns ----------
export const OWNED_STORAGE_KEY = 'anf-legal-watch-owned-v1';
export function normalizeOwned(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>(); const out: string[] = [];
  for (const r of raw) {
    const t = cleanTitle(String(r ?? ''));
    const k = t.toLowerCase();
    if (!t || seen.has(k)) continue;
    seen.add(k); out.push(t);
    if (out.length >= 500) break;
  }
  return out;
}
export function loadOwned(store: WatchStore): string[] {
  try { return normalizeOwned(JSON.parse(store.getItem(OWNED_STORAGE_KEY) ?? '[]')); }
  catch { return []; }
}
export function saveOwned(store: WatchStore, titles: string[]): void {
  store.setItem(OWNED_STORAGE_KEY, JSON.stringify(normalizeOwned(titles)));
}
/** Exact (case/space-insensitive) owned match. No fuzzy guessing. */
export function matchOwned(title: string, ownedTitles: string[]): boolean {
  const t = cleanTitle(title).toLowerCase();
  return Boolean(t) && normalizeOwned(ownedTitles).some((o) => o.toLowerCase() === t);
}

// --- Internet Archive availability check (the one honest API) --------
// archive.org advancedsearch is a public JSON API. A hit means an item
// with that title exists there; it does NOT prove public-domain status —
// the item licence page is the final check, and the UI says so.
export function archiveSearchApiUrl(title: string): string {
  const q = `title:("${cleanTitle(title).replace(/"/g, '')}") AND mediatype:movies`;
  return 'https://archive.org/advancedsearch.php?q=' + encodeURIComponent(q) +
    '&fl%5B%5D=identifier&fl%5B%5D=title&rows=5&output=json';
}
export interface ArchiveHit { identifier: string; title: string; url: string }
export function parseArchiveHits(json: unknown): ArchiveHit[] {
  const docs = (json as {response?: {docs?: unknown[]}})?.response?.docs;
  if (!Array.isArray(docs)) return [];
  const out: ArchiveHit[] = [];
  for (const d of docs) {
    const id = String((d as ArchiveHit)?.identifier ?? '');
    if (!/^[A-Za-z0-9._-]+$/.test(id)) continue;
    out.push({identifier: id, title: cleanTitle(String((d as ArchiveHit)?.title ?? id)),
      url: 'https://archive.org/details/' + id});
    if (out.length >= 5) break;
  }
  return out;
}
