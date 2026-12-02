/**
 * Kevo news headlines (free BBC RSS, no API key).
 * Trigger: "what's in the news", "tech news", "world news".
 * Returns spoken summary of top 3 headlines.
 */
export async function getNewsHeadlines(topic: string = 'world'): Promise<string> {
  const feeds: Record<string, string> = {
    world: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    tech: 'https://feeds.bbci.co.uk/news/technology/rss.xml',
    business: 'https://feeds.bbci.co.uk/news/business/rss.xml',
  };
  const url = feeds[topic.toLowerCase()] || feeds.world;
  try {
    const res = await fetch(url);
    if (!res.ok) return 'Could not fetch news right now.';
    const text = await res.text();
    const titles = [...text.matchAll(/<title><!\[CDATA\[(.*?)\]\]><\/title>/g)]
      .map(m => m[1])
      .filter(t => !t.includes('BBC'))
      .slice(0, 3);
    if (titles.length === 0) return 'No headlines found.';
    return `Here are the top ${topic} headlines: ${titles.join('. ')}.`;
  } catch {
    return 'News is unavailable offline or the feed is down.';
  }
}

export function isNewsRequest(lower: string): string | null {
  if (/\b(what'?s|what is) (in the )?news\b|\b(world|tech|technology|business) news\b/.test(lower)) {
    if (/tech|technology/.test(lower)) return 'tech';
    if (/business/.test(lower)) return 'business';
    return 'world';
  }
  return null;
}
