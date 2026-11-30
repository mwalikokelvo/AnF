/**
 * Kevo News: top headlines from a free public RSS feed (BBC News).
 * No key. Limited to a few items for a short spoken briefing.
 * Inspired by news briefings in major voice assistants.
 */

export interface Headline {
  title: string;
  link?: string;
}

export async function fetchHeadlines(limit = 3): Promise<Headline[]> {
  try {
    const res = await fetch('https://feeds.bbci.co.uk/news/rss.xml');
    if (!res.ok) return [];
    const text = await res.text();
    const titles = [...text.matchAll(/<title><!\[CDATA\[(.*?)\]\]><\/title>/g)]
      .map(m => m[1].trim())
      .filter(t => t && t !== 'BBC News');
    return titles.slice(0, limit).map(title => ({ title }));
  } catch {
    return [];
  }
}

export function formatHeadlines(headlines: Headline[]): string {
  if (!headlines.length) return 'I could not fetch the news right now.';
  const items = headlines.map((h, i) => `${i + 1}. ${h.title}`).join('. ');
  return `Here are the top headlines: ${items}.`;
}
