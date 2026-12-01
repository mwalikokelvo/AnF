/**
 * Kevo local music recommendations / "play something like this".
 * Uses existing Music Hub library metadata (genre, artist) without proprietary Spotify code.
 * Ideas from Spotify radio/recommendations but implemented against local + open sources only.
 */

export interface TrackMeta {
  title: string;
  artist?: string;
  genre?: string;
  album?: string;
}

export interface RecommendResult {
  ok: boolean;
  speech: string;
  suggestions?: TrackMeta[];
}

export function recommendSimilar(current: TrackMeta | null, library: TrackMeta[], limit = 3): RecommendResult {
  if (!current || !current.title) {
    return { ok: false, speech: 'Nothing is playing to base recommendations on, sir.' };
  }
  const genre = (current.genre || '').toLowerCase();
  const artist = (current.artist || '').toLowerCase();
  const scored = library
    .filter(t => t.title !== current.title)
    .map(t => {
      let score = 0;
      if (genre && (t.genre || '').toLowerCase().includes(genre)) score += 2;
      if (artist && (t.artist || '').toLowerCase().includes(artist)) score += 3;
      if ((t.album || '').toLowerCase() === (current.album || '').toLowerCase()) score += 1;
      return { t, score };
    })
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(x => x.t);

  if (!scored.length) {
    return { ok: true, speech: `I could not find similar tracks in your library, sir. Try exploring the Music Hub.`, suggestions: [] };
  }
  const list = scored.map(t => `${t.title}${t.artist ? ` by ${t.artist}` : ''}`).join(', ');
  return { ok: true, speech: `Based on ${current.title}, you might like: ${list}, sir.`, suggestions: scored };
}

export function isRecommendRequest(lower: string): boolean {
  return /\b(recommend|something like|similar to|play more like|music like)\b/.test(lower);
}
