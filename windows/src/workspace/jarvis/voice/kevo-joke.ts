/**
 * Kevo Joke (icanhazdadjoke.com, free, no key).
 * Requires a descriptive User-Agent.
 */
const JOKE_URL = 'https://icanhazdadjoke.com/';
const USER_AGENT = 'AnF-Kevo/1.0 (https://github.com/mwalikokelvo/AnF)';

export async function getRandomJoke(): Promise<string | null> {
  try {
    const res = await fetch(JOKE_URL, {
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.joke || null;
  } catch {
    return null;
  }
}

export async function searchJokes(term: string): Promise<string[]> {
  try {
    const url = `${JOKE_URL}search?term=${encodeURIComponent(term)}&limit=3`;
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.results || []).map((r: any) => r.joke).filter(Boolean);
  } catch {
    return [];
  }
}
