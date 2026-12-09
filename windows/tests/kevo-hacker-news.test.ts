import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchHackerNewsTop,
  isHackerNewsRequest,
  MAX_HN_STORIES,
  type HackerNewsStory,
} from '../src/workspace/jarvis/voice/kevo-hacker-news';
import { JarvisVoiceAgent, splitRequests } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions';

const HN = 'https://hacker-news.firebaseio.com/v0';

const ITEMS: Record<number, Record<string, unknown>> = {
  11: { id: 11, type: 'story', title: 'Show HN: A tiny Lisp in 200 lines', url: 'https://example.com/lisp', score: 123, by: 'alice' },
  22: { id: 22, type: 'job', title: 'Hiring: Senior Rust Engineer', score: 5, by: 'corp' },
  33: { id: 33, type: 'story', title: 'Dead story nobody should hear', score: 99, by: 'ghost', dead: true },
  44: { id: 44, type: 'story', title: 'Deleted story nobody should hear', score: 88, by: 'ghost', deleted: true },
  55: { id: 55, type: 'story', title: 'Ask HN: What are you working on?', by: 'bob' },
  66: { id: 66, type: 'story', title: 'A new proof of the Riemann hypothesis', url: 'https://example.com/riemann', score: 42, by: 'carol' },
  77: { id: 77, type: 'story', title: 'Unreachable story', score: 7, by: 'dave' },
  88: { id: 88, type: 'story', title: 'The quiet rise of local-first software', url: 'https://example.com/local', score: 256, by: 'erin' },
};

const TOP_IDS = [11, 22, 33, 44, 55, 66, 77, 88];

/** Mock fetch routed on anchored URLs only — exact match and startsWith, never a substring host check or a built RegExp. */
function hnFetch(url: string): Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }> {
  if (url === `${HN}/topstories.json`) {
    return Promise.resolve({ ok: true, status: 200, json: async () => TOP_IDS });
  }
  const itemPrefix = `${HN}/item/`;
  if (url.startsWith(itemPrefix) && url.endsWith('.json')) {
    const id = Number(url.slice(itemPrefix.length, -'.json'.length));
    if (id === 77) return Promise.resolve({ ok: false, status: 404, json: async () => null });
    const item = ITEMS[id];
    if (!item) return Promise.resolve({ ok: false, status: 404, json: async () => null });
    return Promise.resolve({ ok: true, status: 200, json: async () => item });
  }
  return Promise.reject(new Error(`unexpected URL: ${url}`));
}

describe('Kevo Hacker News: request parsing', () => {
  it('parses tech-news phrasings', () => {
    for (const said of [
      'hacker news',
      "what's new in tech",
      'what is new in tech',
      'tech news',
      'tell me the latest hacker news',
      'what is the latest tech news',
      'top stories on hacker news',
      'hacker news top stories',
      'tech headlines',
      'the latest hacker news',
      'kevo, hacker news?',
      'what are the top stories from hacker news',
    ]) {
      assert.equal(isHackerNewsRequest(said), true, said);
    }
  });

  it('does not steal the BBC headlines request or other requests', () => {
    for (const said of [
      'news',
      'tell me the news',
      "what's happening",
      "what's new",
      'play music',
      "what's playing",
      'open hacker news',
      'hacker news website',
      'show me the news',
    ]) {
      assert.equal(isHackerNewsRequest(said), false, said);
    }
  });
});

