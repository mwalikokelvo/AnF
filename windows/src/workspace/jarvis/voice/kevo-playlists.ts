/**
 * Voice-created local playlists from the Music Hub library.
 * Inspired by Spotify playlist management (public API patterns only; no proprietary code).
 * Playlists are stored in localStorage / memory for the desktop app.
 */

export type LocalPlaylist = {
  name: string;
  tracks: { title: string; artist?: string; genre?: string }[];
  createdAt: number;
};

const STORAGE_KEY = 'anf-kevo-playlists';

let memoryPlaylists: LocalPlaylist[] = [];

function loadPlaylists(): LocalPlaylist[] {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch {}
  return memoryPlaylists;
}

function savePlaylists(list: LocalPlaylist[]): void {
  memoryPlaylists = list;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    }
  } catch {}
}

export function createPlaylist(name: string, matchingTracks: { title: string; artist?: string; genre?: string }[]): string {
  const cleanName = String(name || '').trim();
  if (!cleanName) return 'What should I call the playlist, sir?';
  const existing = loadPlaylists();
  if (existing.some((p) => p.name.toLowerCase() === cleanName.toLowerCase())) {
    return `You already have a playlist named ${cleanName}, sir.`;
  }
  const playlist: LocalPlaylist = {
    name: cleanName,
    tracks: matchingTracks.slice(0, 50), // reasonable limit
    createdAt: Date.now(),
  };
  savePlaylists([...existing, playlist]);
  const count = playlist.tracks.length;
  return `Created playlist "${cleanName}" with ${count} ${count === 1 ? 'track' : 'tracks'}, sir.`;
}

export function listPlaylists(): string {
  const list = loadPlaylists();
  if (!list.length) return 'You have no playlists yet, sir. Say "create a playlist called Workout from rock songs".';
  return `Your playlists: ${list.map((p) => `${p.name} (${p.tracks.length})`).join(', ')}.`;
}

export function findTracksByGenreOrArtist(library: { title: string; artist?: string; genre?: string }[], query: string): { title: string; artist?: string; genre?: string }[] {
  const q = query.toLowerCase();
  return library.filter((t) =>
    (t.genre && t.genre.toLowerCase().includes(q)) ||
    (t.artist && t.artist.toLowerCase().includes(q)) ||
    (t.title && t.title.toLowerCase().includes(q))
  );
}
