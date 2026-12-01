/**
 * Kevo News Headlines: top stories from BBC World RSS (free, no key).
 * Parses simple XML for titles. For "what's in the news", "headlines".
 */

import { onlineGet, type LookupFetch } from './kevo-online';
import { bareRequest } from './kevo-fun';

const BBC_WORLD = 'https://feeds.bbci.co.uk/news/world/rss.xml';

export interface NewsItem { title: string; link?: string; }

export function parseNewsRequest(lower: string): boolean {
  const said = bareRequest(lower);
  return /^(?:what(?:'s| is)(?: the)? |whats )?(?:news|headlines|in the news)(?: today| now)?$/.test(said)
    || /^(?:tell me |give me )?(?:the )?(?:top |latest )?news(?: headlines)?$/.test(said);
}

export async function getHeadlines(fetchFn: LookupFetch = onlineGet, limit = 5): Promise<NewsItem[]> {
  const xml = await fetchFn(BBC_WORLD, { asText: true });
  if (!xml || typeof xml !== 'string') return [];
  const items: NewsItem[] = [];
  const titleRe = /<title>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/title>/g;
  let m;
  let count = 0;
  // Skip the channel title
  titleRe.exec(xml); // channel
  while ((m = titleRe.exec(xml)) && count < limit) {
    const title = m[1].replace(/&/g, '&').replace(/</g, '<').trim();
    if (title && !title.includes('BBC News')) {
      items.push({ title });
      count++;
    }
  }
  return items;
}

export function formatHeadlines(items: NewsItem[]): string {
  if (!items.length) return 'I could not fetch the news right now, sir.';
  return 'Here are the latest headlines: ' + items.map((i, idx) => `${idx + 1}. ${i.title}`).join('. ') + '.';
}
