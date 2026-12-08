/**
 * Kevo football scores via ESPN's no-key scoreboard API (Premier League).
 * Canonical pick for audit row 13 was grok/kevo-news-sports-briefing, but
 * its endpoint is a static 2024-25 season file — historical data, not live
 * scores — so it was reworked onto ESPN's scoreboard, verified live from
 * the sandbox (2026-12-08: 200, real 2026-27 Premier League results), with
 * the shared onlineGet timeout. Scores are never invented: a day with no
 * matches, an empty answer or an unreachable service all say so plainly.
 */

import { onlineGet, type LookupFetch } from './kevo-online';

const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard';

export interface SportScore {
  home: string;
  away: string;
  homeScore?: string;
  awayScore?: string;
  status: 'live' | 'final' | 'scheduled';
  detail: string;
}

export interface SportsResult {
  ok: boolean;
  speech: string;
  scores?: SportScore[];
}

/** "what's the score", "soccer scores", "football scores", "sports update" */
export function isSportsRequest(lower: string): boolean {
  return /\b(?:what'?s|what is) the score\b|\b(?:soccer|football|sports) (?:scores|update)\b|\blive scores\b/.test(lower);
}

function formatDetail(state: string, shortDetail: string): string {
  if (state === 'post') return 'full time';
  if (shortDetail === 'HT') return 'half time';
  const minute = /^(\d+)'/.exec(shortDetail);
  if (state === 'in' && minute) return `${minute[1]} minutes in`;
  if (state === 'pre') return shortDetail ? `starts ${shortDetail}` : 'not started yet';
  return shortDetail || '';
}

function formatScore(score: SportScore): string {
  if (score.homeScore !== undefined && score.awayScore !== undefined) {
    return `${score.home} ${score.homeScore}, ${score.away} ${score.awayScore} — ${score.detail}`;
  }
  return `${score.home} vs ${score.away} — ${score.detail}`;
}

interface EspnEvent {
  competitions?: Array<{
    competitors?: Array<{
      homeAway?: string;
      score?: string;
      team?: { shortDisplayName?: string; displayName?: string };
    }>;
    status?: { type?: { state?: string; shortDetail?: string } };
  }>;
  status?: { type?: { state?: string; shortDetail?: string } };
}

export async function getSportsScores(fetchFn?: LookupFetch, timeoutMs = 8000, limit = 3): Promise<SportsResult> {
  try {
    const res = await onlineGet(ESPN, 'the scores service', fetchFn, undefined, timeoutMs);
    if (!res.ok) return { ok: false, speech: `The scores service answered ${res.status}, sir.` };
    const data = (await res.json()) as { events?: EspnEvent[] };
    const events = Array.isArray(data.events) ? data.events : [];
    if (!events.length) return { ok: false, speech: 'No Premier League matches today, sir.' };
    const scores: SportScore[] = [];
    for (const event of events.slice(0, limit)) {
      const competition = event.competitions?.[0];
      const competitors = competition?.competitors ?? [];
      const home = competitors.find((c) => c.homeAway === 'home');
      const away = competitors.find((c) => c.homeAway === 'away');
      if (!home?.team || !away?.team) continue;
      const status = competition?.status?.type ?? event.status?.type ?? {};
      const state = status.state === 'in' ? 'live' : status.state === 'post' ? 'final' : 'scheduled';
      scores.push({
        home: home.team.shortDisplayName ?? home.team.displayName ?? 'Home',
        away: away.team.shortDisplayName ?? away.team.displayName ?? 'Away',
        homeScore: home.score,
        awayScore: away.score,
        status: state,
        detail: formatDetail(status.state ?? '', status.shortDetail ?? ''),
      });
    }
    if (!scores.length) return { ok: false, speech: 'No Premier League matches today, sir.' };
    return {
      ok: true,
      scores,
      speech: `Premier League scores, sir. ${scores.map(formatScore).join('. ')}.`,
    };
  } catch {
    return { ok: false, speech: 'The scores service did not answer. Check the internet connection, sir.' };
  }
}
