// Hide a song for a month: local-only, expires on its own, never deletes
// the track. Storage is injected so tests (and hostile stored data) can
// drive it without a browser.
export interface HiddenSong { id: string; title: string; hiddenAt: number; until: number; }
export const HIDDEN_SONGS_KEY = 'anf.hiddenSongs.v1';
export const HIDE_DAYS_DEFAULT = 30;
const MAX = 2000, DAY = 86400000;
const clean = (v: unknown, n: number) => typeof v === 'string' ? v.slice(0, n) : '';
export function parseHiddenSongs(raw: string | null, now: number): HiddenSong[] {
  if (!raw || raw.length > 500000) return [];
  let data: unknown; try { data = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(data)) return [];
  const seen = new Set<string>(); const out: HiddenSong[] = [];
  for (const row of data.slice(0, MAX)) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const id = clean(r.id, 500); const until = Number(r.until); const hiddenAt = Number(r.hiddenAt);
    if (!id || seen.has(id) || !Number.isFinite(until) || until <= now) continue;
    seen.add(id);
    out.push({ id, title: clean(r.title, 300) || id, hiddenAt: Number.isFinite(hiddenAt) ? hiddenAt : now, until });
  }
  return out.sort((a, b) => a.until - b.until);
}
export function hideSong(list: HiddenSong[], id: string, title: string, now: number, days = HIDE_DAYS_DEFAULT): HiddenSong[] {
  const d = Math.min(365, Math.max(1, Math.floor(days) || HIDE_DAYS_DEFAULT));
  const rest = list.filter((s) => s.id !== id && s.until > now);
  return [...rest, { id: String(id).slice(0, 500), title: String(title || id).slice(0, 300), hiddenAt: now, until: now + d * DAY }]
    .sort((a, b) => a.until - b.until).slice(-MAX);
}
export function unhideSong(list: HiddenSong[], id: string): HiddenSong[] { return list.filter((s) => s.id !== id); }
export function isHidden(list: HiddenSong[], id: string, now: number): boolean {
  return list.some((s) => s.id === id && s.until > now);
}
export function visibleTracks<T extends { id: string }>(tracks: T[], list: HiddenSong[], now: number): T[] {
  const ids = new Set(list.filter((s) => s.until > now).map((s) => s.id));
  return tracks.filter((t) => !ids.has(t.id));
}
export interface KeyValueStorage { getItem(k: string): string | null; setItem(k: string, v: string): void; }
export function loadHiddenSongs(storage: KeyValueStorage, now = Date.now()): HiddenSong[] {
  try { return parseHiddenSongs(storage.getItem(HIDDEN_SONGS_KEY), now); } catch { return []; }
}
/** Returns false when storage refused — caller must not claim it saved. */
export function saveHiddenSongs(storage: KeyValueStorage, list: HiddenSong[]): boolean {
  try { storage.setItem(HIDDEN_SONGS_KEY, JSON.stringify(list.slice(0, MAX))); return true; } catch { return false; }
}
