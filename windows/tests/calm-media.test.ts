import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  TRANSLATION_LABEL, addNote, addShelfItem, defaultCalmState,
  isOpenableLocator,
  parseCalmState, recordWatch, remainingSeconds, removeShelfItem,
  translateCaptionOffline, validateLocator, visibleSections,
} from '../../shared/domain/calm-media';

const TODAY = '2026-12-31';

test('hide toggles remove sections from the rendered list', () => {
  assert.deepEqual(visibleSections({hideFeed: true,
    hideComments: true, hideRecommendations: true}), []);
  assert.deepEqual(visibleSections({hideFeed: false,
    hideComments: true, hideRecommendations: false}),
    ['feed', 'recommendations']);
  assert.deepEqual(visibleSections({hideFeed: false,
    hideComments: false, hideRecommendations: false}),
    ['feed', 'comments', 'recommendations']);
});

test('defaults are calm: all hidden, 60 minute limit', () => {
  const s = defaultCalmState(TODAY);
  assert.deepEqual(visibleSections(s.toggles), []);
  assert.equal(s.dailyLimitMinutes, 60);
  assert.equal(remainingSeconds(s, TODAY), 3600);
});

test('daily limit stops the timer and refuses excess', () => {
  let s = {...defaultCalmState(TODAY), dailyLimitMinutes: 2};
  let r = recordWatch(s, 90, TODAY);
  assert.equal(r.allowed, 90);
  assert.equal(r.stopped, false);
  s = r.state;
  r = recordWatch(s, 90, TODAY);
  assert.equal(r.allowed, 30, 'only the room left is allowed');
  assert.equal(r.stopped, true);
  s = r.state;
  assert.equal(remainingSeconds(s, TODAY), 0);
  r = recordWatch(s, 60, TODAY);
  assert.equal(r.allowed, 0, 'past the limit is refused');
  assert.equal(r.stopped, true);
});

test('usage rolls over on a new day', () => {
  let s = {...defaultCalmState(TODAY), dailyLimitMinutes: 1};
  s = recordWatch(s, 60, TODAY).state;
  assert.equal(remainingSeconds(s, TODAY), 0);
  assert.equal(remainingSeconds(s, '2027-01-01'), 60);
  const r = recordWatch(s, 30, '2027-01-01');
  assert.equal(r.allowed, 30);
  assert.equal(r.state.usageSeconds, 30);
});

test('shelf is local, validated, deduped, removable', () => {
  let s = defaultCalmState(TODAY);
  let r = addShelfItem(s, 'Morning podcast', 'rss-podcast',
    'https://example.org/feed.xml', '2026-12-31T10:00:00Z');
  assert.equal(r.error, null);
  s = r.state;
  assert.equal(s.shelf.length, 1);
  r = addShelfItem(s, 'Morning podcast', 'rss-podcast',
    'https://example.org/feed.xml', '2026-12-31T11:00:00Z');
  assert.match(r.error ?? '', /already/);
  r = addShelfItem(s, 'Bad', 'own-library',
    'javascript:alert(1)', '2026-12-31T11:00:00Z');
  assert.match(r.error ?? '', /only https/);
  r = addShelfItem(s, 'Plain http', 'user-instance',
    'http://example.org/', '2026-12-31T11:00:00Z');
  assert.match(r.error ?? '', /only https/);
  r = addShelfItem(s, 'Family videos', 'own-library',
    'Videos/Family', '2026-12-31T11:00:00Z');
  assert.equal(r.error, null, 'local library label is fine');
  s = removeShelfItem(r.state, s.shelf[0].id);
  assert.equal(s.shelf.length, 1);
  assert.equal(s.shelf[0].title, 'Family videos');
});

test('locator allowlist: https or scheme-free label only', () => {
  for (const bad of ['javascript:x', 'data:text/html,x',
    'blob:https://x', 'file:///etc/passwd', '', 'http://x.org/',
    'ftp://x.org/f', 'intent://x#Intent;scheme=https;end',
    'chrome://settings', 'spotify:track:abc', 'mailto:a@b.c',
    'tel:+15551234567', 'ws://x.org/', 'wss://x.org/',
    'magnet:?xt=urn:btih:abc', 'bitcoin:abc', 'unknown-scheme:x',
    '//evil.example/x', 'https:evil.example', 'https:///path',
    'https://exa mple.org/', '\\\\evil.example\\x',
    'java\tscript:x', 'HTTPS ://x.org/'])
    assert.notEqual(validateLocator(bad), null, bad);
  assert.equal(validateLocator('https://example.org/x'), null);
  assert.equal(validateLocator('Videos/Family'), null);
  assert.equal(validateLocator('My Videos - 2026'), null);
  assert.equal(isOpenableLocator('https://example.org/x'), true);
  assert.equal(isOpenableLocator('Videos/Family'), false);
  assert.equal(isOpenableLocator('javascript:x'), false);
});

