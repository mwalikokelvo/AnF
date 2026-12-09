/**
 * Kevo: online music discovery by voice.
 * "find new music like Adele", "discover songs about love", "find music like M83".
 * Searches the two no-key catalogues the app already uses — Audius
 * (https://api.audius.co/v1, the Music Hub's streaming provider) and the iTunes
 * Search API (https://itunes.apple.com/search, the catalogue behind podcast
 * search and the Spotube search) — both already in the Tauri CSP `connect-src`,
 * both through the shared `onlineGet` (8 s timeout). Returns up to 3 real
 * discoveries with artist, title and source, de-duplicated; when a service does
 * not answer the other still answers, and when neither does Kevo says so instead
 * of inventing a track. Discovery only: it names tracks, it never claims playback.
 * Canonical pick for audit row 25 (the `grok/kevo-discovery-features` family,
 * rebuilt on the repo's `node:test` runner).
 */
import { onlineGet, type LookupFetch } from './kevo-online';
import { bareRequest } from './kevo-fun';

export interface DiscoveryResult {
  title: string;
  artist: string;
  source: 'Audius' | 'iTunes';
}

const AUDIUS_SEARCH = 'https://api.audius.co/v1/tracks/search';
const ITUNES_SEARCH = 'https://itunes.apple.com/search';

/**
 * "find new music like Adele", "discover songs about love", "find music like M83",
 * "discover new tracks about summer". A qualifier (like / similar to / about / on)
 * is required — bare "discover music" is not a search. Null for anything else,
 * including "play music like this" (recommendations) and "search Spotify for X".
 */
export function parseDiscoveryRequest(lower: string): { query: string } | null {
  const said = bareRequest(lower);
  if (!said) return null;
  const m = /^(?:find|discover|show me|give me)(?: some)? (?:new )?(?:music|songs?|tracks?|artists?)(?: (?:like|similar to|about|on) (.+))$/.exec(said);
  if (!m) return null;
  const query = (m[1] || '').trim();
  return query ? { query } : null;
}

function shapeRows(body: unknown, rowsKey: 'data' | 'results'): Array<Record<string, unknown>> {
  if (!body || typeof body !== 'object') return [];
  const rows = (body as Record<string, unknown>)[rowsKey];
  if (!Array.isArray(rows)) return [];
  return rows.filter((row): row is Record<string, unknown> => !!row && typeof row === 'object' && !Array.isArray(row));
}

async function searchAudiusDiscovery(query: string, fetchFn: LookupFetch | undefined, limit: number): Promise<DiscoveryResult[]> {
  const res = await onlineGet(`${AUDIUS_SEARCH}?query=${encodeURIComponent(query)}&limit=${limit}`, 'Audius discovery', fetchFn);
  if (!res.ok) throw new Error(`Audius discovery did not answer (HTTP ${res.status}).`);
  return shapeRows(await res.json(), 'data')
    .map((row) => {
      const title = typeof row.title === 'string' ? row.title.trim() : '';
      const user = row.user && typeof row.user === 'object' && !Array.isArray(row.user) ? (row.user as Record<string, unknown>) : {};
      const artist = typeof user.name === 'string' && user.name.trim()
        ? user.name.trim()
        : typeof user.handle === 'string' && user.handle.trim()
          ? user.handle.trim()
          : '';
      return { title, artist: artist || 'Unknown artist', source: 'Audius' as const };
    })
    .filter((t) => !!t.title);
}

async function searchITunesDiscovery(query: string, fetchFn: LookupFetch | undefined, limit: number): Promise<DiscoveryResult[]> {
  const res = await onlineGet(
    `${ITUNES_SEARCH}?media=music&entity=song&term=${encodeURIComponent(query)}&limit=${limit}`,
    'iTunes music search',
    fetchFn,
  );
  if (!res.ok) throw new Error(`iTunes music search did not answer (HTTP ${res.status}).`);
  return shapeRows(await res.json(), 'results')
    .map((row) => ({
      title: typeof row.trackName === 'string' ? row.trackName.trim() : '',
      artist: typeof row.artistName === 'string' && row.artistName.trim() ? row.artistName.trim() : 'Unknown artist',
      source: 'iTunes' as const,
    }))
    .filter((t) => !!t.title);
}

/**
 * Discovers new music like `query` from Audius and iTunes, up to `limit`
 * (default 3, capped at 5), Audius first, de-duplicated by title + artist.
 * A service that does not answer is skipped when the other answers; throws when
 * neither answers; returns [] when both answer with nothing.
 */
export async function discoverMusic(query: string, fetchFn?: LookupFetch, limit = 3): Promise<DiscoveryResult[]> {
  const q = query.trim();
  if (!q) return [];
  const capped = Math.max(1, Math.min(limit, 5));
  let lastError: Error | null = null;
  const found: DiscoveryResult[] = [];
  for (const search of [searchAudiusDiscovery, searchITunesDiscovery]) {
    try {
      found.push(...(await search(q, fetchFn, 10)));
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
    if (found.length >= capped) break;
  }
  if (!found.length && lastError) throw lastError;
  const seen = new Set<string>();
  return found
    .filter((t) => {
      const key = `${t.title.toLowerCase()}|${t.artist.toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, capped);
}

/** Spoken answer: up to 3 discoveries with artist, title and source — or an honest "couldn't find any". */
export function formatDiscoveryReply(query: string, results: DiscoveryResult[]): string {
  if (!results.length) return `I couldn't find any new music like ${query}, sir.`;
  const top = results.slice(0, 3);
  const list = top.map((t, i) => `${i + 1}. ${t.title} by ${t.artist} (${t.source})`).join('. ');
  const count = results.length === 1 ? '1 new track' : `${results.length} new tracks`;
  return `I found ${count} like ${query}, sir. ${list}.`;
}
