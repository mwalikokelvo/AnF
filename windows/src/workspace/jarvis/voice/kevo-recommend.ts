/**
 * Simple music recommendation for Kevo.
 * Suggests "something similar" by searching Audius or local patterns.
 * Builds on existing audius-search.
 */

import { searchAudiusTracks } from './audius-search';

export async function recommendSimilar(seed: string, limit = 3): Promise<string> {
  const clean = (seed || '').trim();
  if (!clean) return 'What would you like something similar to, sir?';
  try {
    const results = await searchAudiusTracks(`${clean} similar`, limit);
    if (!results || !results.length) {
      return `I could not find tracks similar to ${clean} right now, sir.`;
    }
    const names = results.map((t: any) => t.title || t.name || 'unknown').slice(0, 3);
    return `Something similar to ${clean}: ${names.join(', ')}. Say play followed by a title to start one, sir.`;
  } catch {
    return `I could not search for recommendations for ${clean}, sir.`;
  }
}
