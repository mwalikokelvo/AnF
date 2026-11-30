/**
 * Kevo News Headlines (Hacker News API, free, no key).
 * https://github.com/HackerNews/API
 */
export interface NewsItem {
  title: string;
  url?: string;
  score?: number;
}

export async function getTopNews(limit = 5): Promise<{ items: NewsItem[]; speech: string }> {
  const topRes = await fetch('https://hacker-news.firebaseio.com/v0/topstories.json');
  if (!topRes.ok) throw new Error('Failed to fetch top stories');
  const ids: number[] = await topRes.json();
  const slice = ids.slice(0, Math.min(limit, 10));
  const items: NewsItem[] = [];
  for (const id of slice) {
    try {
      const itemRes = await fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`);
      if (!itemRes.ok) continue;
      const item = await itemRes.json();
      if (item && item.title) {
        items.push({ title: item.title, url: item.url, score: item.score });
      }
    } catch {
      /* skip */
    }
  }
  const speech = items.length
    ? `Top stories: ${items.map((i, idx) => `${idx + 1}. ${i.title}`).join('. ')}.`
    : 'No top stories available right now.';
  return { items, speech };
}
