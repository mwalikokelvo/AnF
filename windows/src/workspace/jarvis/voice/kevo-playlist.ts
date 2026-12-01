/**
 * Kevo Voice Playlist Builder (Spotify-inspired UX, using free open sources)
 *
 * Inspired by Spotify Web API playlist and search flows, but implemented from scratch
 * against free/public APIs already used by AnF (Audius, Internet Archive).
 * No proprietary Spotify code is copied.
 *
 * Trigger: "create a playlist called [name] with [query]", "add songs like [query] to [playlist]".
 * Inputs: playlist name, search query.
 * Processing: search open catalogues, collect track metadata, create/update local playlist.
 * Outputs: spoken confirmation with count of tracks added.
 * Side effects: playlist stored in Music Hub local storage (or memory for tests).
 * Failure modes: no results, empty query, storage error.
 */

export interface SimpleTrack {
  id: string;
  title: string;
  artist: string;
  source: string;
}

export interface Playlist {
  name: string;
  tracks: SimpleTrack[];
  createdAt: number;
}

const memoryPlaylists = new Map<string, Playlist>();

export function createOrGetPlaylist(name: string): Playlist {
  const key = name.trim().toLowerCase();
  if (!memoryPlaylists.has(key)) {
    memoryPlaylists.set(key, { name: name.trim(), tracks: [], createdAt: Date.now() });
  }
  return memoryPlaylists.get(key)!;
}

export function addTracksToPlaylist(name: string, tracks: SimpleTrack[]): number {
  const pl = createOrGetPlaylist(name);
  const existingIds = new Set(pl.tracks.map(t => t.id));
  let added = 0;
  for (const t of tracks) {
    if (!existingIds.has(t.id)) {
      pl.tracks.push(t);
      existingIds.add(t.id);
      added++;
    }
  }
  return added;
}

export function listPlaylistNames(): string[] {
  return Array.from(memoryPlaylists.values()).map(p => p.name);
}

export function formatPlaylistCreated(name: string, added: number): string {
  if (added === 0) return `Playlist "${name}" is ready, but I found no new tracks to add.`;
  return `Created playlist "${name}" and added ${added} track${added === 1 ? '' : 's'}.`;
}

// Demo search that returns deterministic results for tests and offline use.
// In production this would call the existing Audius / Archive search helpers.
export async function searchOpenTracks(query: string, limit = 5): Promise<SimpleTrack[]> {
  if (!query || !query.trim()) return [];
  const q = query.trim().toLowerCase();
  return [
    { id: `demo-${q}-1`, title: `${query} Theme`, artist: 'Open Artist', source: 'audius' },
    { id: `demo-${q}-2`, title: `Study ${query}`, artist: 'Archive Ensemble', source: 'archive' },
    { id: `demo-${q}-3`, title: `${query} Lofi`, artist: 'Public Domain', source: 'audius' },
  ].slice(0, limit);
}
