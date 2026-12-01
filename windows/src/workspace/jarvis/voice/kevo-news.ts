/**
 * Kevo News Headlines — free BBC News RSS (no key).
 * Trigger: "news", "headlines", "what's in the news", "top stories".
 * Parses simple RSS XML for top 3-5 titles.
 */
const BBC_RSS = 'https://feeds.bbci.co.uk/news/rss.xml';

export interface NewsItem {
  title: string;
  link?: string;
}

export async function getNewsHeadlines(count = 3): Promise<NewsItem[]> {
  try {
    const res = await fetch(BBC_RSS);
    if (!res.ok) return [];
    const text = await res.text();
    const titles: string[] = [];
    const re = /<title>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/title>/gi;
    let m;
    while ((m = re.exec(text)) && titles.length < count + 1) {
      const t = m[1].trim();
      if (t && !t.includes('BBC News') && titles.length < count) titles.push(t);
    }
    return titles.slice(0, count).map((title) => ({ title }));
  } catch {
    return [];
  }
}

export function formatNews(items: NewsItem[]): string {
  if (!items.length) return 'I could not fetch the news headlines right now.';
  const lines = items.map((item, i) => `${i + 1}. ${item.title}`).join('. ');
  return `Here are the top headlines: ${lines}.`;
}
