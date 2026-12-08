import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseMoodRequest, buildMoodQueue, formatMoodQueueReply, seededShuffle, MOOD_QUEUE_LIMIT, type Mood } from '../src/workspace/jarvis/voice/kevo-dj';
import { parseRadioSearchRequest, searchRadioStationsVoice, formatRadioSearchReply } from '../src/workspace/jarvis/voice/kevo-radio-search';
import { parseDiscoveryRequest, discoverMusic, formatDiscoveryReply } from '../src/workspace/jarvis/voice/kevo-discovery';
import { JarvisVoiceAgent, splitRequests, type JarvisActionContext } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { executeKevoAction } from '../src/workspace/jarvis/voice/kevo-actions';
import type { TrackMeta } from '../src/workspace/jarvis/voice/kevo-recommend';

const LIBRARY: TrackMeta[] = [
  { title: 'Midnight City', artist: 'M83', album: 'Hurry Up', genre: 'Electronic' },
  { title: 'Weightless', artist: 'Marconi Union', album: 'Weightless', genre: 'Ambient' },
  { title: 'Clair de Lune', artist: 'Debussy', album: 'Suite bergamasque', genre: 'Classical' },
  { title: 'Blue in Green', artist: 'Miles Davis', album: 'Kind of Blue', genre: 'Jazz' },
  { title: 'Uptown Funk', artist: 'Mark Ronson', album: 'Uptown Special', genre: 'Funk' },
  { title: 'Eye of the Tiger', artist: 'Survivor', album: 'Eye of the Tiger', genre: 'Rock' },
  { title: 'Lo-Fi Study Beats', artist: 'Chillhop', album: 'Beats', genre: 'Lo-Fi' },
  { title: 'Safari', artist: 'Sauti Sol', album: 'Live', genre: 'Afrobeats' },
  { title: 'Untitled Track', artist: 'Unknown', album: 'Demos' },
];

