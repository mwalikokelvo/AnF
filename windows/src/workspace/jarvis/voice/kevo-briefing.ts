/**
 * Kevo Daily Briefing: combines weather, news, and reminders.
 * Uses existing weather and new news/sports modules.
 * Positive capability addition for morning routines.
 */

import { topNews } from './kevo-news';
import { recentScores } from './kevo-sports';
import type { LookupFetch } from './kevo-online';

export async function dailyBriefing(
  weatherSummary?: string | null,
  reminders?: string[],
  fetchFn?: LookupFetch
): Promise<string> {
  const parts: string[] = [];
  if (weatherSummary) parts.push(`Weather: ${weatherSummary}`);
  const news = await topNews(2, fetchFn).catch(() => null);
  if (news) parts.push(news);
  const sports = await recentScores(fetchFn).catch(() => null);
  if (sports) parts.push(sports);
  if (reminders && reminders.length) parts.push(`Reminders: ${reminders.join(', ')}`);
  return parts.length ? parts.join('. ') : 'Your briefing is ready. Ask for weather, news, or scores.';
}
