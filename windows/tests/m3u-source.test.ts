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
