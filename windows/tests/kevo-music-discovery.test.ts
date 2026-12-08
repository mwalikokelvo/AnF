import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseLyricsRequest, formatLyricsReply, firstLyricLines, trackLabel } from '../src/workspace/jarvis/voice/kevo-lyrics';
import { parsePodcastSearchRequest, searchPodcasts, formatPodcastSearchReply, type PodcastResult } from '../src/workspace/jarvis/voice/kevo-podcasts';
import { parseSpotifySearchRequest, spotifySearchUrl, formatSpotifySearchReply, formatSpotifySearchReplyWithUrl } from '../src/workspace/jarvis/voice/kevo-spotify-search';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { executeKevoAction } from '../src/workspace/jarvis/voice/kevo-actions';

const LRC = `[ti:Midnight City]
[ar:M83]
[00:01.00] Waiting in a car
[00:05.00] Waiting for a ride in the dark
[00:10.00] The night is young
plain line with no stamp
[00:15.00] [Chorus]
[00:20.00] The city is my church`;

describe('Kevo: lyrics by voice', () => {
  it('parses current-track lyrics requests', () => {
    assert.deepEqual(parseLyricsRequest('what are the lyrics'), { kind: 'current' });
    assert.deepEqual(parseLyricsRequest("kevo, what are the lyrics?"), { kind: 'current' });
    assert.deepEqual(parseLyricsRequest('show me the lyrics'), { kind: 'current' });
    assert.deepEqual(parseLyricsRequest('what are the lyrics to this song'), { kind: 'current' });
    assert.deepEqual(parseLyricsRequest('lyrics for this song'), { kind: 'current' });
    assert.deepEqual(parseLyricsRequest('read the lyrics'), { kind: 'current' });
    assert.deepEqual(parseLyricsRequest('sing along'), { kind: 'current' });
    assert.deepEqual(parseLyricsRequest('lyrics'), { kind: 'current' });
  });

  it('parses named-song lyrics requests', () => {
    assert.deepEqual(parseLyricsRequest('what are the lyrics to Bohemian Rhapsody by Queen'), {
      kind: 'song',
      title: 'Bohemian Rhapsody',
      artist: 'Queen',
    });
    assert.deepEqual(parseLyricsRequest('lyrics to Hello by Adele'), { kind: 'song', title: 'Hello', artist: 'Adele' });
    assert.deepEqual(parseLyricsRequest('show me the lyrics for Imagine'), { kind: 'song', title: 'Imagine' });
    assert.deepEqual(parseLyricsRequest('what are the lyrics to this track'), { kind: 'current' });
  });

  it('does not mistake other music requests for lyrics', () => {
    assert.equal(parseLyricsRequest('play bohemian rhapsody'), null);
    assert.equal(parseLyricsRequest("what's playing"), null);
    assert.equal(parseLyricsRequest('pause music'), null);
    assert.deepEqual(parseLyricsRequest('what are the lyrics to the song'), { kind: 'current' });
  });

  it('reads only the opening lines, timestamps stripped', () => {
    const lines = firstLyricLines(LRC);
    // The provider keeps only the timed lines once any exist, so the plain
    // line is dropped; the bracket-only "[Chorus]" direction is stripped here.
    assert.deepEqual(lines, [
      'Waiting in a car',
      'Waiting for a ride in the dark',
      'The night is young',
      'The city is my church',
    ]);
    assert.equal(firstLyricLines(LRC, 2).length, 2);
    assert.deepEqual(firstLyricLines(''), []);
    assert.deepEqual(firstLyricLines('   '), []);
  });

  it('says honestly when no lyrics exist instead of inventing them', () => {
    assert.equal(
      formatLyricsReply({ title: 'Unknown Song', artist: 'Nobody' }, null),
      "I couldn't find lyrics for Unknown Song by Nobody, sir.",
    );
    assert.equal(
      formatLyricsReply({ title: 'Unknown Song' }, ''),
      "I couldn't find lyrics for Unknown Song, sir.",
    );
    const reply = formatLyricsReply({ title: 'Midnight City', artist: 'M83' }, LRC);
    assert.ok(reply.startsWith('Here are the first lines of Midnight City by M83, sir.'));
    assert.ok(reply.includes('Waiting in a car'));
    assert.ok(!reply.includes('[00:01.00]'));
    assert.ok(reply.includes('The full lyrics are in the Music Hub.'));
    assert.equal(trackLabel({ title: 'Hello', artist: 'Adele' }), 'Hello by Adele');
    assert.equal(trackLabel({ title: 'Hello' }), 'Hello');
  });

  it('answers lyrics for the current track through the dispatcher', async () => {
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      onlineLookupsEnabled: () => true,
      getCurrentTrack: () => ({ title: 'Midnight City', artist: 'M83' }),
      getLyricsForTrack: async () => LRC,
    });
    const res = await agent.processVoiceInput('What are the lyrics?');
    assert.equal(res.handled, true);
    assert.equal(res.actionName, 'lyrics');
    assert.ok(res.speechReply.includes('Waiting in a car'));
    assert.ok(!res.speechReply.includes('[00:01.00]'));
  });

  it('says so when the current track has no lyrics, and when nothing plays', async () => {
    const noLyrics = new JarvisVoiceAgent({
      switchView: () => {},
      onlineLookupsEnabled: () => true,
      getCurrentTrack: () => ({ title: 'Rare Track', artist: 'Someone' }),
      getLyricsForTrack: async () => null,
    });
    const res1 = await noLyrics.processVoiceInput('what are the lyrics');
    assert.equal(res1.speechReply, "I couldn't find lyrics for Rare Track by Someone, sir.");

    const nothingPlaying = new JarvisVoiceAgent({
      switchView: () => {},
      onlineLookupsEnabled: () => true,
      getCurrentTrack: () => null,
      getLyricsForTrack: async () => LRC,
    });
    const res2 = await nothingPlaying.processVoiceInput('what are the lyrics');
    assert.ok(res2.speechReply.includes('Nothing is playing right now'));

    const named = new JarvisVoiceAgent({
      switchView: () => {},
      onlineLookupsEnabled: () => true,
      getCurrentTrack: () => null,
      getLyricsForTrack: async (track) => (track.title.toLowerCase() === 'imagine' ? 'Imagine all the people\nLiving for today' : null),
    });
    const res3 = await named.processVoiceInput('what are the lyrics to Imagine');
    assert.ok(res3.speechReply.includes('Imagine all the people'));
  });

  it('refuses lyrics when online lookups are off', async () => {
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      onlineLookupsEnabled: () => false,
      getCurrentTrack: () => ({ title: 'Midnight City', artist: 'M83' }),
      getLyricsForTrack: async () => LRC,
    });
    const res = await agent.processVoiceInput('what are the lyrics');
    assert.equal(res.status, 'failure');
    assert.ok(res.speechReply.includes('Online lookups are off'));
  });

  it('executes the lyrics action via executeKevoAction', async () => {
    const context = {
      switchView: () => {},
      onlineLookupsEnabled: () => true,
      getCurrentTrack: () => ({ title: 'Starlight', artist: 'Muse' }),
      getLyricsForTrack: async () => 'Far away\nThis ship is taking me far away',
    };
    const result = await executeKevoAction('lyrics', {}, context);
    assert.equal(result.handled, true);
    assert.equal(result.actionName, 'lyrics');
    assert.ok(result.speechReply.includes('Far away'));
    assert.equal(result.status, 'success');

    const named = await executeKevoAction(
      'lyrics',
      { title: 'Imagine', artist: 'John Lennon' },
      { ...context, getLyricsForTrack: async () => null },
    );
    assert.equal(named.speechReply, "I couldn't find lyrics for Imagine by John Lennon, sir.");

    const off = await executeKevoAction('lyrics', {}, { ...context, onlineLookupsEnabled: () => false });
    assert.equal(off.status, 'failure');
    assert.ok(off.speechReply.includes('Online lookups are off'));
  });
});

