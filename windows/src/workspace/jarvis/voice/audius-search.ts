/**
 * Audius free music search for Kevo.
 * Uses the public Audius API (https://api.audius.co/v1) — free, documented, no key required for basic search.
 * Inspired by music capabilities in Siri/Alexa/Google Assistant/OVOS, but reverse-engineered for ideas only.
 * Never copies proprietary code.
 */

export interface AudiusTrack {
  id: string;
  title: string;
  artist: string;
  duration?: number;
  artwork?: string;
  streamUrl?: string;
}

const BASE = 'https://api.audius.co/v1';

/** Search tracks on Audius. Returns up to `limit` results. Fails soft on network errors. */
export async function searchAudiusTracks(query: string, limit = 5): Promise<AudiusTrack[]> {
  if (!query.trim()) return [];
  try {
    const url = `${BASE}/tracks/search?query=${encodeURIComponent(query)}&limit=${limit}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.data || []).map((t: any) => ({
      id: t.id,
      title: t.title || 'Unknown',
      artist: t.user?.name || t.user?.handle || 'Unknown artist',
      duration: t.duration,
      artwork: t.artwork?.['150x150'] || t.artwork?.['480x480'],
      streamUrl: t.id ? `${BASE}/tracks/${t.id}/stream` : undefined,
    }));
  } catch {
    return [];
  }
}

/**
 * A spoken Audius search, as its query, or null: "find me some free tracks
 * by Sauti Sol on Audius", "search Audius for Sauti Sol", "find Sauti Sol on
 * Audius". Naming Audius is what makes it this and not music discovery
 * ("discover new music like Burna Boy") or a plain play request.
 */
export function parseAudiusRequest(lower: string): { query: string } | null {
  const said = lower
    .replace(/[.!?]+$/, '')
    .trim()
    .replace(/^(?:(?:can|could|would|will) you(?: please)?|please)[\s,]+/, '')
    .replace(/[\s,]+(?:please|for me)$/, '');
  const m = /^(?:search|look up) audius for (.+)$/.exec(said)
    || /^(?:find|search for|show me|get me)(?: me)?(?: some)?(?: free)? (?:tracks|songs|music) by (.+?) on audius$/.exec(said)
    || /^(?:find|search for|show me)(?: me)? (.+?) on audius$/.exec(said);
  const query = m?.[1]?.trim().replace(/^(?:some|free)\s+/, '');
  return query ? { query } : null;
}

/** Format results for speech. */
export function formatAudiusResults(tracks: AudiusTrack[]): string {
  if (!tracks.length) return 'No tracks found on Audius.';
  return tracks.map((t, i) => `${i + 1}. ${t.title} by ${t.artist}`).join('. ');
}
