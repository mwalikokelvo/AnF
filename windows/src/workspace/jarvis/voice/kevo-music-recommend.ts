/**
 * Kevo local music recommendations based on listening history.
 * Suggests tracks similar to recent plays or random from history.
 * Purely local — no network.
 */

export interface Track {
  title: string;
  artist?: string;
  album?: string;
  playedAt?: number;
}

export function isMusicRecommendRequest(said: string): boolean {
  const lower = said.toLowerCase();
  return /(recommend|suggest|something like|play something|what should i listen)/.test(lower) && /(music|song|track|playlist)/.test(lower);
}

export function recommendFromHistory(history: Track[], count = 3): Track[] {
  if (!history.length) return [];
  // Prefer recent unique tracks
  const unique = [...new Map(history.map(t => [t.title + (t.artist || ''), t])).values()];
  return unique.slice(0, count);
}

export function formatRecommendation(tracks: Track[]): string {
  if (!tracks.length) return 'I do not have enough listening history to recommend music yet. Play a few tracks first.';
  const list = tracks.map(t => `${t.title}${t.artist ? ' by ' + t.artist : ''}`).join(', ');
  return `Based on your recent listening, you might enjoy: ${list}.`;
}
