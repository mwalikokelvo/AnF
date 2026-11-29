/**
 * Kevo News Briefing — free public RSS, no API key.
 * Uses BBC World News RSS. Privacy-first: city/query not sent unless user asks specific.
 */
const BBC_RSS = 'https://feeds.bbci.co.uk/news/world/rss.xml';

export interface NewsItem {
  title: string;
  link: string;
  pubDate: string;
}

export async function fetchNewsHeadlines(limit = 3): Promise<NewsItem[]> {
  try {
    const res = await fetch(BBC_RSS);
    if (!res.ok) throw new Error('RSS fetch failed');
    const text = await res.text();
    // Simple parse for titles (full XML parser would be better in production)
    const items: NewsItem[] = [];
    const titleMatches = text.matchAll(/<title><!\[CDATA\[(.*?)\]\]><\/title>/g);
    const linkMatches = text.matchAll(/<link>(.*?)<\/link>/g);
    const titles = Array.from(titleMatches).slice(1); // skip channel title
    const links = Array.from(linkMatches).slice(1);
    for (let i = 0; i < Math.min(limit, titles.length); i++) {
      items.push({
        title: titles[i][1],
        link: links[i]?.[1] || '',
        pubDate: '',
      });
    }
    return items;
  } catch (e) {
    console.warn('News fetch failed', e);
    return [];
  }
}

export function formatNewsBriefing(items: NewsItem[]): string {
  if (!items.length) return 'I could not fetch the news right now, sir.';
  const lines = items.map((item, i) => `${i + 1}. ${item.title}`).join('. ');
  return `Here are the top headlines, sir. ${lines}.`;
}
