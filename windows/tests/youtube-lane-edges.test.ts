// Edge tests for the YouTube embed lane (#402). (Grok, Test Writer, Dec 13 evening)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addPick, isExtractedYouTubeUrl, isYouTubeEmbedUrl, parsePicks, parseYouTubeLaneId,
  parseYouTubePlaylistId, youTubeEmbedUrl, youTubePlaylistEmbedUrl, youTubeVideoIdOf,
  type YouTubePick,
} from '../src/workspace/youtube-lane';

const ID = 'dQw4w9WgXcQ';
const LIST = 'PL1234567890abc';

test('a pasted playlist keeps its list: "videoseries" is never taken for a video id', () => {
  const embed = youTubePlaylistEmbedUrl(LIST);
  assert.equal(parseYouTubeLaneId(embed), null);
  assert.equal(parseYouTubeLaneId(`https://www.youtube.com/embed/videoseries?list=${LIST}`), null);
  assert.equal(parseYouTubePlaylistId(`https://www.youtube.com/embed/videoseries?list=${LIST}`), LIST);
  // The pasted-playlist track (music-hub playDirect) must not be rewritten to a single-video embed by ensurePlayable.
  assert.equal(youTubeVideoIdOf({ id: `stream:ytlist:${LIST}`, streamUrl: embed }), null);
});

test('link shapes people paste: no scheme, mobile, share links, shorts, live, padded', () => {
  for (const raw of [
    `youtube.com/watch?v=${ID}`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}?si=abc123`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/live/${ID}?feature=share`,
    `  ${ID}  `,
  ]) assert.equal(parseYouTubeLaneId(raw), ID, raw);
  // A watch link inside a playlist plays the video; the list is still readable.
  assert.equal(parseYouTubeLaneId(`https://www.youtube.com/watch?v=${ID}&list=${LIST}`), ID);
  assert.equal(parseYouTubePlaylistId(`https://www.youtube.com/watch?v=${ID}&list=${LIST}`), LIST);
});

test('look-alike hosts never count as YouTube', () => {
  for (const raw of [
    `https://www.youtube.com.evil.com/watch?v=${ID}`,
    `https://www.youtube.com@evil.com/watch?v=${ID}`,
    `https://evil.com/?u=https://youtube.com/watch?v=${ID}`,
    `https://notyoutube.com/watch?v=${ID}`,
    'https://youtu.be/',
  ]) assert.equal(parseYouTubeLaneId(raw), null, raw);
  assert.equal(parseYouTubePlaylistId(`https://evil.com/playlist?list=${LIST}`), null);
  assert.equal(isYouTubeEmbedUrl(`https://www.youtube.com.evil.com/embed/${ID}`), false);
  assert.equal(isYouTubeEmbedUrl(null), false);
});

test('extracted media hosts are spotted exactly, including googlevideo subdomains only', () => {
  assert.equal(isExtractedYouTubeUrl('https://r1---sn-abc.googlevideo.com/videoplayback?x=1'), true);
  assert.equal(isExtractedYouTubeUrl('https://googlevideo.com.evil.com/v'), false);
  assert.equal(isExtractedYouTubeUrl('not a url'), false);
  assert.equal(isExtractedYouTubeUrl(undefined), false);
  // An old extracted URL on a yt: item still routes to the embed by its id.
  assert.equal(youTubeVideoIdOf({ id: `yt:${ID}`, streamUrl: 'https://r1---sn-abc.googlevideo.com/videoplayback' }), ID);
  assert.equal(youTubeVideoIdOf({ id: 'yt:short' }), null);
});

test('embed without autoplay says so; no key ever', () => {
  const url = youTubeEmbedUrl(ID, false);
  assert.match(url, /[?&]autoplay=0(&|$)/);
  assert.doesNotMatch(url, /key=/);
  assert.throws(() => youTubePlaylistEmbedUrl('short'));
});

test('picks survive bad storage, stay deduped, newest first, capped at 200', () => {
  assert.deepEqual(parsePicks('{}'), []);
  assert.deepEqual(parsePicks('not json'), []);
  assert.deepEqual(parsePicks('[null, 3, "x"]'), []);
  const pick = (n: number): YouTubePick => ({ videoId: `abcdefghi${String(n).padStart(2, '0')}`, title: `T${n}`, artist: 'A', addedAt: n });
  const a = pick(1), b = pick(2);
  assert.deepEqual(addPick([a, b], { ...b, addedAt: 9 }).map((p) => p.videoId), [b.videoId, a.videoId]);
  const many = Array.from({ length: 205 }, (_, i) => ({ videoId: `v${String(i).padStart(10, '0')}`, title: 't', artist: 'a', addedAt: i }));
  assert.equal(parsePicks(JSON.stringify(many)).length, 200);
  assert.equal(addPick(many.slice(0, 200), pick(3)).length, 200);
  assert.equal(addPick(many.slice(0, 200), pick(3))[0].videoId, pick(3).videoId);
});
