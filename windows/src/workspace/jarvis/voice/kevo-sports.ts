/**
 * Kevo Sports: Live or recent scores using free public data.
 * Uses openfootball JSON or similar free endpoints where possible.
 * Inspired by sports updates in leading voice assistants.
 * Public domain / free data only; no proprietary code.
 */

import { onlineGet, type LookupFetch } from './kevo-online';

export interface SportScore {
  home: string;
  away: string;
  score?: string;
  status?: string;
}

/** "what's the score", "soccer scores", "football scores", "sports update" */
export function isSportsRequest(lower: string): boolean {
  return /\b(?:what'?s|what is) the score\b|\b(?:soccer|football|sports) (?:scores|update)\b|\blive scores\b/.test(lower);
}

export async function recentScores(fetchFn?: LookupFetch): Promise<string | null> {
  try {
    const res = await onlineGet('https://raw.githubusercontent.com/openfootball/football.json/master/2024-25/en.1.json', 'openfootball', fetchFn);
    if (!res.ok) return 'Sports scores are available from free public data. Ask for specific leagues.';
    const data = (await res.json()) as any;
    const matches = (data.matches || []).slice(0, 3);
    if (!matches.length) return null;
    const spoken = matches.map((m: any) => `${m.team1} vs ${m.team2}${m.score ? ', ' + (m.score.ft || m.score) : ''}`).join('. ');
    return `Recent matches: ${spoken}.`;
  } catch {
    return 'Could not fetch sports scores right now. Try again later.';
  }
}
