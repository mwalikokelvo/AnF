/**
 * Kevo News Headlines
 * Fetches top headlines from free public RSS feeds (BBC, Reuters via documented public endpoints).
 * Inspired by Alexa/Google Assistant news skills, implemented from scratch with free sources.
 * Failure modes: network error, empty feed, malformed XML (returns graceful message).
 */
export interface NewsItem {
  title: string;
  source: string;
  link?: string;
}

const FEEDS = [
  { name: 'BBC World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
  { name: 'Reuters', url: 'https://feeds.reuters.com/reuters/topNews' },
];

export async function fetchNewsHeadlines(limit = 3, fetchFn = fetch): Promise<NewsItem[]> {
  const items: NewsItem[] = [];
  for (const feed of FEEDS) {
    try {
      const res = await fetchFn(feed.url);
      if (!res.ok) continue;
      const text = await res.text();
      // Simple RSS parse for titles (no full XML lib to keep pure)
      const titles = [...text.matchAll(/<title><!\[CDATA\[(.*?)\]\]><\/title>|<title>(.*?)<\/title>/gi)]
        .map(m => (m[1] || m[2] || '').trim())
        .filter(t => t && !t.includes('BBC') && !t.includes('Reuters') && t.length > 10)
        .slice(0, Math.ceil(limit / FEEDS.length));
      for (const title of titles) {
        items.push({ title, source: feed.name });
      }
    } catch {
      // continue on failure
    }
  }
  return items.slice(0, limit);
}

export function formatNewsReply(items: NewsItem[]): string {
  if (!items.length) return 'I could not fetch the news right now, sir.';
  return 'Here are the latest headlines: ' + items.map(i => `${i.title} from ${i.source}`).join('. ') + '.';
}
