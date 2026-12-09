/**
 * Kevo: Hacker News top stories by voice.
 * "what's new in tech", "hacker news", "tech news", "top stories on hacker news".
 * HN's official Firebase API, no key: topstories.json gives ~500 ids, then one
 * item fetch per story. Stories are never invented: dead, deleted and non-story
 * items are skipped, and an unreachable service says so plainly.
 */

import { bareRequest } from './kevo-fun';
import { onlineGet, type LookupFetch } from './kevo-online';

export const HN_API = 'https://hacker-news.firebaseio.com/v0';

/** How many top stories Kevo reads aloud. A voice answer is a briefing, not the front page. */
export const MAX_HN_STORIES = 5;

/** Item fetches are only ever started for this many top ids: ids past the cut are not stories Kevo would read. */
const HN_CANDIDATE_IDS = 8;

export interface HackerNewsStory {
  title: string;
  url?: string;
  score?: number;
  by?: string;
}

export interface HackerNewsResult {
  ok: boolean;
  speech: string;
  stories?: HackerNewsStory[];
}

export async function fetchHackerNewsTop(
  limit = MAX_HN_STORIES,
  fetchFn?: LookupFetch,
  timeoutMs = 8000,
): Promise<HackerNewsResult> {
  try {
    const res = await onlineGet(`${HN_API}/topstories.json`, 'Hacker News', fetchFn, undefined, timeoutMs);
    if (!res.ok) return { ok: false, speech: `Hacker News answered ${res.status}, sir.` };
    const ids = (await res.json()) as unknown;
    if (!Array.isArray(ids) || !ids.length) return { ok: false, speech: 'No Hacker News stories found, sir.' };
    const fetched = await Promise.all(
      ids.slice(0, HN_CANDIDATE_IDS).map(async (id) => {
        try {
          const item = await onlineGet(`${HN_API}/item/${id}.json`, 'Hacker News', fetchFn, undefined, timeoutMs);
          if (!item.ok) return null;
          const data = (await item.json()) as {
            type?: string;
            title?: string;
            url?: string;
            score?: number;
            by?: string;
            dead?: boolean;
            deleted?: boolean;
          } | null;
          if (!data || data.type !== 'story' || data.dead || data.deleted) return null;
          const title = (data.title ?? '').trim();
          if (!title) return null;
          const story: HackerNewsStory = { title };
          if (data.url) story.url = data.url;
          if (typeof data.score === 'number') story.score = data.score;
          if (data.by) story.by = data.by;
          return story;
        } catch {
          return null;
        }
      }),
    );
    const stories = fetched.filter((s): s is HackerNewsStory => s !== null).slice(0, Math.max(0, limit));
    if (!stories.length) return { ok: false, speech: 'No Hacker News stories found, sir.' };
    const speech = `Here are the top stories on Hacker News, sir. ${stories
      .map((s, i) => `${i + 1}. ${s.title}${s.score !== undefined ? `, ${s.score} points` : ''}`)
      .join('. ')}.`;
    return { ok: true, speech, stories };
  } catch {
    return { ok: false, speech: 'I could not reach Hacker News, sir.' };
  }
}

/**
 * "what's new in tech", "hacker news", "tech news", "top stories on hacker news".
 * A bare "news" stays with the BBC headlines branch, and "open hacker news" is
 * a launch, not a read — neither matches here.
 */
export function isHackerNewsRequest(lower: string): boolean {
  const said = bareRequest(lower);
  return /^(?:what(?:'s| is) new in tech|what(?:'s| is) (?:the )?(?:latest )?(?:tech news|hacker news)|what are the top stories (?:on|from) hacker news|(?:tell|give) me (?:the )?(?:latest )?(?:tech news|hacker news)|(?:the )?(?:latest )?(?:tech news|hacker news)|hacker news(?: (?:top stories|headlines))?|top stories (?:on|from) hacker news|tech headlines)$/.test(
    said,
  );
}