describe('Kevo: DJ / mood queue by voice', () => {
  it('parses mood requests in all six moods', () => {
    assert.equal(parseMoodRequest('play something upbeat'), 'upbeat');
    assert.equal(parseMoodRequest('play a chill mix'), 'chill');
    assert.equal(parseMoodRequest('play some focus music'), 'focus');
    assert.equal(parseMoodRequest('dj for my workout'), 'workout');
    assert.equal(parseMoodRequest('dj something for my workout'), 'workout');
    assert.equal(parseMoodRequest('play something for my workout'), 'workout');
    assert.equal(parseMoodRequest('play something to sleep to'), 'sleep');
    assert.equal(parseMoodRequest('play a party mix'), 'party');
    assert.equal(parseMoodRequest('put on some relaxing music'), 'chill');
    assert.equal(parseMoodRequest('play something energetic'), 'upbeat');
    assert.equal(parseMoodRequest('play some study music'), 'focus');
    assert.equal(parseMoodRequest('play a bedtime mix'), 'sleep');
    assert.equal(parseMoodRequest('kevo, play something chill please'), 'chill');
  });

  it('does not mistake other requests for mood requests', () => {
    assert.equal(parseMoodRequest('play something like this'), null);
    assert.equal(parseMoodRequest('play music'), null);
    assert.equal(parseMoodRequest('play hello'), null);
    assert.equal(parseMoodRequest('play something'), null);
    assert.equal(parseMoodRequest('dj'), null);
    assert.equal(parseMoodRequest('what is the mood'), null);
    assert.equal(parseMoodRequest('play a jazz radio station'), null);
  });

  it('builds a genre-matched queue first, capped at the limit', () => {
    const chill = buildMoodQueue('chill', LIBRARY);
    assert.equal(chill.fromMetadata, true);
    assert.ok(chill.queue.length >= 2);
    assert.ok(chill.queue.length <= MOOD_QUEUE_LIMIT);
    assert.ok(chill.queue.some((t) => t.title === 'Blue in Green'));
    assert.ok(chill.queue.some((t) => t.title === 'Weightless'));
    const party = buildMoodQueue('party', LIBRARY);
    assert.equal(party.fromMetadata, true);
    assert.ok(party.queue.some((t) => t.title === 'Safari'));
    const sleep = buildMoodQueue('sleep', LIBRARY);
    assert.equal(sleep.fromMetadata, true);
    assert.ok(sleep.queue.some((t) => t.title === 'Clair de Lune'));
  });

  it('falls back to a deterministic shuffle when no genre matches, and says so', () => {
    const noTags: TrackMeta[] = [
      { title: 'One', artist: 'A' },
      { title: 'Two', artist: 'B' },
      { title: 'Three', artist: 'C' },
    ];
    const first = buildMoodQueue('focus', noTags);
    const second = buildMoodQueue('focus', noTags);
    assert.equal(first.fromMetadata, false);
    assert.deepEqual(first.queue, second.queue);
    assert.equal(first.queue.length, 3);
    assert.ok(formatMoodQueueReply('focus', first).includes('no genre tags for focus, so I shuffled your library instead'));
  });

  it('seeded shuffle is stable and a real shuffle', () => {
    const a = seededShuffle(LIBRARY, 'chill|seed');
    const b = seededShuffle(LIBRARY, 'chill|seed');
    const c = seededShuffle(LIBRARY, 'party|seed');
    assert.deepEqual(a, b);
    assert.notDeepEqual(a, c);
    assert.deepEqual([...a.map((t) => t.title)].sort(), [...LIBRARY.map((t) => t.title)].sort());
  });

  it('empty library queues nothing and says so honestly', () => {
    const built = buildMoodQueue('upbeat', []);
    assert.deepEqual(built.queue, []);
    assert.equal(built.fromMetadata, false);
    assert.ok(formatMoodQueueReply('upbeat', built).includes('library is empty'));
  });

  it('formats a matched mood reply without the shuffle note', () => {
    const built = buildMoodQueue('upbeat', LIBRARY);
    const reply = formatMoodQueueReply('upbeat', built);
    assert.ok(reply.startsWith("Here's a upbeat mix, sir:"));
    assert.ok(!reply.includes('shuffled your library'));
  });

  it('plays a mood queue through the dispatcher', async () => {
    const played: TrackMeta[][] = [];
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      getMusicLibrary: () => LIBRARY,
      playTracks: async (tracks) => {
        played.push(tracks);
        return { ok: true, count: tracks.length };
      },
    } as JarvisActionContext);
    const res = await agent.processVoiceInput('play something upbeat');
    assert.equal(res.handled, true);
    assert.equal(res.actionName, 'dj_mood_queue');
    assert.equal(res.status, 'success');
    assert.equal(played.length, 1);
    assert.ok(played[0].length > 0);
    assert.ok(res.speechReply.includes('upbeat mix'));
  });

  it('dispatcher refuses a mood queue honestly when the hub is missing', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {}, getMusicLibrary: () => LIBRARY } as JarvisActionContext);
    const res = await agent.processVoiceInput('play a chill mix');
    assert.equal(res.actionName, 'dj_mood_queue');
    assert.equal(res.status, 'failure');
    assert.ok(res.speechReply.includes('Music Hub'));
  });

  it('dispatcher refuses a mood queue honestly when the library is empty', async () => {
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      getMusicLibrary: () => [],
      playTracks: async () => ({ ok: true, count: 0 }),
    } as JarvisActionContext);
    const res = await agent.processVoiceInput('DJ for my workout');
    assert.equal(res.actionName, 'dj_mood_queue');
    assert.equal(res.status, 'failure');
    assert.ok(res.speechReply.includes('library is empty'));
  });

  it('executes dj_mood_queue via executeKevoAction', async () => {
    const played: TrackMeta[][] = [];
    const result = await executeKevoAction('dj_mood_queue', { mood: 'chill' }, {
      switchView: () => {},
      getMusicLibrary: () => LIBRARY,
      playTracks: async (tracks) => {
        played.push(tracks);
        return { ok: true, count: tracks.length };
      },
    } as JarvisActionContext);
    assert.equal(result.handled, true);
    assert.equal(result.actionName, 'dj_mood_queue');
    assert.equal(result.status, 'success');
    assert.equal(played.length, 1);
    assert.ok(result.speechReply.includes('chill mix'));

    const bad = await executeKevoAction('dj_mood_queue', { mood: 'moody' }, {
      switchView: () => {},
      getMusicLibrary: () => LIBRARY,
      playTracks: async () => ({ ok: true, count: 0 }),
    } as JarvisActionContext);
    assert.equal(bad.status, 'failure');
    assert.equal(bad.reason, 'INVALID_ARGUMENT');
  });

  it('chaining splits a mood request from a following command', () => {
    assert.deepEqual(splitRequests('play something upbeat and tell me the time'), ['play something upbeat', 'tell me the time']);
    assert.deepEqual(splitRequests('play music and dj for my workout'), ['play music', 'dj for my workout']);
  });
});

