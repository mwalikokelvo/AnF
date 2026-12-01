/**
 * Top Hacker News stories via free Firebase API (no key).
 * Gives Kevo a quick "what's new in tech" capability common in voice assistants.
 */

import { onlineGet, type LookupFetch } from './kevo-online';

export interface HNStory {
  id: number;
  title: string;
  url?: string;
  score: number;
}

export async function fetchTopHNStories(
  limit = 5,
  fetchFn?: LookupFetch,
  timeoutMs = 4000
): Promise<HNStory[]> {
  const idsRes = await onlineGet(
    'https://hacker-news.firebaseio.com/v0/topstories.json',
    'Hacker News',
    fetchFn,
    {},
    timeoutMs
  );
  if (!idsRes.ok) throw new Error('could not load top story ids');
  const ids = (await idsRes.json()) as number[];
  const top = ids.slice(0, limit);
  const stories: HNStory[] = [];
  for (const id of top) {
    try {
      const itemRes = await onlineGet(
        `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
        'Hacker News item',
        fetchFn,
        {},
        timeoutMs
      );
      if (!itemRes.ok) continue;
      const item = (await itemRes.json()) as { id?: number; title?: string; url?: string; score?: number };
      if (item.title) {
        stories.push({
          id: item.id ?? id,
          title: item.title,
          url: item.url,
          score: item.score ?? 0,
        });
      }
    } catch {
      /* skip failed items */
    }
  }
  return stories;
}

export function formatHNStories(stories: HNStory[]): string {
  if (!stories.length) return 'I could not load any Hacker News stories right now.';
  const lines = stories.map((s, i) => `${i + 1}. ${s.title} (${s.score} points)`);
  return 'Top Hacker News stories:\n' + lines.join('\n');
}