const ITUNES_BODY = {
  resultCount: 2,
  results: [
    { collectionName: 'The History of Rome', artistName: 'Mike Duncan', feedUrl: 'https://example.com/rome.xml', trackCount: 189, collectionViewUrl: 'https://example.com/rome' },
    { collectionName: 'Hardcore History', artistName: 'Dan Carlin', feedUrl: 'https://example.com/hh.xml', trackCount: 74 },
  ],
};

function stubFetch(body: unknown, ok = true, status = 200) {
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async () => ({ ok, status, json: async () => body })) as typeof fetch;
  return () => {
    globalThis.fetch = origFetch;
  };
}

describe('Kevo: podcast search by voice', () => {
  it('parses podcast search requests', () => {
    assert.equal(parsePodcastSearchRequest('search podcasts for Roman history'), 'Roman history');
    assert.equal(parsePodcastSearchRequest('search podcast for space'), 'space');
    assert.equal(parsePodcastSearchRequest('find a podcast about space'), 'space');
    assert.equal(parsePodcastSearchRequest('find podcasts on cooking'), 'cooking');
    assert.equal(parsePodcastSearchRequest('search for podcasts about true crime'), 'true crime');
    assert.equal(parsePodcastSearchRequest('look for a podcast about chess'), 'chess');
    assert.equal(parsePodcastSearchRequest('podcasts about history'), 'history');
    assert.equal(parsePodcastSearchRequest("kevo, search podcasts for jazz please"), 'jazz');
  });

  it('does not mistake other requests for podcast search', () => {
    assert.equal(parsePodcastSearchRequest('search podcasts'), null);
    assert.equal(parsePodcastSearchRequest('play a podcast'), null);
    assert.equal(parsePodcastSearchRequest('search music for jazz'), null);
    assert.equal(parsePodcastSearchRequest('what podcasts do I follow'), null);
  });

  it('searches iTunes and maps only real fields', async () => {
    const restore = stubFetch(ITUNES_BODY);
    try {
      const results = await searchPodcasts('roman history');
      assert.equal(results.length, 2);
      assert.equal(results[0].collectionName, 'The History of Rome');
      assert.equal(results[0].artistName, 'Mike Duncan');
      assert.equal(results[0].trackCount, 189);
      assert.equal(results[1].collectionName, 'Hardcore History');
      assert.deepEqual(await searchPodcasts(''), []);
      assert.deepEqual(await searchPodcasts('   '), []);
    } finally {
      restore();
    }
  });

  it('returns an empty list when the catalogue has no matches', async () => {
    const restore = stubFetch({ resultCount: 0, results: [] });
    try {
      assert.deepEqual(await searchPodcasts('zzzqqq'), []);
    } finally {
      restore();
    }
  });

  it('throws honestly when the service does not answer', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (() => Promise.reject(new Error('network'))) as typeof fetch;
    try {
      await assert.rejects(() => searchPodcasts('history'), /iTunes podcast search did not answer/);
    } finally {
      globalThis.fetch = origFetch;
    }
    const restore = stubFetch({}, false, 500);
    try {
      await assert.rejects(() => searchPodcasts('history'), /HTTP 500/);
    } finally {
      restore();
    }
  });

  it('formats podcast results for speech, top 3 only', () => {
    const shows: PodcastResult[] = [
      { collectionName: 'Show One', artistName: 'Host A' },
      { collectionName: 'Show Two' },
      { collectionName: 'Show Three', artistName: 'Host C' },
      { collectionName: 'Show Four', artistName: 'Host D' },
    ];
    const reply = formatPodcastSearchReply('history', shows);
    assert.ok(reply.startsWith('I found 4 podcasts about history, sir.'));
    assert.ok(reply.includes('1. Show One by Host A'));
    assert.ok(reply.includes('2. Show Two'));
    assert.ok(reply.includes('3. Show Three by Host C'));
    assert.ok(!reply.includes('Show Four'));
    assert.equal(formatPodcastSearchReply('history', []), "I couldn't find any podcasts about history, sir.");
    assert.equal(
      formatPodcastSearchReply('jazz', [{ collectionName: 'Jazz Notes', artistName: 'Blue' }]),
      'I found 1 podcast about jazz, sir. 1. Jazz Notes by Blue.',
    );
  });

  it('answers podcast search through the dispatcher', async () => {
    const restore = stubFetch(ITUNES_BODY);
    try {
      const agent = new JarvisVoiceAgent({ switchView: () => {}, onlineLookupsEnabled: () => true });
      const res = await agent.processVoiceInput('search podcasts for Roman history');
      assert.equal(res.handled, true);
      assert.equal(res.actionName, 'podcast_search');
      assert.ok(res.speechReply.includes('The History of Rome by Mike Duncan'));
      assert.ok(res.speechReply.includes('Hardcore History by Dan Carlin'));
    } finally {
      restore();
    }
  });

  it('refuses podcast search when online lookups are off', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {}, onlineLookupsEnabled: () => false });
    const res = await agent.processVoiceInput('search podcasts for history');
    assert.equal(res.status, 'failure');
    assert.ok(res.speechReply.includes('Online lookups are off'));
  });

  it('executes podcast_search via executeKevoAction', async () => {
    const restore = stubFetch(ITUNES_BODY);
    try {
      const result = await executeKevoAction('podcast_search', { query: 'roman history' }, {
        switchView: () => {},
        onlineLookupsEnabled: () => true,
      });
      assert.equal(result.handled, true);
      assert.equal(result.actionName, 'podcast_search');
      assert.ok(result.speechReply.includes('The History of Rome'));
      assert.equal(result.status, 'success');

      const empty = await executeKevoAction('podcast_search', { query: '' }, {
        switchView: () => {},
        onlineLookupsEnabled: () => true,
      });
      assert.equal(empty.status, 'failure');
      assert.equal(empty.reason, 'INVALID_ARGUMENT');
    } finally {
      restore();
    }
  });
});