const RADIO_JAZZ_BYTAG = [
  { stationuuid: 'uuid-1', name: 'Jazz FM', url_resolved: 'https://stream.jazzfm.example/live', country: 'United Kingdom', countrycode: 'GB', tags: 'jazz,smooth', bitrate: 128, codec: 'MP3', votes: 900 },
  { stationuuid: 'uuid-2', name: 'Smooth Jazz 24', url_resolved: 'https://stream.smooth.example/jazz', country: 'United States', countrycode: 'US', tags: 'jazz', bitrate: 192, codec: 'AAC', votes: 400 },
  { stationuuid: '', name: 'Nameless', url_resolved: '', country: 'Nowhere', tags: 'jazz', bitrate: 64 },
];

const RADIO_NAME = [
  { stationuuid: 'uuid-3', name: 'BBC Radio 2', url_resolved: 'https://stream.bbc.example/r2', country: 'United Kingdom', countrycode: 'GB', tags: 'pop,news', bitrate: 128, codec: 'MP3', votes: 5000 },
];

type RadioMock = (url: string, init?: { headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

function radioFetch(routes: Array<{ tag?: string; name?: string; body: unknown }>, opts?: { failHosts?: string[]; failAll?: boolean }): RadioMock {
  return async (url: string) => {
    if (opts?.failAll) throw new Error('network down');
    // Anchored host check (not a substring): the cycle 35 review defect was
    // CodeQL js/incomplete-url-substring-sanitization on substring host checks.
    if (opts?.failHosts?.some((h) => url.startsWith(`https://${h}/`))) throw new Error('mirror down');
    const u = new URL(url);
    for (const route of routes) {
      if (route.tag && u.pathname === `/json/stations/bytag/${route.tag}`) return { ok: true, status: 200, json: async () => route.body };
      if (route.name && u.pathname === '/json/stations/search' && u.searchParams.get('name') === route.name) return { ok: true, status: 200, json: async () => route.body };
    }
    return { ok: true, status: 200, json: async () => [] };
  };
}

function stubFetchRadio(bodyByTag: Array<{ tag: string; body: unknown }>) {
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string) => {
    const u = new URL(url);
    for (const { tag, body } of bodyByTag) {
      if (u.pathname === `/json/stations/bytag/${tag}`) return { ok: true, status: 200, json: async () => body };
    }
    return { ok: true, status: 200, json: async () => [] };
  }) as typeof fetch;
  return () => {
    globalThis.fetch = origFetch;
  };
}

