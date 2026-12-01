/**
 * Local music listening stats (Spotify-inspired "top tracks / artists" from your own library history).
 * Uses existing Music Hub listening history if available; falls back to a simple message.
 * No external service, fully private.
 */

export interface ListenEvent {
  trackId: string;
  title: string;
  artist: string;
  playedAt: number;
  durationMs?: number;
}

export interface MusicStats {
  topArtists: { artist: string; plays: number }[];
  topTracks: { title: string; artist: string; plays: number }[];
  totalPlays: number;
  recentArtist?: string;
}

export function computeMusicStats(history: ListenEvent[]): MusicStats {
  const artistCount = new Map<string, number>();
  const trackCount = new Map<string, { title: string; artist: string; plays: number }>();
  for (const e of history) {
    const a = e.artist.trim() || 'Unknown';
    artistCount.set(a, (artistCount.get(a) ?? 0) + 1);
    const key = `${e.title}|${a}`;
    const existing = trackCount.get(key);
    if (existing) existing.plays += 1;
    else trackCount.set(key, { title: e.title, artist: a, plays: 1 });
  }
  const topArtists = [...artistCount.entries()]
    .map(([artist, plays]) => ({ artist, plays }))
    .sort((a, b) => b.plays - a.plays)
    .slice(0, 5);
  const topTracks = [...trackCount.values()].sort((a, b) => b.plays - a.plays).slice(0, 5);
  return {
    topArtists,
    topTracks,
    totalPlays: history.length,
    recentArtist: history[0]?.artist,
  };
}

export function formatMusicStats(stats: MusicStats): string {
  if (!stats.totalPlays) return 'I have no listening history yet. Play some music and I can tell you your top artists.';
  const artists = stats.topArtists.map((a) => `${a.artist} (${a.plays})`).join(', ');
  const tracks = stats.topTracks.map((t) => `${t.title} by ${t.artist}`).join('; ');
  return `You have ${stats.totalPlays} plays. Top artists: ${artists}. Top tracks: ${tracks}.`;
}
