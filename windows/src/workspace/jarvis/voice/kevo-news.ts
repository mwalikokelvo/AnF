/**
 * Kevo news headlines from open public feeds (BBC, Reuters via RSS). No key.
 * Example: "what's in the news" or "news about technology".
 */

import type { LookupFetch } from './kevo-online';
import { onlineGet } from './kevo-online';

export interface NewsItem {
  title: string;
  link?: string;
  source: string;
}

const FEEDS: Record<string, string> = {
  general: 'https://feeds.bbci.co.uk/news/rss.xml',
  technology: 'https://feeds.bbci.co.uk/news/technology/rss.xml',
  world: 'https://feeds.bbci.co.uk/news/world/rss.xml',
};

function parseRss(xml: string, source: string): NewsItem[] {
  const items: NewsItem[] = [];
  const re = /<item>([\s\S]*?)<\/item>/g;
  let m;
  while ((m = re.exec(xml)) && items.length < 5) {
    const block = m[1];
    const title = (block.match(/<title>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/title>/) || [])[1]?.replace(/&/g, '&') || '';
    const link = (block.match(/<link>(.*?)<\/link>/) || [])[1] || '';
    if (title) items.push({ title: title.trim(), link, source });
  }
  return items;
}

export async function getNews(topic = 'general', fetchFn?: LookupFetch): Promise<NewsItem[] | null> {
  const url = FEEDS[topic.toLowerCase()] || FEEDS.general;
  const res = await onlineGet(url, 'news feed', fetchFn);
  if (!res.ok) return null;
  const text = await res.text();
  return parseRss(text, 'BBC');
}

export function formatNews(items: NewsItem[]): string {
  if (!items.length) return 'No headlines right now.';
  return 'Top stories: ' + items.map(i => i.title).join('; ') + '.';
}