describe('Kevo: internet radio search by voice', () => {
  it('parses radio search requests', () => {
    assert.deepEqual(parseRadioSearchRequest('find a jazz radio station'), { query: 'jazz' });
    assert.deepEqual(parseRadioSearchRequest('find radio stations playing lofi'), { query: 'lofi' });
    assert.deepEqual(parseRadioSearchRequest('play a news radio station'), { query: 'news' });
    assert.deepEqual(parseRadioSearchRequest('play jazz radio'), { query: 'jazz' });
    assert.deepEqual(parseRadioSearchRequest('search radio for jazz'), { query: 'jazz' });
    assert.deepEqual(parseRadioSearchRequest('radio stations for classical'), { query: 'classical' });
    assert.deepEqual(parseRadioSearchRequest('find a radio station'), { query: '' });
    assert.deepEqual(parseRadioSearchRequest('kevo, find a jazz radio station please'), { query: 'jazz' });
  });

  it('does not mistake other requests for radio search', () => {
    assert.equal(parseRadioSearchRequest('play music'), null);
    assert.equal(parseRadioSearchRequest('find a podcast about jazz'), null);
    assert.equal(parseRadioSearchRequest('play a jazz song'), null);
    assert.equal(parseRadioSearchRequest('search radio'), null);
    assert.equal(parseRadioSearchRequest('open radio'), null);
    assert.equal(parseRadioSearchRequest('find a radio'), null);
  });

  it('searches by tag first and returns up to 3 real stations', async () => {
    const stations = await searchRadioStationsVoice('jazz', radioFetch([{ tag: 'jazz', body: RADIO_JAZZ_BYTAG }]));
    assert.equal(stations.length, 2);
    assert.equal(stations[0].name, 'Jazz FM');
    assert.equal(stations[0].country, 'United Kingdom');
    assert.equal(stations[0].bitrate, 128);
    assert.equal(stations[0].streamUrl, 'https://stream.jazzfm.example/live');
    assert.equal(stations[1].name, 'Smooth Jazz 24');
  });

  it('falls back to name search when the tag endpoint is empty', async () => {
    const stations = await searchRadioStationsVoice('bbc', radioFetch([{ tag: 'bbc', body: [] }, { name: 'bbc', body: RADIO_NAME }]));
    assert.equal(stations.length, 1);
    assert.equal(stations[0].name, 'BBC Radio 2');
  });

  it('fails over to the next mirror when the first does not answer', async () => {
    const stations = await searchRadioStationsVoice(
      'jazz',
      radioFetch([{ tag: 'jazz', body: RADIO_JAZZ_BYTAG }], { failHosts: ['de1.api.radio-browser.info'] }),
    );
    assert.equal(stations.length, 2);
    assert.equal(stations[0].name, 'Jazz FM');
  });

  it('returns no stations when the service answers with none', async () => {
    const stations = await searchRadioStationsVoice('zzzzz', radioFetch([]));
    assert.deepEqual(stations, []);
  });

  it('throws honestly when no mirror answers', async () => {
    await assert.rejects(() => searchRadioStationsVoice('jazz', radioFetch([], { failAll: true })), /did not answer/);
  });

  it('throws when every mirror answers with an error status', async () => {
    const failing: RadioMock = async () => ({ ok: false, status: 500, json: async () => ({}) });
    await assert.rejects(() => searchRadioStationsVoice('jazz', failing), /HTTP 500/);
  });

  it('formats station results for speech, with the honest no-playback note', () => {
    const stations = [
      { id: 'radio:uuid-1', stationuuid: 'uuid-1', name: 'Jazz FM', streamUrl: 'https://stream.jazzfm.example/live', country: 'United Kingdom', tags: ['jazz'], bitrate: 128 },
      { id: 'radio:uuid-2', stationuuid: 'uuid-2', name: 'Smooth Jazz 24', streamUrl: 'https://stream.smooth.example/jazz', country: 'United States', tags: ['jazz'], bitrate: 192 },
    ];
    const reply = formatRadioSearchReply('jazz', stations);
    assert.ok(reply.includes('2 radio stations for jazz'));
    assert.ok(reply.includes('1. Jazz FM (United Kingdom), 128kbps'));
    assert.ok(reply.includes('2. Smooth Jazz 24 (United States), 192kbps'));
    assert.ok(reply.includes('Phase 3 streaming fix'));
    assert.ok(!reply.toLowerCase().includes('now playing'));
    assert.equal(formatRadioSearchReply('jazz', []), "I couldn't find any radio stations for jazz, sir.");
  });

  it('searches radio through the dispatcher', async () => {
    const restore = stubFetchRadio([{ tag: 'jazz', body: RADIO_JAZZ_BYTAG }]);
    try {
      const agent = new JarvisVoiceAgent({ switchView: () => {}, onlineLookupsEnabled: () => true });
      const res = await agent.processVoiceInput('find a jazz radio station');
      assert.equal(res.handled, true);
      assert.equal(res.actionName, 'radio_search');
      assert.ok(res.speechReply.includes('Jazz FM'));
      assert.ok(res.speechReply.includes('Phase 3 streaming fix'));
    } finally {
      restore();
    }
  });

  it('refuses radio search when online lookups are off', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {}, onlineLookupsEnabled: () => false });
    const res = await agent.processVoiceInput('find a jazz radio station');
    assert.equal(res.status, 'failure');
    assert.ok(res.speechReply.includes('Online lookups are off'));
  });

  it('executes radio_search via executeKevoAction', async () => {
    const restore = stubFetchRadio([{ tag: 'news', body: [{ stationuuid: 'uuid-9', name: 'News Radio', url_resolved: 'https://news.example/live', country: 'United Kingdom', tags: 'news', bitrate: 96 }] }]);
    try {
      const result = await executeKevoAction('radio_search', { query: 'news' }, {
        switchView: () => {},
        onlineLookupsEnabled: () => true,
      });
      assert.equal(result.handled, true);
      assert.equal(result.actionName, 'radio_search');
      assert.equal(result.status, 'success');
      assert.ok(result.speechReply.includes('News Radio'));
    } finally {
      restore();
    }
  });

  it('chaining splits a radio search from a following command', () => {
    assert.deepEqual(splitRequests('play music and find a jazz radio station'), ['play music', 'find a jazz radio station']);
    assert.deepEqual(splitRequests('tell me the time and play a news radio station'), ['tell me the time', 'play a news radio station']);
  });
});

