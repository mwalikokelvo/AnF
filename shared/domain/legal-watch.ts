// Legal Watch Shelf: the honest version of "cancel everything, watch
// free". One title in, ranked legal routes out — free with ads, free
// with a library card, public-domain, or the user's own subscriptions.
// No unofficial aggregators, no downloads except where a service or a
// public-domain licence itself allows them. Pure functions, no network;
// the panel only opens official sites on the user's tap.

export type WatchKind = 'movie' | 'tv' | 'anime';
export type RouteTier = 'free-ads' | 'library' | 'public-domain' | 'official-paid';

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
];

const ALLOWED_HOSTS = new Set(WATCH_PROVIDERS.map((p) => new URL(p.home).hostname));

export interface WatchRoute extends WatchProvider { url: string; step: string }

export function cleanTitle(raw: string): string {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 160);
}

/** Ranked legal routes for one title. Empty title = browse routes. */
export function routesFor(rawTitle: string, kind: WatchKind): WatchRoute[] {
  const title = cleanTitle(rawTitle);
  const tierRank: Record<RouteTier, number> = {
    'free-ads': 0, library: 1, 'public-domain': 2, 'official-paid': 3,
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
      const step = !title
        ? `Browse ${p.name}`
        : p.deepSearch
          ? `Opens ${p.name} search for “${title}”`
          : `Opens ${p.name}; title copied — paste it in its search`;
      return { ...p, url, step };
    })
    .filter((r) => ALLOWED_HOSTS.has(new URL(r.url).hostname));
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
export interface WatchItem { title: string; kind: WatchKind; done: boolean }
export interface WatchStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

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
    out.push({ title, kind, done: Boolean((r as WatchItem)?.done) });
    if (out.length >= 200) break;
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