test('state survives a restart round-trip, garbage falls back', () => {
  let s = defaultCalmState(TODAY);
  s = addShelfItem(s, 'Lectures', 'user-instance',
    'https://videos.example.org/', '2026-12-31T10:00:00Z').state;
  s = {...s, toggles: {...s.toggles, hideFeed: false}};
  s = addNote(s, s.shelf[0].id, 'watch with notes');
  const back = parseCalmState(JSON.stringify(s), TODAY);
  assert.equal(back.shelf.length, 1);
  assert.equal(back.toggles.hideFeed, false);
  assert.equal(back.toggles.hideComments, true);
  assert.deepEqual(back.notes[back.shelf[0].id],
    ['watch with notes']);
  const junk = parseCalmState('{not json', TODAY);
  assert.deepEqual(visibleSections(junk.toggles), []);
  const poisoned = parseCalmState(JSON.stringify({shelf: [
    {id: 'x', title: 'x', source: 'rss-podcast',
      locator: 'javascript:alert(1)', addedAt: ''},
    {id: 'z', title: 'z', source: 'rss-podcast',
      locator: 'ftp://example.org/f', addedAt: ''},
    {id: 'y', title: 'y', source: 'nope',
      locator: 'https://example.org/', addedAt: ''},
  ], dailyLimitMinutes: 99999}), TODAY);
  assert.equal(poisoned.shelf.length, 0);
  assert.equal(poisoned.dailyLimitMinutes, 1440);
});

test('offline caption translation, honest coverage', () => {
  const r = translateCaptionOffline(
    'Hola amigos, gracias por la música', 'es-en');
  assert.match(r.text, /Hello friends/);
  assert.match(r.text, /thank you/);
  assert.ok(r.coverage > 0.7, String(r.coverage));
  const unknown = translateCaptionOffline('Xyzzy plover', 'es-en');
  assert.equal(unknown.text, 'Xyzzy plover',
    'unknown words stay as written');
  assert.equal(unknown.coverage, 0);
  const back = translateCaptionOffline('hello friends', 'en-es');
  assert.match(back.text, /hola amigos/i);
  assert.match(TRANSLATION_LABEL, /no network/);
  assert.match(TRANSLATION_LABEL, /not a/);
});

test('no extraction, fetching, or ad skipping in calm media code',
  () => {
    // Banned: extractor/download tools and endpoints, ad/sponsor
    // skipping, stream proxies, and every network API. The panel
    // must stay local; opening an https shelf item at its source
    // is the only way out, labelled leaves-app.
    const banned = new RegExp([
      'yt-dlp', 'youtube-dl', 'yt-dl', 'streamlink', 'cobalt',
      'sponsorblock', 'adblock', 'skip[-_ ]?ads?', 'googlevideo',
      'videoplayback', '\\.m3u8', 'piped\\.', 'invidious',
      'aria2', '\\bwget\\b', '\\bcurl\\b', 'ffmpeg',
      'fetch\\s*\\(', 'XMLHttpRequest', 'WebSocket',
      'EventSource', 'sendBeacon', 'importScripts',
      'createObjectURL', '\\.download\\s*=', 'eval\\s*\\(',
      'new Function', 'background[-_ ]?play',
    ].join('|'), 'i');
    for (const f of ['shared/domain/calm-media.ts',
      'windows/src/workspace/calm-media-panel.ts',
      'scripts/app-qa/calm-media.mjs']) {
      const src = readFileSync(new URL(`../../${f}`,
        import.meta.url), 'utf8');
      assert.doesNotMatch(src, banned,
        `${f}: use the official player or a user-pasted ` +
        'instance instead');
    }
    const panel = readFileSync(new URL(
      '../src/workspace/calm-media-panel.ts',
      import.meta.url), 'utf8');
    // Double-start guard and honest open action are wired.
    assert.match(panel, /timer is already running/);
    assert.match(panel, /Open at source \(leaves app\)/);
    assert.match(panel, /rel: 'noopener noreferrer'/);
    assert.doesNotMatch(panel, /playback (is )?stopped/i);
  });

test('panel is wired into the dashboard', () => {
  const dash = readFileSync(new URL(
    '../src/workspace/dashboard.ts', import.meta.url), 'utf8');
  assert.match(dash, /createCalmMediaPanel\(\)/);
});
