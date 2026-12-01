/**
 * Kevo news headlines from free RSS (BBC News top stories, no key).
 * Parses simple XML without external deps. Inspired by Alexa/Siri news skills.
 */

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

export async function fetchHeadlines(limit = 3, fetchFn: typeof fetch = fetch): Promise<NewsResult> {
  try {
    const url = 'https://feeds.bbci.co.uk/news/rss.xml';
    const res = await fetchFn(url);
    if (!res.ok) return { ok: false, speech: `The news feed answered ${res.status}, sir.` };
    const xml = await res.text();
    const titles = extractTag(xml, 'title').slice(1, limit + 1); // skip channel title
    const links = extractTag(xml, 'link').slice(1, limit + 1);
    const items: NewsItem[] = titles.map((title, i) => ({ title, link: links[i] || '' }));
    if (!items.length) return { ok: false, speech: 'No headlines found, sir.' };
    const speech = `Here are the top headlines, sir. ${items.map((it, i) => `${i + 1}. ${it.title}`).join('. ')}.`;
    return { ok: true, speech, items };
  } catch {
    return { ok: false, speech: 'I could not reach the news feed, sir.' };
  }
}

export function isNewsRequest(lower: string): boolean {
  return /\b(news|headlines|what(?:'s| is) happening|latest news|today(?:'s| s) news)\b/.test(lower);
}
