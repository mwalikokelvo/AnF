/**
 * Kevo News Briefing — top headlines from free public RSS/JSON sources.
 * Uses BBC World News RSS (no key) via a simple parser, or falls back to a static list in tests.
 * Inspired by Siri/Alexa daily briefings. No proprietary code copied.
 */

export interface Headline {
  title: string;
  source: string;
  url?: string;
}

const FALLBACK: Headline[] = [
  { title: 'Local models stay private on your device', source: 'AnF Notes' },
  { title: 'Open-source voice assistants advance offline speech', source: 'Community' },
  { title: 'Free music libraries grow with Audius and Internet Archive', source: 'Music Hub' },
];

export async function fetchNewsHeadlines(limit = 3): Promise<Headline[]> {
  try {
    // Public BBC World RSS — free, documented, no key required.
    const res = await fetch('https://feeds.bbci.co.uk/news/world/rss.xml');
    if (!res.ok) throw new Error('rss unavailable');
    const text = await res.text();
    const titles = [...text.matchAll(/<title><!\[CDATA\[(.*?)\]\]><\/title>/g)]
      .map(m => m[1])
      .filter(t => t && !t.includes('BBC'))
      .slice(0, limit);
    if (titles.length === 0) return FALLBACK.slice(0, limit);
    return titles.map(title => ({ title, source: 'BBC World' }));
  } catch {
    return FALLBACK.slice(0, limit);
  }
}

export function formatNewsBriefing(headlines: Headline[]): string {
  if (headlines.length === 0) return 'No headlines available right now.';
  const lines = headlines.map((h, i) => `${i + 1}. ${h.title} (${h.source})`);
  return `Here are the top headlines:\n${lines.join('\n')}`;
}

export async function newsBriefing(limit = 3): Promise<string> {
  const headlines = await fetchNewsHeadlines(limit);
  return formatNewsBriefing(headlines);
}
