/**
 * Kevo Music Recommendations: mood-based suggestions.
 * Inspired by Spotify recommendation endpoints and Alexa/Siri music skills.
 * Uses free Audius search (documented public API) and local library metadata.
 * Never copies proprietary code.
 */

import { searchAudiusTracks, type AudiusTrack } from './audius-search';

export interface MusicRecommendation {
  title: string;
  artist: string;
  reason: string;
  source: 'audius' | 'local';
}

const MOOD_QUERIES: Record<string, string[]> = {
  happy: ['upbeat', 'feel good', 'dance'],
  sad: ['melancholy', 'acoustic', 'ballad'],
  focus: ['lofi', 'ambient', 'instrumental'],
  energetic: ['rock', 'electronic', 'workout'],
  chill: ['chillhop', 'jazz', 'relaxing'],
  default: ['popular', 'trending'],
};

function queriesForMood(mood: string): string[] {
  const key = mood.toLowerCase().trim();
  return MOOD_QUERIES[key] || MOOD_QUERIES.default;
}

/** Recommend tracks for a mood using Audius. */
export async function recommendForMood(mood: string, limit = 3): Promise<MusicRecommendation[]> {
  const queries = queriesForMood(mood);
  const results: MusicRecommendation[] = [];
  for (const q of queries) {
    if (results.length >= limit) break;
    const tracks = await searchAudiusTracks(q, 2);
    for (const t of tracks) {
      if (results.length >= limit) break;
      results.push({
        title: t.title,
        artist: t.artist,
        reason: `Matches ${mood} mood via "${q}"`,
        source: 'audius',
      });
    }
  }
  return results;
}

/** Format recommendations for speech. */
export function formatRecommendations(recs: MusicRecommendation[]): string {
  if (!recs.length) return 'I could not find recommendations right now.';
  const parts = recs.map((r, i) => `${i + 1}. ${r.title} by ${r.artist}`);
  return `Here are some ideas: ${parts.join('; ')}.`;
}
