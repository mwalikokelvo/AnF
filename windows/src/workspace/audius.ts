// Audius music discovery and streaming provider.
// Free, decentralized music with an official REST API. No user accounts, credentials, or DRM required.

import { PaceGate } from './pace-gate';
import { onlineGet, type LookupFetch } from './jarvis/voice/kevo-online';

export interface AudiusTrack {
  id: string;
  title: string;
  artist: string;
  duration: number;
  artworkUrl?: string;
  genre?: string;
  streamUrl: string;
}

const APP_NAME = 'AnF';
export const DISCOVERY_NODES = [
  'https://discoveryprovider.audius.co/v1',
  'https://discoveryprovider2.audius.co/v1',
  'https://discoveryprovider3.audius.co/v1',
];

export const audiusPaceGate = new PaceGate();

export function audiusStreamUrl(trackId: string, node = DISCOVERY_NODES[0]): string {
  return `${node}/tracks/${encodeURIComponent(trackId)}/stream?app_name=${APP_NAME}`;
}

export function parseAudiusTracks(data: unknown): AudiusTrack[] {
  if (!Array.isArray(data)) return [];
  return data
    .filter((item): item is Record<string, any> => Boolean(item && typeof item === 'object' && item.id))
    .map((item) => ({
      id: String(item.id),
      title: String(item.title || 'Untitled Track'),
      artist: String(item.user?.name || item.user?.handle || 'Unknown Artist'),
      duration: Number(item.duration) || 0,
      artworkUrl: item.artwork?.['480x480'] || item.artwork?.['150x150'] || undefined,
      genre: item.genre ? String(item.genre) : undefined,
      streamUrl: audiusStreamUrl(String(item.id)),
    }));
}

export async function searchAudius(query: string, limit = 20, fetcher: typeof fetch = fetch): Promise<AudiusTrack[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  let lastError: Error | null = null;
  for (const node of DISCOVERY_NODES) {
    if (audiusPaceGate.isCoolingDown(node)) continue;
    try {
      await audiusPaceGate.acquire(node, 100);
      const url = `${node}/tracks/search?query=${encodeURIComponent(trimmed)}&app_name=${APP_NAME}&limit=${limit}`;
      const signal = typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(6000) : undefined;
      const res = await fetcher(url, signal ? { signal } : undefined);
      if (res.ok) {
        const body = (await res.json()) as { data?: unknown };
        return parseAudiusTracks(body?.data);
      }
      if (res.status === 429 || res.status === 503) {
        audiusPaceGate.triggerCooldown(node, 30000);
      }
      lastError = new Error(`Audius node ${node} returned status ${res.status}`);
    } catch (err: any) {
      lastError = err;
    }
  }
  throw lastError || new Error('All Audius discovery nodes failed or are cooling down');
}

export async function trendingAudius(limit = 20, fetcher: typeof fetch = fetch): Promise<AudiusTrack[]> {
  let lastError: Error | null = null;
  for (const node of DISCOVERY_NODES) {
    if (audiusPaceGate.isCoolingDown(node)) continue;
    try {
      await audiusPaceGate.acquire(node, 100);
      const url = `${node}/tracks/trending?app_name=${APP_NAME}&limit=${limit}`;
      const signal = typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(6000) : undefined;
      const res = await fetcher(url, signal ? { signal } : undefined);
      if (res.ok) {
        const body = (await res.json()) as { data?: unknown };
        return parseAudiusTracks(body?.data);
      }
      if (res.status === 429 || res.status === 503) {
        audiusPaceGate.triggerCooldown(node, 30000);
      }
      lastError = new Error(`Audius node ${node} returned status ${res.status}`);
    } catch (err: any) {
      lastError = err;
    }
  }
  throw lastError || new Error('All Audius discovery nodes failed or are cooling down');
}

// ---- Kevo voice search (moved from jarvis/voice/audius-search.ts, Dec 13 consolidation) ----
// Same public Audius API endpoint, timeout and result shape Kevo's voice search always used,
// so spoken replies and returned data are unchanged.

export interface AudiusVoiceTrack {
  id: string;
  title: string;
  artist: string;
  duration?: number;
  artwork?: string;
  streamUrl?: string;
}

const VOICE_BASE = 'https://api.audius.co/v1';

/**
 * Search tracks on Audius. Returns up to `limit` results. A service that
 * does not answer (8 s limit, via the shared `onlineGet`) or answers with
 * an error throws, so callers say so honestly instead of reporting an
 * empty success ("No tracks found") for an outage.
 */
export async function searchAudiusTracks(query: string, limit = 5, fetchFn?: LookupFetch): Promise<AudiusVoiceTrack[]> {
  if (!query.trim()) return [];
  const url = `${VOICE_BASE}/tracks/search?query=${encodeURIComponent(query)}&limit=${limit}`;
  const res = await onlineGet(url, 'Audius', fetchFn);
  if (!res.ok) throw new Error(`Audius answered ${res.status}.`);
  const data = (await res.json()) as { data?: any[] };
  return (data.data || []).map((t: any) => ({
    id: t.id,
    title: t.title || 'Unknown',
    artist: t.user?.name || t.user?.handle || 'Unknown artist',
    duration: t.duration,
    artwork: t.artwork?.['150x150'] || t.artwork?.['480x480'],
    streamUrl: t.id ? `${VOICE_BASE}/tracks/${t.id}/stream` : undefined,
  }));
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
export function formatAudiusResults(tracks: AudiusVoiceTrack[]): string {
  if (!tracks.length) return 'No tracks found on Audius.';
  return tracks.map((t, i) => `${i + 1}. ${t.title} by ${t.artist}`).join('. ');
}
