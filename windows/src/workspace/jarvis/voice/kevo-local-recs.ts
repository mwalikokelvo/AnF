/**
 * Simple offline local music recommendations based on artist/genre matching.
 * Uses existing local library data; no external calls.
 * Inspired by Spotify-style "more like this" but pure local.
 */

export interface TrackMeta {
  id: string;
  title: string;
  artist?: string;
  genre?: string;
  album?: string;
}

export function recommendSimilar(tracks: TrackMeta[], seed: TrackMeta, limit = 5): TrackMeta[] {
  if (!seed) return [];
  const scored = tracks
    .filter(t => t.id !== seed.id)
    .map(t => {
      let score = 0;
      if (seed.artist && t.artist && t.artist.toLowerCase() === seed.artist.toLowerCase()) score += 10;
      if (seed.genre && t.genre && t.genre.toLowerCase() === seed.genre.toLowerCase()) score += 5;
      if (seed.album && t.album && t.album.toLowerCase() === seed.album.toLowerCase()) score += 3;
      return { t, score };
    })
    .filter(s => s.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(s => s.t);
}

export function formatRecommendations(recs: TrackMeta[]): string {
  if (!recs.length) return 'I could not find similar local tracks, sir.';
  const list = recs.map(r => r.title + (r.artist ? ` by ${r.artist}` : '')).join(', ');
  return `Similar local tracks: ${list}.`;
}
