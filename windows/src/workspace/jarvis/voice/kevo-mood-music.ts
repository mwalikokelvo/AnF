/**
 * Kevo Mood-based Music Recommendations
 * Uses Audius public API (already used in AnF) for open music suggestions by mood/genre.
 * Inspired by Spotify recommendations and Alexa music skills. No proprietary code copied.
 * Inputs: mood string (happy, chill, energetic, etc.). Outputs: track suggestions.
 */
export interface MusicRec {
  title: string;
  artist: string;
  mood: string;
}

const MOOD_GENRES: Record<string, string[]> = {
  happy: ['pop', 'dance', 'upbeat'],
  chill: ['ambient', 'lofi', 'jazz'],
  energetic: ['rock', 'electronic', 'hiphop'],
  focus: ['classical', 'ambient', 'instrumental'],
};

export async function recommendByMood(mood: string, limit = 3, fetchFn = fetch): Promise<MusicRec[]> {
  const key = Object.keys(MOOD_GENRES).find(k => mood.toLowerCase().includes(k)) || 'chill';
  const genres = MOOD_GENRES[key];
  const genre = genres[Math.floor(Math.random() * genres.length)];
  try {
    // Audius search endpoint (documented public)
    const url = `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(genre)}&limit=${limit}`;
    const res = await fetchFn(url);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.data || []).slice(0, limit).map((t: any) => ({
      title: t.title || 'Unknown',
      artist: t.user?.name || 'Unknown artist',
      mood: key,
    }));
  } catch {
    return [];
  }
}

export function formatMusicRecs(recs: MusicRec[]): string {
  if (!recs.length) return 'I could not find music recommendations right now, sir.';
  return `For a ${recs[0].mood} mood, try: ` + recs.map(r => `${r.title} by ${r.artist}`).join(', ') + '.';
}
