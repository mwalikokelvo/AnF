/**
 * Local "play similar" — seed-based matching on artist or genre.
 * Reverse-engineered idea from Spotify recommendations (seed tracks/artists)
 * implemented purely against the local library, no network or proprietary API.
 */

export interface LocalTrack {
  id: string;
  title: string;
  artist?: string;
  genre?: string;
  album?: string;
}

export function findSimilarTracks(
  seed: LocalTrack,
  library: LocalTrack[],
  limit = 5
): LocalTrack[] {
  if (!seed || !Array.isArray(library)) return [];
  const artist = (seed.artist || '').toLowerCase().trim();
  const genre = (seed.genre || '').toLowerCase().trim();
  const scored = library
    .filter((t) => t.id !== seed.id)
    .map((t) => {
      let score = 0;
      if (artist && (t.artist || '').toLowerCase() === artist) score += 3;
      if (genre && (t.genre || '').toLowerCase() === genre) score += 2;
      if (seed.album && (t.album || '').toLowerCase() === seed.album.toLowerCase()) score += 1;
      return { t, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.t.title.localeCompare(b.t.title));
  return scored.slice(0, Math.max(1, limit)).map((x) => x.t);
}

export function formatSimilarSpeech(seed: LocalTrack, matches: LocalTrack[]): string {
  if (!matches.length) return `I could not find anything similar to ${seed.title || 'that track'} in your library, sir.`;
  const titles = matches.map((m) => m.title).join(', ');
  return `Similar to ${seed.title || 'the current track'}: ${titles}.`;
}
