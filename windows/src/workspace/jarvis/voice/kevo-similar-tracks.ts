/**
 * Local similar-tracks recommendation (Spotify-inspired, pure local metadata).
 * No external API, no proprietary code.
 */
export interface TrackMeta {
  id: string;
  title: string;
  artist?: string;
  genre?: string;
  bpm?: number;
  year?: number;
}

export function findSimilarTracks(seed: TrackMeta, library: TrackMeta[], limit = 5): TrackMeta[] {
  if (!seed || !library?.length) return [];
  const scored = library
    .filter(t => t.id !== seed.id)
    .map(t => {
      let score = 0;
      if (seed.genre && t.genre && seed.genre.toLowerCase() === t.genre.toLowerCase()) score += 40;
      if (seed.artist && t.artist && seed.artist.toLowerCase() === t.artist.toLowerCase()) score += 30;
      if (seed.bpm && t.bpm) {
        const diff = Math.abs(seed.bpm - t.bpm);
        if (diff <= 5) score += 20;
        else if (diff <= 15) score += 10;
      }
      if (seed.year && t.year && Math.abs(seed.year - t.year) <= 5) score += 10;
      return { t, score };
    })
    .filter(s => s.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(s => s.t);
}

export function formatSimilarSpeech(seed: TrackMeta, similar: TrackMeta[]): string {
  if (!similar.length) return `I couldn't find tracks similar to ${seed.title}.`;
  return `Tracks similar to ${seed.title}: ${similar.map(t => `${t.title} by ${t.artist || 'unknown'}`).join(', ')}.`;
}
