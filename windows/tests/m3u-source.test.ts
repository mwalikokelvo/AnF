import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSourceInput, isM3uSourceUrl, fetchM3uSource, isHlsStream, searchChannels } from '../src/workspace/m3u-source';

const PLAYLIST = `#EXTM3U
#EXTINF:-1 tvg-logo="https://example.com/a.png" group-title="News, World",Channel One
https://stream.example.com/one.m3u8
#EXTINF:-1 group-title="Music",Channel Two
https://stream.example.com/two.m3u8
`;

const okFetch = async () => new Response(PLAYLIST, { status: 200 });

test('both iptv-org playlist forms verify as M3U sources', async () => {
  for (const url of [
    'https://iptv-org.github.io/iptv/index.m3u',
    'https://raw.githubusercontent.com/iptv-org/iptv/gh-pages/index.m3u',
  ]) {
    assert.equal(isM3uSourceUrl(url), true);
    const source = await fetchM3uSource(url, okFetch);
    assert.equal(source.channels.length, 2);
    assert.equal(source.channels[0].name, 'Channel One');
    assert.equal(source.channels[0].group, 'News, World');
    assert.equal(source.channels[0].logoUrl, 'https://example.com/a.png');
    assert.equal(source.channels[0].streamUrl, 'https://stream.example.com/one.m3u8');
  }
});

test('spaces pasted into the link are removed', async () => {
  assert.equal(
    normalizeSourceInput(' https://iptv-org.github.io/iptv/index .m3u '),
    'https://iptv-org.github.io/iptv/index.m3u'
  );
  const source = await fetchM3uSource('https://raw.githubusercontent.com /iptv-org/iptv/gh-pages/index.m3u', okFetch);
  assert.equal(source.channels.length, 2);
});

test('author and repository inputs are not M3U sources', () => {
  assert.equal(isM3uSourceUrl('iptv-org'), false);
  assert.equal(isM3uSourceUrl('https://github.com/iptv-org/iptv'), false);
});

test('errors are plain language', async () => {
  await assert.rejects(fetchM3uSource('iptv-org', okFetch), /ending in \.m3u/);
  await assert.rejects(
    fetchM3uSource('https://example.com/missing.m3u', async () => new Response('', { status: 404 })),
    /not found/
  );
  await assert.rejects(
    fetchM3uSource('https://example.com/down.m3u', async () => { throw new Error('socket'); }),
    /Could not reach/
  );
  await assert.rejects(
    fetchM3uSource('https://example.com/empty.m3u', async () => new Response('#EXTM3U\n', { status: 200 })),
    /No channels/
  );
});

test('channel search matches name and group, capped', async () => {
  const { channels } = await fetchM3uSource('https://iptv-org.github.io/iptv/index.m3u', okFetch);
  assert.equal(searchChannels(channels, 'two').length, 1);
  assert.equal(searchChannels(channels, 'news').length, 1);
  assert.equal(searchChannels(channels, '', 1).length, 1);
});

test('isHlsStream detects .m3u8 channels only',()=>{assert.equal(isHlsStream('https://x.example/a.m3u8?token=1'),true);assert.equal(isHlsStream('https://x.example/a.mp3'),false);assert.equal(isHlsStream('not a url'),false);});

import { channelsFromM3u, channelMatchesPreset, presetCounts, M3U_PRESETS } from '../src/workspace/m3u-source';

const PRESET_PLAYLIST = `#EXTM3U
#EXTINF:-1 tvg-id="CitizenTV.ke@SD" group-title="General",Citizen TV
https://stream.example.com/citizen.m3u8
#EXTINF:-1 tvg-id="LaLiga.es@SD" group-title="Sports",La Liga TV
https://stream.example.com/laliga.m3u8
#EXTINF:-1 tvg-id="EWTN.us@SD" group-title="Religious",EWTN Catholic
https://stream.example.com/ewtn.m3u8
#EXTINF:-1 tvg-id="3ABN.us@SD" group-title="Religious",3ABN English
https://stream.example.com/3abn.m3u8
#EXTINF:-1 tvg-id="Cine.mx@SD" group-title="Movies",Cine Latino
https://stream.example.com/cine.m3u8
#EXTINF:-1 tvg-id="Serie.ar@SD" group-title="Series",Serie Total
https://stream.example.com/serie.m3u8
#EXTINF:-1 tvg-id="Golf.us@SD" group-title="Sports",Golf Channel
https://stream.example.com/golf.m3u8
#EXTINF:-1 tvg-id="News.de@SD" group-title="News",Nachrichten
https://stream.example.com/news.m3u8
`;

test('preset filters match by country, category and name with honest basis', () => {
  const channels = channelsFromM3u(PRESET_PLAYLIST);
  assert.equal(channels.length, 8);
  assert.equal(channels[0].tvgId, 'CitizenTV.ke@SD');
  const names = (preset: Parameters<typeof channelMatchesPreset>[1]) =>
    channels.filter((c) => channelMatchesPreset(c, preset)).map((c) => c.name);
  assert.deepEqual(names('kenya'), ['Citizen TV']);
  assert.ok(names('english').includes('Citizen TV'));
  assert.ok(names('english').includes('EWTN Catholic'));
  assert.ok(!names('english').includes('Nachrichten'));
  assert.deepEqual(names('spanish').sort(), ['Cine Latino', 'La Liga TV', 'Serie Total']);
  assert.deepEqual(names('football'), ['La Liga TV']); // golf excluded
  assert.deepEqual(names('movies').sort(), ['Cine Latino', 'Serie Total']);
  assert.deepEqual(names('catholic'), ['EWTN Catholic']); // other religious excluded
  assert.equal(names('all').length, 8);
  assert.ok(!names('mine').includes('Nachrichten'));
  assert.ok(!names('mine').includes('Golf Channel') || names('english').includes('Golf Channel'));
  const counts = presetCounts(channels);
  assert.equal(counts.kenya, 1);
  assert.equal(counts.all, 8);
  for (const preset of M3U_PRESETS) assert.ok(preset.basis.length > 10, preset.id);
  assert.equal(searchChannels(channels, 'cine', 100, 'spanish').length, 1);
  assert.equal(searchChannels(channels, 'cine', 100, 'kenya').length, 0);
});