describe('Kevo Hacker News: fetching and shaping', () => {
  it('reads the top stories, skipping jobs, dead, deleted and unreachable items', async () => {
    const result = await fetchHackerNewsTop(MAX_HN_STORIES, hnFetch as never);
    assert.equal(result.ok, true);
    assert.deepEqual(
      result.stories?.map((s: HackerNewsStory) => s.title),
      [
        'Show HN: A tiny Lisp in 200 lines',
        'Ask HN: What are you working on?',
        'A new proof of the Riemann hypothesis',
        'The quiet rise of local-first software',
      ],
    );
    assert.equal(result.stories?.[0].score, 123);
    assert.equal(result.stories?.[0].by, 'alice');
    assert.match(result.speech, /Here are the top stories on Hacker News, sir\. 1\. Show HN: A tiny Lisp in 200 lines, 123 points/);
    assert.match(result.speech, /2\. Ask HN: What are you working on\?\./);
    assert.ok(!result.speech.includes('Hiring'));
    assert.ok(!result.speech.includes('Dead story'));
    assert.ok(!result.speech.includes('Deleted story'));
    assert.ok(!result.speech.includes('Unreachable story'));
  });

  it('honours the limit', async () => {
    const result = await fetchHackerNewsTop(2, hnFetch as never);
    assert.equal(result.stories?.length, 2);
    assert.match(result.speech, /2\. Ask HN: What are you working on\?\./);
    assert.ok(!result.speech.includes('Riemann'));
  });

  it('says so when the list answers an error, is empty, or has no readable story', async () => {
    const down = await fetchHackerNewsTop(5, (async () => ({ ok: false, status: 500, json: async () => null })) as never);
    assert.equal(down.ok, false);
    assert.match(down.speech, /Hacker News answered 500, sir\./);

    const empty = await fetchHackerNewsTop(5, (async () => ({ ok: true, status: 200, json: async () => [] })) as never);
    assert.equal(empty.ok, false);
    assert.match(empty.speech, /No Hacker News stories found, sir\./);

    const allJobs = await fetchHackerNewsTop(
      5,
      (async (url: string) =>
        url === `${HN}/topstories.json`
          ? { ok: true, status: 200, json: async () => [22] }
          : { ok: true, status: 200, json: async () => ITEMS[22] }) as never,
    );
    assert.equal(allJobs.ok, false);
    assert.match(allJobs.speech, /No Hacker News stories found, sir\./);
  });

  it('says so when the service does not answer at all', async () => {
    const result = await fetchHackerNewsTop(5, (async () => {
      throw new Error('boom');
    }) as never);
    assert.equal(result.ok, false);
    assert.match(result.speech, /I could not reach Hacker News, sir\./);
  });
});

describe('Kevo Hacker News: actions and voice', () => {
  it('executes hacker_news via executeKevoAction', async () => {
    assert.ok(getActionByName('hacker_news'));
    const realFetch = globalThis.fetch;
    globalThis.fetch = hnFetch as never;
    try {
      const res = await executeKevoAction('hacker_news', {}, { onlineLookupsEnabled: () => true } as never);
      assert.equal(res.handled, true);
      assert.equal(res.actionName, 'hacker_news');
      assert.match(res.speechReply, /Show HN: A tiny Lisp in 200 lines, 123 points/);

      const off = await executeKevoAction('hacker_news', {}, { onlineLookupsEnabled: () => false } as never);
      assert.match(off.speechReply, /Online lookups are off/);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('handles voice instructions via JarvisVoiceAgent', async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = hnFetch as never;
    try {
      const agent = new JarvisVoiceAgent({
        switchView: () => {},
        onlineLookupsEnabled: () => true,
      } as never);
      const res = await agent.processVoiceInput("what's new in tech");
      assert.equal(res.actionName, 'hacker_news');
      assert.match(res.speechReply, /Here are the top stories on Hacker News, sir\./);
      assert.match(res.speechReply, /Show HN: A tiny Lisp in 200 lines/);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('stays off until online lookups are on, and sends nothing until then', async () => {
    let fetched = false;
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (...args: unknown[]) => {
      fetched = true;
      return hnFetch(args[0] as string);
    }) as never;
    try {
      const agent = new JarvisVoiceAgent({
        switchView: () => {},
        onlineLookupsEnabled: () => false,
      } as never);
      const res = await agent.processVoiceInput('hacker news');
      assert.equal(res.actionName, 'hacker_news');
      assert.match(res.speechReply, /Online lookups are off/);
      assert.equal(fetched, false);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('splits a chained request so Hacker News can follow the headlines', () => {
    assert.deepEqual(splitRequests("tell me the news and what's new in tech"), ['tell me the news', "what's new in tech"]);
    assert.deepEqual(splitRequests('hacker news'), ['hacker news']);
  });
});
