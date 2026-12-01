/** Simple news headlines from public BBC RSS. */
export async function getHeadlines(): Promise<string> {
  const res = await fetch('https://feeds.bbci.co.uk/news/rss.xml');
  if (!res.ok) return 'News unavailable right now.';
  const text = await res.text();
  const titles = [...text.matchAll(/<title><!\[CDATA\[(.*?)\]\]><\/title>/g)].slice(1, 4).map(m => m[1]);
  return titles.length ? `Top headlines: ${titles.join('. ')}.` : 'No headlines found.';
}
