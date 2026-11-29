/**
 * Kevo Music Discover — “play something like X” using free Audius search.
 * No proprietary Spotify code; uses documented open APIs.
 */
export async function findSimilarTracks(seed: string, limit = 3): Promise<string[]> {
  try {
    const url = `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(seed)}&app_name=AnF`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Audius search failed');
    const data = await res.json();
    const titles = (data.data || []).slice(0, limit).map((t: any) => t.title);
    return titles;
  } catch {
    return [];
  }
}

export function formatDiscoverResult(seed: string, titles: string[]): string {
  if (!titles.length) return `I could not find tracks similar to ${seed} right now, sir.`;
  return `Here are some tracks like ${seed}, sir: ${titles.join(', ')}. Say play followed by a title to start one.`;
}
