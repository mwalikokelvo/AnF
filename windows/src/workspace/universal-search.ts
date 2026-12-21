/**
 * Universal search (Ctrl+K) and source ranking shared by every music search.
 * Ad-free sources (local library, Subsonic, Audius, Internet Archive, LibriVox,
 * podcasts, radio) always come before YouTube; other sources sit in between.
 */
export type UniversalKind = 'song' | 'playlist' | 'audiobook' | 'podcast' | 'radio' | 'note';
export type UniversalHit = { kind: UniversalKind; title: string; subtitle?: string; source: string; id?: string; play: () => unknown };

const AD_FREE_SOURCES = new Set(['local', 'subsonic', 'audius', 'archive', 'audiobook', 'librivox', 'podcast', 'radio']);

/** 0 = ad-free, 1 = other sources, 2 = YouTube. */
export function sourceTier(item: { source?: string; id?: string }): number {
  const source = item.source || '', id = item.id || '';
  if (source === 'youtube' || id.startsWith('yt:') || id.startsWith('stream:yt:')) return 2;
  return AD_FREE_SOURCES.has(source) ? 0 : 1;
}

/** Stable sort: ad-free first, YouTube last, original order kept inside each tier. */
export function rankAdFreeFirst<T extends { source?: string; id?: string }>(items: readonly T[]): T[] {
  return items.map((item, i) => ({ item, i, tier: sourceTier(item) })).sort((a, b) => a.tier - b.tier || a.i - b.i).map(x => x.item);
}

export const UNIVERSAL_GROUPS: { kind: UniversalKind; label: string }[] = [
  { kind: 'song', label: 'Songs' },
  { kind: 'playlist', label: 'Playlists' },
  { kind: 'audiobook', label: 'Audiobooks' },
  { kind: 'podcast', label: 'Podcasts' },
  { kind: 'radio', label: 'Radio' },
  { kind: 'note', label: 'Notes' },
];

/** Groups hits in the fixed order above, ranks each group ad-free first and caps it (notes keep a longer list). */
export function groupUniversalHits<T extends { kind: UniversalKind; source?: string; id?: string }>(hits: readonly T[], perGroup = 8, notes = 100): { kind: UniversalKind; label: string; hits: T[] }[] {
  return UNIVERSAL_GROUPS
    .map(g => ({ ...g, hits: rankAdFreeFirst(hits.filter(h => h.kind === g.kind)).slice(0, g.kind === 'note' ? notes : perGroup) }))
    .filter(g => g.hits.length > 0);
}

/** A streaming result is an audiobook when it comes from the audiobook search, otherwise a song. */
export function streamHitKind(source?: string): 'song' | 'audiobook' {
  return source === 'audiobook' ? 'audiobook' : 'song';
}

const SOURCE_LABELS: Record<string, string> = {
  local: 'Library', subsonic: 'Subsonic', audius: 'Audius', archive: 'Internet Archive', audiobook: 'LibriVox',
  podcast: 'Podcast', radio: 'Live radio', youtube: 'YouTube', spotify: 'iTunes', spotube: 'iTunes', custom: 'Link',
};
export function sourceLabel(source: string): string {
  return SOURCE_LABELS[source] || source;
}

/** Ctrl+K search scope. Online is opt-in per call: typing must never send the query anywhere. */
export type UniversalSearchOptions = { online?: boolean };

/**
 * The only network leg of universal search. Runs the streaming and radio
 * lookups solely when the caller explicitly asked for online results AND
 * the user has online lookups on; otherwise the lookup functions are not
 * called at all, so the query stays on this device. A failing source drops
 * out without losing the other.
 */
export async function fetchOnlineUniversal<S, R>(
  options: UniversalSearchOptions | undefined,
  lookupsEnabled: boolean,
  searchStreams: () => Promise<S[]>,
  searchRadio: () => Promise<R[]>,
): Promise<{ streams: S[]; stations: R[] }> {
  if (!options?.online || !lookupsEnabled) return { streams: [], stations: [] };
  const [streams, stations] = await Promise.allSettled([searchStreams(), searchRadio()]);
  return {
    streams: streams.status === 'fulfilled' ? streams.value : [],
    stations: stations.status === 'fulfilled' ? stations.value : [],
  };
}
