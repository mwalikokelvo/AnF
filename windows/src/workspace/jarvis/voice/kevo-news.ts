/** Top news headlines from BBC RSS (no key, free). */

import { onlineGet, type LookupFetch } from './kevo-online';

export interface NewsHeadline {
  title: string;
  link: string;
}

/** Up to 5 current BBC headlines, or empty on failure. */
export async function topHeadlines(fetchFn?: LookupFetch): Promise<NewsHeadline[]> {
  const res = await onlineGet('https://feeds.bbci.co.uk/news/rss.xml', 'BBC News', fetchFn);
  if (!res.ok) return [];
  const xml = await res.text();
  const titles = [...xml.matchAll(/<title><!\[CDATA\[(.*?)\]\]><\/title>/g)].slice(1, 6).map(m => m[1].trim());
  const links = [...xml.matchAll(/<link>(.*?)<\/link>/g)].slice(1, 6).map(m => m[1].trim());
  return titles.map((title, i) => ({ title, link: links[i] || '' })).filter(h => h.title);
}
