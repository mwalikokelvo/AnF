import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sourceTier, rankAdFreeFirst, groupUniversalHits, streamHitKind, sourceLabel, fetchOnlineUniversal, UNIVERSAL_GROUPS, type UniversalHit } from '../src/workspace/universal-search.js';
import { SpotubeStreamService, type StreamTrackMetadata } from '../src/workspace/streaming-provider.js';

const hit = (kind: UniversalHit['kind'], title: string, source: string): UniversalHit => ({ kind, title, source, play: () => undefined });

describe('ad-free ranking', () => {
  test('ad-free sources are tier 0, other sources tier 1, YouTube tier 2', () => {
    for (const source of ['local', 'subsonic', 'audius', 'archive', 'audiobook', 'podcast', 'radio']) assert.equal(sourceTier({ source }), 0, source);
    assert.equal(sourceTier({ source: 'spotube' }), 1);
    assert.equal(sourceTier({ source: 'youtube' }), 2);
    assert.equal(sourceTier({ id: 'yt:abc' }), 2);
    assert.equal(sourceTier({ id: 'stream:yt:abc' }), 2);
  });

  test('YouTube goes below every ad-free source and the order inside a tier is kept', () => {
    const ranked = rankAdFreeFirst([
      { id: 'yt:1', source: 'youtube' }, { id: 'a1', source: 'audius' }, { id: 'it', source: 'spotube' },
      { id: 'yt:2', source: 'youtube' }, { id: 'r', source: 'radio' }, { id: 'l', source: 'local' },
    ]);
    assert.deepEqual(ranked.map(x => x.id), ['a1', 'r', 'l', 'it', 'yt:1', 'yt:2']);
  });

  test('"All services" search lists Audius, Internet Archive and LibriVox before YouTube', async () => {
    const t = (id: string, source: StreamTrackMetadata['source']): StreamTrackMetadata => ({ id, title: id, artist: 'x', source });
    const svc = new SpotubeStreamService();
    svc.searchYouTube = async () => [t('yt:a', 'youtube'), t('yt:b', 'youtube')];
    svc.searchAudius = async () => [t('audius:1', 'audius')];
    svc.searchArchiveMusic = async () => [t('ia:music', 'archive')];
    svc.searchAudiobooks = async () => [t('ia:book', 'audiobook')];
    svc.searchTracks = async () => [];
    svc.searchSubsonic = async () => [];
    const found = await svc.searchMultiSource('one two');
    assert.deepEqual(found.map(x => x.id), ['audius:1', 'ia:music', 'ia:book', 'yt:a', 'yt:b']);
  });
});

describe('universal search grouping', () => {
  test('groups come in the fixed order songs, playlists, audiobooks, podcasts, radio, notes and empty groups are dropped', () => {
    const groups = groupUniversalHits([
      hit('note', 'n', 'local'), hit('radio', 'r', 'radio'), hit('song', 's', 'audius'), hit('podcast', 'p', 'podcast'),
    ]);
    assert.deepEqual(groups.map(g => g.label), ['Songs', 'Podcasts', 'Radio', 'Notes']);
    assert.deepEqual(UNIVERSAL_GROUPS.map(g => g.kind), ['song', 'playlist', 'audiobook', 'podcast', 'radio', 'note']);
  });

  test('each group is ranked ad-free first and capped; notes keep a longer list', () => {
    const songs = [hit('song', 'yt', 'youtube'), ...Array.from({ length: 9 }, (_, i) => hit('song', 'a' + i, 'audius'))];
    const notes = Array.from({ length: 30 }, (_, i) => hit('note', 'n' + i, 'local'));
    const [songGroup, noteGroup] = groupUniversalHits([...songs, ...notes]);
    assert.equal(songGroup.hits.length, 8);
    assert.ok(!songGroup.hits.some(h => h.source === 'youtube'), 'YouTube falls off the end when ad-free results fill the group');
    assert.equal(noteGroup.hits.length, 30);
    const small = groupUniversalHits([hit('song', 'yt', 'youtube'), hit('song', 'lib', 'local')]);
    assert.deepEqual(small[0].hits.map(h => h.title), ['lib', 'yt']);
  });

  test('streaming results are audiobooks only from the audiobook search', () => {
    assert.equal(streamHitKind('audiobook'), 'audiobook');
    assert.equal(streamHitKind('youtube'), 'song');
    assert.equal(streamHitKind(undefined), 'song');
    assert.equal(sourceLabel('audiobook'), 'LibriVox');
    assert.equal(sourceLabel('archive'), 'Internet Archive');
  });
});

