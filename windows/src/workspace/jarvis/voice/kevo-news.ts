/**
 * Kevo News Headlines (BBC RSS, free public feed).
 * Parses top items without external XML library (simple regex for titles).
 */
const BBC_WORLD_RSS = 'https://feeds.bbci.co.uk/news/world/rss.xml';

export interface NewsItem {
  title: string;
  link?: string;
}

export async function getNewsHeadlines(count = 3): Promise<NewsItem[]> {
  try {
    const res = await fetch(BBC_WORLD_RSS);
    if (!res.ok) return [];
    const xml = await res.text();
    const titles: string[] = [];
    const re = /<title><!\[CDATA\[(.*?)\]\]><\/title>/g;
    let match;
    while ((match = re.exec(xml)) !== null && titles.length < count + 1) {
      if (titles.length === 0 && match[1].includes('BBC')) continue;
      titles.push(match[1].trim());
    }
    return titles.slice(0, count).map((title) => ({ title }));
  } catch {
    return [];
  }
}

export function formatNews(items: NewsItem[]): string {
  if (!items.length) return 'I could not fetch the news right now, sir.';
  return 'Here are the latest headlines: ' + items.map((i, idx) => `${idx + 1}. ${i.title}`).join('. ') + '.';
}
