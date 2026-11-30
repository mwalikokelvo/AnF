/**
 * Kevo News: Top stories from Hacker News free Firebase API (no key).
 * https://hacker-news.firebaseio.com/v0/topstories.json
 * Inspired by news briefings in Siri, Alexa, Google Assistant.
 * Does not copy proprietary code; uses public documented API.
 */

import { onlineGet, type LookupFetch } from './kevo-online';

export interface NewsStory {
  title: string;
  url?: string;
  score?: number;
}

/** "what's in the news", "top stories", "hacker news", "what's happening" */
export function isNewsRequest(lower: string): boolean {
  return /\b(?:what'?s|what is|tell me) (?:in the )?news\b|\btop stories\b|\bhacker news\b|\bheadlines\b/.test(lower);
}

export async function topNews(limit = 3, fetchFn?: LookupFetch): Promise<string | null> {
  const idsRes = await onlineGet('https://hacker-news.firebaseio.com/v0/topstories.json', 'Hacker News', fetchFn);
  if (!idsRes.ok) throw new Error(`Hacker News answered ${idsRes.status}.`);
  const ids = (await idsRes.json()) as number[];
  if (!Array.isArray(ids) || ids.length === 0) return null;
  const stories: NewsStory[] = [];
  for (const id of ids.slice(0, limit)) {
    const itemRes = await onlineGet(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, 'Hacker News', fetchFn);
    if (!itemRes.ok) continue;
    const item = (await itemRes.json()) as any;
    if (item && item.title) {
      stories.push({ title: item.title, url: item.url, score: item.score });
    }
  }
  if (!stories.length) return null;
  const spoken = stories.map((s, i) => `${i + 1}. ${s.title}`).join('. ');
  return `Top stories: ${spoken}.`;
}