const AUDIUS_DISCOVERY_BODY = {
  data: [
    { id: 'a1', title: 'Midnight City', duration: 243, user: { name: 'M83', handle: 'm83' } },
    { id: 'a2', title: 'Lo-Fi Study Beats', duration: 180, user: { handle: 'chillhop' } },
    { id: 'a3', title: '', duration: 120, user: { name: 'No Title' } },
  ],
};

const ITUNES_DISCOVERY_BODY = {
  resultCount: 3,
  results: [
    { trackName: 'Midnight City', artistName: 'M83', collectionName: 'Hurry Up, We Are Dreaming' },
    { trackName: 'Hello', artistName: 'Adele', collectionName: '25' },
    { trackName: '', artistName: 'No Title', collectionName: 'X' },
  ],
};

type DiscoveryMock = (url: string, init?: { headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

function discoveryFetch(opts?: { failAudius?: boolean; failITunes?: boolean; failAll?: boolean }): DiscoveryMock {
  return async (url: string) => {
    if (opts?.failAll) throw new Error('network down');
    // Anchored hostname check (not a substring): the cycle 35 review defect was
    // CodeQL js/incomplete-url-substring-sanitization on substring host checks.
    const host = new URL(url).hostname;
    if (host === 'api.audius.co') {
      if (opts?.failAudius) throw new Error('audius down');
      return { ok: true, status: 200, json: async () => AUDIUS_DISCOVERY_BODY };
    }
    if (host === 'itunes.apple.com') {
      if (opts?.failITunes) throw new Error('itunes down');
      return { ok: true, status: 200, json: async () => ITUNES_DISCOVERY_BODY };
    }
    return { ok: true, status: 200, json: async () => ({ data: [], results: [] }) };
  };
}

function stubFetchDiscovery() {
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string) => {
    const host = new URL(url).hostname;
    if (host === 'api.audius.co') return { ok: true, status: 200, json: async () => AUDIUS_DISCOVERY_BODY };
    if (host === 'itunes.apple.com') return { ok: true, status: 200, json: async () => ITUNES_DISCOVERY_BODY };
    return { ok: true, status: 200, json: async () => ({ data: [], results: [] }) };
  }) as typeof fetch;
  return () => {
    globalThis.fetch = origFetch;
  };
}

