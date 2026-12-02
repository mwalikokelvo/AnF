import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fetchHeadlines, isNewsRequest } from '../src/workspace/jarvis/voice/kevo-news';
import { recommendSimilar, isRecommendRequest } from '../src/workspace/jarvis/voice/kevo-recommend';
import {
  fetchWeather,
  isWeatherRequest,
  JarvisVoiceAgent,
} from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { executeKevoAction } from '../src/workspace/jarvis/voice/kevo-actions';
import { ONLINE_LOOKUPS_OFF, type LookupFetch } from '../src/workspace/jarvis/voice/kevo-online';

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>BBC News</title>
<link>https://www.bbc.co.uk/news/</link>
<image><title>BBC News</title><link>https://www.bbc.co.uk/news/</link></image>
<item><title>Health &amp; Science: first story</title><link>https://www.bbc.co.uk/news/first</link></item>
<item><title><![CDATA[Second story &#8212; with dash]]></title><link>https://www.bbc.co.uk/news/second</link></item>
<item><title>Third story</title><link>https://www.bbc.co.uk/news/third</link></item>
<item><title>Fourth story</title><link>https://www.bbc.co.uk/news/fourth</link></item>
</channel></rss>`;

function mockNewsFetch(xml: string): LookupFetch {
  return async () => ({ ok: true, status: 200, json: async () => ({}), text: async () => xml });
}

describe('Kevo weather (existing Open-Meteo implementation)', () => {
  it('detects weather requests', () => {
    assert.equal(isWeatherRequest('what is the weather'), true);
    assert.equal(isWeatherRequest('play music'), false);
  });

  it('returns one spoken line from Open-Meteo', async () => {
    const fetchFn = async (url: string) => ({
      ok: true,
      status: 200,
      json: async () =>
        url.includes('geocoding')
          ? { results: [{ latitude: 51.5, longitude: -0.12, name: 'London' }] }
          : {
              current: { temperature_2m: 20, weather_code: 0, wind_speed_10m: 10 },
              daily: { weather_code: [0], temperature_2m_max: [22], temperature_2m_min: [12] },
            },
    });
    assert.equal(
      await fetchWeather('London', { fetchFn }),
      "In London it is 20 degrees and clear. Today's high is 22, low 12. Wind 10 kilometres per hour."
    );
  });
});

describe('Kevo news', () => {
  it('detects news requests', () => {
    assert.equal(isNewsRequest('latest headlines'), true);
    assert.equal(isNewsRequest("what's happening"), true);
    assert.equal(isNewsRequest('tell me the news'), true);
    assert.equal(isNewsRequest("today's news"), true);
    assert.equal(isNewsRequest('hello'), false);
    assert.equal(isNewsRequest('play music'), false);
  });

  it('returns real stories, never the channel or image title, and decodes entities', async () => {
    const r = await fetchHeadlines(3, mockNewsFetch(RSS));
    assert.equal(r.ok, true);
    assert.equal(r.items?.length, 3);
    assert.equal(r.items?.[0].title, 'Health & Science: first story');
    assert.equal(r.items?.[0].link, 'https://www.bbc.co.uk/news/first');
    assert.equal(r.items?.[1].title, 'Second story \u2014 with dash');
    assert.equal(r.items?.[2].title, 'Third story');
    assert.ok(!r.speech.includes('&amp;'));
    assert.ok(!r.speech.includes('BBC News'));
  });

  it('decodes each entity exactly once', async () => {
    const xml = `<?xml version="1.0"?><rss><channel><title>BBC News</title><item><title>A &amp;lt;tag&amp;gt; story</title><link>https://www.bbc.co.uk/news/once</link></item></channel></rss>`;
    const r = await fetchHeadlines(1, mockNewsFetch(xml));
    assert.equal(r.items?.[0].title, 'A &lt;tag&gt; story');
  });

  it('reports the feed as unreachable when the lookup times out', async () => {
    const hanging: LookupFetch = () => new Promise(() => {});
    const r = await fetchHeadlines(3, hanging, 50);
    assert.equal(r.ok, false);
    assert.equal(r.speech, 'I could not reach the news feed, sir.');
  });
});

describe('Kevo recommend', () => {
  it('recommends by genre/artist', () => {
    const lib = [
      { title: 'Song A', artist: 'Artist X', genre: 'rock' },
      { title: 'Song B', artist: 'Artist Y', genre: 'pop' },
    ];
    const r = recommendSimilar({ title: 'Current', artist: 'Artist X', genre: 'rock' }, lib);
    assert.equal(r.ok, true);
    assert.ok((r.suggestions?.length ?? 0) > 0);
    assert.equal(r.suggestions?.[0].title, 'Song A');
  });

  it('does not treat two tracks with no album as a match', () => {
    const lib = [{ title: 'Song A', artist: 'Someone Else', genre: 'pop' }];
    const r = recommendSimilar({ title: 'Current', artist: 'Artist X', genre: 'rock' }, lib);
    assert.equal(r.suggestions?.length, 0);
  });

  it('detects music recommendation requests only', () => {
    assert.equal(isRecommendRequest('play something like this'), true);
    assert.equal(isRecommendRequest('recommend some music like this'), true);
    assert.equal(isRecommendRequest('something like this'), true);
    assert.equal(isRecommendRequest('recommend a restaurant'), false);
    assert.equal(isRecommendRequest('can you recommend a book'), false);
    assert.equal(isRecommendRequest('play music'), false);
  });

  it('integrates with JarvisVoiceAgent', async () => {
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      getCurrentTrack: () => ({ title: 'Current', artist: 'Artist X', genre: 'rock' }),
      getMusicLibrary: () => [
        { title: 'Song A', artist: 'Artist X', genre: 'rock' },
        { title: 'Song B', artist: 'Artist Y', genre: 'pop' },
      ],
    });
    const res = await agent.processVoiceInput('Kevo, play something like this');
    assert.equal(res.handled, true);
    assert.equal(res.actionName, 'recommend_similar');
    assert.match(res.speechReply, /Song A/);
  });

  it('executes recommend_similar action via executeKevoAction', async () => {
    const ctx = {
      switchView: () => {},
      getCurrentTrack: () => ({ title: 'Current', artist: 'Artist X', genre: 'rock' }),
      getMusicLibrary: () => [{ title: 'Song A', artist: 'Artist X', genre: 'rock' }],
    };
    const res = await executeKevoAction('recommend_similar', {}, ctx);
    assert.equal(res.handled, true);
    assert.equal(res.actionName, 'recommend_similar');
    assert.match(res.speechReply, /Song A/);
    assert.equal(res.status, 'success');
  });
});

describe('Kevo news through the dispatcher', () => {
  it('stays off with the online lookups switch via JarvisVoiceAgent', async () => {
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      onlineLookupsEnabled: () => false,
    });
    const res = await agent.processVoiceInput('Kevo, latest headlines');
    assert.equal(res.handled, true);
    assert.equal(res.actionName, 'news_headlines');
    assert.equal(res.speechReply, ONLINE_LOOKUPS_OFF);
  });

  it('stays off with the online lookups switch via executeKevoAction', async () => {
    const ctx = { switchView: () => {}, onlineLookupsEnabled: () => false };
    const res = await executeKevoAction('news_headlines', {}, ctx);
    assert.equal(res.handled, true);
    assert.equal(res.actionName, 'news_headlines');
    assert.equal(res.speechReply, ONLINE_LOOKUPS_OFF);
  });
});