describe('Ctrl+K wiring', () => {
  const studio = readFileSync(new URL('../src/workspace/studio.ts', import.meta.url), 'utf8');
  const main = readFileSync(new URL('../src/workspace/main.ts', import.meta.url), 'utf8');
  const hub = readFileSync(new URL('../src/workspace/music-hub.ts', import.meta.url), 'utf8');
  test('the Search & commands box groups notes with the Music Hub results and plays them in place', () => {
    assert.match(studio, /media\?:\(query:string,options\?:UniversalSearchOptions\)=>Promise<UniversalHit\[\]>/);
    assert.match(studio, /groupUniversalHits\(\[\.\.\.\(mediaFor===q\?mediaHits:\[\]\),\.\.\.notes\]\)/);
    assert.match(main, /media:\(q,options\)=>musicHub\.universalSearch\(q,options\)/);
  });
  test('the hub searches the library, playlists, podcasts, radio and every streaming source', () => {
    const body = hub.slice(hub.indexOf('universalSearch: async'));
    for (const part of ['for (const t of tracks)', 'for (const p of playlists)', 'for (const f of feeds)', "searchMultiSource(q, { service: 'all'", 'searchRadioStations(q', 'playRadio(r)', 'playPodcastEpisode(ep, f)', 'startPlaylist(p)', 'resolveStreamingTrack(m)']) {
      assert.ok(body.includes(part), part);
    }
  });
});

describe('Ctrl+K online gate', () => {
  const spies = () => {
    let streams = 0, radio = 0;
    return {
      counts: () => [streams, radio],
      searchStreams: async () => { streams++; return ['stream']; },
      searchRadio: async () => { radio++; return ['station']; },
    };
  };

  test('the typing/local path makes zero online calls, lookups on or off', async () => {
    for (const options of [undefined, {}, { online: false }]) {
      for (const enabled of [true, false]) {
        const spy = spies();
        assert.deepEqual(await fetchOnlineUniversal(options, enabled, spy.searchStreams, spy.searchRadio), { streams: [], stations: [] });
        assert.deepEqual(spy.counts(), [0, 0], JSON.stringify(options) + ' enabled=' + enabled);
      }
    }
  });

  test('an explicit online search still makes zero online calls while online lookups are off', async () => {
    const spy = spies();
    assert.deepEqual(await fetchOnlineUniversal({ online: true }, false, spy.searchStreams, spy.searchRadio), { streams: [], stations: [] });
    assert.deepEqual(spy.counts(), [0, 0]);
  });

  test('an explicit online search with lookups on calls streaming and radio once each', async () => {
    const spy = spies();
    assert.deepEqual(await fetchOnlineUniversal({ online: true }, true, spy.searchStreams, spy.searchRadio), { streams: ['stream'], stations: ['station'] });
    assert.deepEqual(spy.counts(), [1, 1]);
  });

  test('a failing online source drops out without losing the other', async () => {
    const found = await fetchOnlineUniversal({ online: true }, true, async () => { throw new Error('down'); }, async () => ['station']);
    assert.deepEqual(found, { streams: [], stations: ['station'] });
  });

  test('wiring: typing asks for local only, online is asked for in exactly one place, behind the hub gate', () => {
    const studio = readFileSync(new URL('../src/workspace/studio.ts', import.meta.url), 'utf8');
    const hub = readFileSync(new URL('../src/workspace/music-hub.ts', import.meta.url), 'utf8');
    assert.ok(studio.includes('media(q,{online:false})'), 'the debounce while typing is local only');
    assert.ok(studio.includes("action('Search streaming and radio online',searchOnline)"), 'online is an explicit button');
    assert.equal((studio.match(/\{online:true\}/g) || []).length, 1, 'only the button handler asks for online');
    assert.ok(studio.includes('if(!onlineLookupsEnabled()){status.textContent=ONLINE_LOOKUPS_OFF;return;}'), 'the button refuses while lookups are off');
    assert.ok(studio.includes("onlineFor='';mediaHits=hits;mediaFor=q;"), 'local results for a new query reset the online marker, so returning to an earlier query cannot strand it');
    const body = hub.slice(hub.indexOf('universalSearch: async'));
    assert.ok(body.includes('fetchOnlineUniversal(options, onlineLookupsEnabled(),'), 'the hub routes streaming and radio through the gate');
    assert.ok(!/await (searchMultiSource|searchRadioStations)\(/.test(body), 'no direct online call left in universalSearch');
  });
});
