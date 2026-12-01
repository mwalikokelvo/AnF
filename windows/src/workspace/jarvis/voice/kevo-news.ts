/**
 * Kevo news headlines using a free RSS-to-JSON proxy (BBC News by default).
 * No API key required. Respects online lookups.
 */

import { onlineGet, type LookupFetch } from './kevo-online';

export interface NewsItem {
  title: string;
  description: string;
  link: string;
}

export function isNewsRequest(said: string): boolean {
  const lower = said.toLowerCase();
  return /(news|headlines|what'?s new|latest news|current events)/.test(lower) && !/(music|song|track)/.test(lower);
}

export async function fetchNews(count = 3, fetchFn?: LookupFetch): Promise<NewsItem[] | string> {
  const rss = 'https://feeds.bbci.co.uk/news/rss.xml';
  const url = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(rss)}&count=${count}`;
  try {
    const res = await onlineGet(url, 'news headlines', fetchFn);
    const data = await res.json() as any;
    if (data.status !== 'ok' || !Array.isArray(data.items)) return 'News feed was not available.';
    return data.items.slice(0, count).map((item: any) => ({
      title: item.title || 'Untitled',
      description: (item.description || '').replace(/<[^>]+>/g, '').slice(0, 120),
      link: item.link || '',
    }));
  } catch (err) {
    return String(err);
  }
}

export function formatNews(items: NewsItem[]): string {
  if (!items.length) return 'No news headlines available right now.';
  const lines = items.map((item, i) => `${i + 1}. ${item.title}`);
  return `Here are the latest headlines: ${lines.join(' ')}`;
}