describe('Kevo: Spotify web search by voice', () => {
  it('builds a real Spotify search URL, query encoded', () => {
    assert.equal(spotifySearchUrl('daft punk'), 'https://open.spotify.com/search/daft%20punk');
    assert.equal(spotifySearchUrl('AC/DC'), 'https://open.spotify.com/search/AC%2FDC');
    assert.equal(spotifySearchUrl('  Beyoncé  '), 'https://open.spotify.com/search/Beyonc%C3%A9');
  });

  it('parses Spotify search requests', () => {
    assert.equal(parseSpotifySearchRequest('search spotify for Daft Punk'), 'Daft Punk');
    assert.equal(parseSpotifySearchRequest('search for Adele on spotify'), 'Adele');
    assert.equal(parseSpotifySearchRequest('find Queen on spotify'), 'Queen');
    assert.equal(parseSpotifySearchRequest('look for lofi beats on spotify'), 'lofi beats');
    assert.equal(parseSpotifySearchRequest('spotify search for jazz'), 'jazz');
    assert.equal(parseSpotifySearchRequest('spotify search Miles Davis'), 'Miles Davis');
    assert.equal(parseSpotifySearchRequest("kevo, search spotify for abba please"), 'abba');
  });

  it('does not mistake other requests for Spotify search', () => {
    assert.equal(parseSpotifySearchRequest('open spotify'), null);
    assert.equal(parseSpotifySearchRequest('launch spotify'), null);
    assert.equal(parseSpotifySearchRequest('play hello on spotify'), null);
    assert.equal(parseSpotifySearchRequest('search spotify'), null);
    assert.equal(parseSpotifySearchRequest('search spotify for spotify'), null);
    // "look up …" is claimed by the generic web-search branch first, so it is
    // deliberately not parsed here; a web search for it is a fine answer.
    assert.equal(parseSpotifySearchRequest('look up Daft Punk on spotify'), null);
  });

  it('never claims playback, only opening the search page', () => {
    const reply = formatSpotifySearchReply('Daft Punk');
    assert.ok(reply.includes('opened a Spotify search'));
    assert.ok(reply.includes("AnF can't play Spotify itself"));
    assert.ok(!/playing/i.test(reply));
    const withUrl = formatSpotifySearchReplyWithUrl('Daft Punk', 'https://open.spotify.com/search/Daft%20Punk');
    assert.ok(withUrl.includes('https://open.spotify.com/search/Daft%20Punk'));
    assert.ok(withUrl.includes("AnF can't play Spotify itself"));
    assert.ok(!/playing/i.test(withUrl));
  });

  it('opens the Spotify search URL through the dispatcher', async () => {
    let opened: string | null = null;
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      openUrl: async (url: string) => {
        opened = url;
      },
    });
    const res = await agent.processVoiceInput('search Spotify for Daft Punk');
    assert.equal(res.handled, true);
    assert.equal(res.actionName, 'spotify_search');
    // The dispatcher lowercases spoken input before parsing, so the URL is lowercase.
    assert.equal(opened, 'https://open.spotify.com/search/daft%20punk');
    assert.ok(res.speechReply.includes('opened a Spotify search'));
    assert.ok(!/playing/i.test(res.speechReply));
  });

  it('answers without a browser opener in dry-run mode', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {}, dryRun: true });
    const res = await agent.processVoiceInput('find Adele on Spotify');
    assert.equal(res.handled, true);
    assert.equal(res.actionName, 'spotify_search');
    assert.equal((res.data as { url?: string } | undefined)?.url, 'https://open.spotify.com/search/adele');
  });

  it('executes spotify_search via executeKevoAction, with and without an opener', async () => {
    let opened: string | null = null;
    const withOpener = await executeKevoAction(
      'spotify_search',
      { query: 'Daft Punk' },
      { switchView: () => {}, openUrl: async (url: string) => { opened = url; } },
    );
    assert.equal(withOpener.handled, true);
    assert.equal(withOpener.actionName, 'spotify_search');
    assert.equal(opened, 'https://open.spotify.com/search/Daft%20Punk');
    assert.equal(withOpener.status, 'success');

    const withoutOpener = await executeKevoAction('spotify_search', { query: 'Queen' }, { switchView: () => {} });
    assert.equal(withoutOpener.handled, true);
    assert.equal((withoutOpener.data as { url?: string } | undefined)?.url, 'https://open.spotify.com/search/Queen');
    assert.ok(!/playing/i.test(withoutOpener.speechReply));

    const empty = await executeKevoAction('spotify_search', { query: '  ' }, { switchView: () => {} });
    assert.equal(empty.status, 'failure');
    assert.equal(empty.reason, 'INVALID_ARGUMENT');
  });
});
