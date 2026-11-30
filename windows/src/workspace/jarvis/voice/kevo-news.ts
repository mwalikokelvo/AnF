/**
 * Free news headlines for Kevo via public RSS-to-JSON (no key).
 * Ideas from Alexa/Siri news skills and open assistants. Uses rss2json.com free tier or similar documented public endpoints.
 * Falls back gracefully.
 */

export interface NewsItem {
  title: string;
  source?: string;
  link?: string;
}

const RSS2JSON = 'https://api.rss2json.com/v1/api.json?rss_url=';

export async function getTopNews(limit = 3): Promise<NewsItem[]> {
  const feeds = [
    'https://feeds.bbci.co.uk/news/rss.xml',
    'https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml',
  ];
  for (const feed of feeds) {
    try {
      const res = await fetch(`${RSS2JSON}${encodeURIComponent(feed)}`);
      if (!res.ok) continue;
      const data = await res.json();
      if (data.status !== 'ok') continue;
      return (data.items || []).slice(0, limit).map((item: any) => ({
        title: item.title,
        source: data.feed?.title || 'News',
        link: item.link,
      }));
    } catch {
      continue;
    }
  }
  return [];
}

export function formatNews(items: NewsItem[]): string {
  if (!items.length) return 'I could not fetch news headlines right now.';
  const lines = items.map((n, i) => `${i + 1}. ${n.title}`);
  return `Top headlines: ${lines.join('. ')}.`;
}
