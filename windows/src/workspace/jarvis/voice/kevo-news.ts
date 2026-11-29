/**
 * Kevo news headlines from free public RSS (BBC World News).
 * No API key. Sends nothing user-specific.
 */

export type NewsItem = { title: string; link: string };

const BBC_WORLD_RSS = 'https://feeds.bbci.co.uk/news/world/rss.xml';

export async function fetchTopHeadlines(limit = 3, fetchFn = fetch): Promise<NewsItem[]> {
  try {
    const res = await fetchFn(BBC_WORLD_RSS);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const items: NewsItem[] = [];
    const titleRe = /<title>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/title>/g;
    const linkRe = /<link>(.*?)<\/link>/g;
    let m: RegExpExecArray | null;
    const titles: string[] = [];
    while ((m = titleRe.exec(text)) && titles.length < limit + 1) titles.push(m[1].trim());
    // Skip the feed title (first one)
    for (let i = 1; i < Math.min(titles.length, limit + 1); i++) {
      items.push({ title: titles[i], link: '' });
    }
    return items.slice(0, limit);
  } catch (err) {
    console.error('News fetch failed', err);
    return [];
  }
}

export function formatHeadlines(items: NewsItem[]): string {
  if (!items.length) return 'I could not fetch the latest headlines right now, sir.';
  const lines = items.map((it, i) => `${i + 1}. ${it.title}`);
  return `Top world headlines: ${lines.join('; ')}.`;
}