describe('Kevo: online music discovery by voice', () => {
  it('parses discovery requests', () => {
    assert.deepEqual(parseDiscoveryRequest('find new music like Adele'), { query: 'Adele' });
    assert.deepEqual(parseDiscoveryRequest('discover songs about love'), { query: 'love' });
    assert.deepEqual(parseDiscoveryRequest('find music like M83'), { query: 'M83' });
    assert.deepEqual(parseDiscoveryRequest('discover new tracks about summer'), { query: 'summer' });
    assert.deepEqual(parseDiscoveryRequest('show me music similar to Daft Punk'), { query: 'Daft Punk' });
    assert.deepEqual(parseDiscoveryRequest('find songs on heartbreak'), { query: 'heartbreak' });
    assert.deepEqual(parseDiscoveryRequest('kevo, discover songs about love please'), { query: 'love' });
  });

  it('does not mistake other requests for discovery', () => {
    assert.equal(parseDiscoveryRequest('find new music'), null);
    assert.equal(parseDiscoveryRequest('discover music'), null);
    assert.equal(parseDiscoveryRequest('play music like this'), null);
    assert.equal(parseDiscoveryRequest('search spotify for Adele'), null);
    assert.equal(parseDiscoveryRequest('find a podcast about jazz'), null);
    assert.equal(parseDiscoveryRequest('find new books like Dune'), null);
  });

  it('merges Audius and iTunes, de-duplicates, and caps at 3', async () => {
    const results = await discoverMusic('M83', discoveryFetch());
    assert.equal(results.length, 3);
    assert.deepEqual(results[0], { title: 'Midnight City', artist: 'M83', source: 'Audius' });
    assert.deepEqual(results[1], { title: 'Lo-Fi Study Beats', artist: 'chillhop', source: 'Audius' });
    assert.deepEqual(results[2], { title: 'Hello', artist: 'Adele', source: 'iTunes' });
  });

  it('uses the other service when one does not answer', async () => {
    const itunesOnly = await discoverMusic('Adele', discoveryFetch({ failAudius: true }));
    assert.equal(itunesOnly.length, 2);
    assert.ok(itunesOnly.every((t) => t.source === 'iTunes'));
    const audiusOnly = await discoverMusic('M83', discoveryFetch({ failITunes: true }));
    assert.equal(audiusOnly.length, 2);
    assert.ok(audiusOnly.every((t) => t.source === 'Audius'));
  });

  it('returns no discoveries when both services answer with none', async () => {
    const empty: DiscoveryMock = async () => ({ ok: true, status: 200, json: async () => ({ data: [], results: [] }) });
    assert.deepEqual(await discoverMusic('zzzzz', empty), []);
  });

  it('throws honestly when neither service answers', async () => {
    await assert.rejects(() => discoverMusic('Adele', discoveryFetch({ failAll: true })), /did not answer/);
  });

  it('formats discovery results for speech, top 3 only', () => {
    const results = [
      { title: 'Midnight City', artist: 'M83', source: 'Audius' as const },
      { title: 'Hello', artist: 'Adele', source: 'iTunes' as const },
    ];
    const reply = formatDiscoveryReply('M83', results);
    assert.ok(reply.startsWith('I found 2 new tracks like M83, sir.'));
    assert.ok(reply.includes('1. Midnight City by M83 (Audius)'));
    assert.ok(reply.includes('2. Hello by Adele (iTunes)'));
    assert.equal(formatDiscoveryReply('M83', []), "I couldn't find any new music like M83, sir.");
  });

  it('discovers music through the dispatcher', async () => {
    const restore = stubFetchDiscovery();
    try {
      const agent = new JarvisVoiceAgent({ switchView: () => {}, onlineLookupsEnabled: () => true });
      const res = await agent.processVoiceInput('find new music like Adele');
      assert.equal(res.handled, true);
      assert.equal(res.actionName, 'music_discovery');
      assert.ok(res.speechReply.includes('Midnight City by M83'));
      assert.ok(res.speechReply.includes('Hello by Adele'));
    } finally {
      restore();
    }
  });

  it('refuses discovery when online lookups are off', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {}, onlineLookupsEnabled: () => false });
    const res = await agent.processVoiceInput('discover songs about love');
    assert.equal(res.status, 'failure');
    assert.ok(res.speechReply.includes('Online lookups are off'));
  });

  it('executes discover_music via executeKevoAction', async () => {
    const restore = stubFetchDiscovery();
    try {
      const result = await executeKevoAction('discover_music', { query: 'Adele' }, {
        switchView: () => {},
        onlineLookupsEnabled: () => true,
      });
      assert.equal(result.handled, true);
      assert.equal(result.actionName, 'discover_music');
      assert.equal(result.status, 'success');
      assert.ok(result.speechReply.includes('Midnight City'));

      const empty = await executeKevoAction('discover_music', { query: '' }, {
        switchView: () => {},
        onlineLookupsEnabled: () => true,
      });
      assert.equal(empty.status, 'failure');
      assert.equal(empty.reason, 'INVALID_ARGUMENT');
    } finally {
      restore();
    }
  });

  it('chaining splits a discovery request from a following command', () => {
    assert.deepEqual(splitRequests('find new music like Adele and tell me the time'), ['find new music like Adele', 'tell me the time']);
    assert.deepEqual(splitRequests('play music and discover songs about love'), ['play music', 'discover songs about love']);
  });
});
