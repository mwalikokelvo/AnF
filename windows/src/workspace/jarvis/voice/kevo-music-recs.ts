/**
 * Kevo Local Music Recommendations — inspired by Spotify radio/discovery but local-only.
 * No proprietary code. Uses local library metadata (genre, BPM, recent plays) to suggest tracks.
 * Trigger: "recommend music", "play something like this", "music radio", "suggest a song".
 *
 * Observable differences from Spotify:
 * - No cloud personalization, no collaborative filtering across users.
 * - No audio feature analysis (energy/danceability) unless local tags present.
 * - Suggestions stay on device; no streaming or external catalog.
 */
export interface LocalTrack {
  id: string;
  title: string;
  artist?: string;
  genre?: string;
  bpm?: number;
  lastPlayed?: number;
}

export function recommendLocalTracks(
  library: LocalTrack[],
  seed?: Partial<LocalTrack>,
  limit = 3
): LocalTrack[] {
  if (!library.length) return [];
  let candidates = [...library];
  if (seed?.genre) {
    const sameGenre = candidates.filter((t) => t.genre && t.genre.toLowerCase() === seed.genre!.toLowerCase());
    if (sameGenre.length) candidates = sameGenre;
  }
  if (seed?.bpm) {
    candidates.sort((a, b) => Math.abs((a.bpm || 0) - seed.bpm!) - Math.abs((b.bpm || 0) - seed.bpm!));
  } else {
    // Prefer recently played or random mix
    candidates.sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0));
  }
  // Simple shuffle of top candidates
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  return candidates.slice(0, limit);
}

export function formatRecommendations(tracks: LocalTrack[]): string {
  if (!tracks.length) return 'I need a local music library to recommend something.';
  const names = tracks.map((t) => `${t.title}${t.artist ? ' by ' + t.artist : ''}`).join(', ');
  return `From your library, try: ${names}.`;
}
