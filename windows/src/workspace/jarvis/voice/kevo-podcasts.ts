/**
 * Kevo: podcast search by voice.
 * "search podcasts for Roman history", "find a podcast about space".
 * Uses the Apple iTunes Search API (https://itunes.apple.com/search, free,
 * documented, no key) — the same catalogue the Music Hub's streaming search
 * already uses, and already in the Tauri CSP `connect-src`. Results are real
 * shows from that catalogue; an empty result says so, nothing is invented.
 * Every fetch goes through the shared `onlineGet` (8 s timeout).
 */
import { onlineGet, type LookupFetch } from './kevo-online';
import { bareRequest } from './kevo-fun';

export interface PodcastResult {
  collectionName: string;
  artistName?: string;
  feedUrl?: string;
  trackCount?: number;
  collectionViewUrl?: string;
}

const ITUNES_SEARCH = 'https://itunes.apple.com/search';

/**
 * Search podcasts by topic or name. Returns up to `limit` real shows.
 * Throws when the service does not answer (timeout/network); returns []
 * when it answers with no matches, so the caller can say so honestly.
 */
export async function searchPodcasts(query: string, fetchFn?: LookupFetch, limit = 5): Promise<PodcastResult[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `${ITUNES_SEARCH}?media=podcast&entity=podcast&term=${encodeURIComponent(q)}&limit=${Math.max(1, Math.min(limit, 10))}`;
  const res = await onlineGet(url, 'iTunes podcast search', fetchFn);
  if (!res.ok) throw new Error(`iTunes podcast search did not answer (HTTP ${res.status}).`);
  const body = (await res.json()) as unknown;
  if (!body || typeof body !== 'object' || !Array.isArray((body as { results?: unknown }).results)) return [];
  return ((body as { results: unknown[] }).results || [])
    .filter((row): row is Record<string, unknown> => !!row && typeof row === 'object' && !Array.isArray(row))
    .map((row) => ({
      collectionName: typeof row.collectionName === 'string' && row.collectionName.trim() ? row.collectionName.trim() : 'Untitled podcast',
      artistName: typeof row.artistName === 'string' && row.artistName.trim() ? row.artistName.trim() : undefined,
      feedUrl: typeof row.feedUrl === 'string' && row.feedUrl.trim() ? row.feedUrl.trim() : undefined,
      trackCount: typeof row.trackCount === 'number' && Number.isFinite(row.trackCount) ? row.trackCount : undefined,
      collectionViewUrl: typeof row.collectionViewUrl === 'string' && row.collectionViewUrl.trim() ? row.collectionViewUrl.trim() : undefined,
    }))
    .slice(0, Math.max(1, Math.min(limit, 10)));
}

/** "search podcasts for X", "find a podcast about X", "podcasts about X". Null for anything else. */
export function parsePodcastSearchRequest(lower: string): string | null {
  const said = bareRequest(lower);
  const m =
    /^(?:search (?:the )?(?:podcasts?|for podcasts?) (?:for|about|on) |find (?:a |some )?podcasts? (?:about|on) |search for (?:a |some )?podcasts? (?:about|on) |look for (?:a |some )?podcasts? (?:about|on) |podcasts? (?:about|on) )(.+?)$/.exec(
      said,
    );
  if (!m) return null;
  const query = m[1].trim();
  return query ? query : null;
}

/** Spoken answer: the top 3 shows, or an honest "couldn't find any". */
export function formatPodcastSearchReply(query: string, results: PodcastResult[]): string {
  if (!results.length) return `I couldn't find any podcasts about ${query}, sir.`;
  const top = results.slice(0, 3);
  const list = top
    .map((show, i) => `${i + 1}. ${show.collectionName}${show.artistName ? ` by ${show.artistName}` : ''}`)
    .join('. ');
  const count = results.length === 1 ? '1 podcast' : `${results.length} podcasts`;
  return `I found ${count} about ${query}, sir. ${list}.`;
}
