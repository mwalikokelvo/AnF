/**
 * Kevo news headlines from free RSS (BBC News top stories, no key).
 * Parses simple XML without external deps. Inspired by Alexa/Siri news skills.
 */

import { bareRequest } from './kevo-fun';
import { onlineGet, type LookupFetch } from './kevo-online';

export interface NewsItem {
  title: string;
  link: string;
  pubDate?: string;
}

export interface NewsResult {
  ok: boolean;
  speech: string;
  items?: NewsItem[];
}

function extractTag(xml: string, tag: string): string[] {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'gi');
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    out.push(m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim());
  }
  return out;
}

/** Named and numeric XML entities, so Kevo speaks "Health & Science" and not "Health &amp; Science". */
const NAMED_XML_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeXmlEntities(text: string): string {
  // One pass: each entity is decoded exactly once, so `&amp;lt;` stays `&lt;` and never becomes `<`.
  return text.replace(/&(?:#x([0-9a-fA-F]+);|#(\d+);|(amp|lt|gt|quot|apos);)/g, (_m, hex: string, dec: string, named: string) => {
    if (hex) return String.fromCodePoint(Number.parseInt(hex, 16));
    if (dec) return String.fromCodePoint(Number.parseInt(dec, 10));
    return NAMED_XML_ENTITIES[named] ?? _m;
  });
}

export async function fetchHeadlines(limit = 3, fetchFn?: LookupFetch, timeoutMs = 8000): Promise<NewsResult> {
  try {
    const url = 'https://feeds.bbci.co.uk/news/rss.xml';
    // onlineGet bounds the request at 8 seconds, like every other Kevo lookup.
    const res = await onlineGet(url, 'the news feed', fetchFn, undefined, timeoutMs);
    if (!res.ok) return { ok: false, speech: `The news feed answered ${res.status}, sir.` };
    const xml = (await res.text?.()) ?? '';
    if (!xml) return { ok: false, speech: 'No headlines found, sir.' };
    // Read the title and link inside each <item>, so the channel title and the
    // image title never become "headlines".
    const items: NewsItem[] = [];
    for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
      const title = decodeXmlEntities(extractTag(m[0], 'title')[0] ?? '').trim();
      const link = extractTag(m[0], 'link')[0] ?? '';
      if (title) items.push({ title, link });
      if (items.length >= limit) break;
    }
    if (!items.length) return { ok: false, speech: 'No headlines found, sir.' };
    const speech = `Here are the top headlines, sir. ${items.map((it, i) => `${i + 1}. ${it.title}`).join('. ')}.`;
    return { ok: true, speech, items };
  } catch {
    return { ok: false, speech: 'I could not reach the news feed, sir.' };
  }
}

/** "latest headlines", "tell me the news", "what's happening", "today's news". A bare "news" inside another question goes to the AI. */
export function isNewsRequest(lower: string): boolean {
  const said = bareRequest(lower);
  return /^(?:(?:tell|give) me (?:the )?(?:latest |today(?:'s)? )?(?:news|headlines)|(?:the )?(?:latest |today(?:'s)? )?(?:news|headlines)|what(?:'s| is) (?:happening|the (?:latest )?news|in the news)(?: today)?|today(?:'s)? news)$/.test(said);
}
