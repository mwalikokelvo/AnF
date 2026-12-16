/**
 * Hide songs for 30 days from shuffle/random/mix picks.
 * The library entry stays; only pick lists filter them until expiry.
 */

const STORAGE_KEY = 'anf-kevo-hidden-songs';
const HIDE_MS = 30 * 24 * 60 * 60 * 1000;

interface HiddenSong {
  title: string;
  artist?: string;
  hiddenUntil: number;
}

let memoryHidden: HiddenSong[] = [];

function getHidden(): HiddenSong[] {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch {}
  return memoryHidden;
}

function setHidden(list: HiddenSong[]): void {
  memoryHidden = list;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    }
  } catch {}
}

export function hideCurrentSong(title: string, artist?: string): string {
  const cleanTitle = title.trim();
  if (!cleanTitle) return 'Nothing is playing to hide, sir.';
  const now = Date.now();
  const hidden = getHidden().filter((h) => h.hiddenUntil > now);
  hidden.push({ title: cleanTitle, artist, hiddenUntil: now + HIDE_MS });
  setHidden(hidden);
  return 'Hidden for a month.';
}

export function isHidden(title: string, artist?: string): boolean {
  const now = Date.now();
  const hidden = getHidden().filter((h) => h.hiddenUntil > now);
  return hidden.some((h) => h.title.toLowerCase() === title.toLowerCase() && (!h.artist || !artist || h.artist.toLowerCase() === artist.toLowerCase()));
}

export function filterHidden<T extends { title: string; artist?: string }>(tracks: T[]): T[] {
  return tracks.filter((t) => !isHidden(t.title, t.artist));
}
