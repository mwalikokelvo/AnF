// Music Hub YouTube embed: play/pause, volume and mute reach the iframe, pasted links and picks
// survive a reload, the oEmbed title lookup cannot hang "Play link", and voice "on YouTube"
// plays in Music Hub (Kelvin asked Dec 13, 11:28 PM PT). (Grok, Bug Fix)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  fetchYouTubeTitle, sendYouTubeCommand, syncYouTubeVolume, youTubeEmbedUrl, youTubePlayerStateOf,
  youTubePlaylistEmbedUrl, youTubeTrackMetadata, youTubeVideoIdOf,
} from '../src/workspace/youtube-lane';
import { streamService, streamMetadataToAudioTrack } from '../src/workspace/streaming-provider';
import { JarvisVoiceAgent, type JarvisActionContext } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { executeKevoAction } from '../src/workspace/jarvis/voice/kevo-actions';

const ID = 'dQw4w9WgXcQ';
const hub = readFileSync(new URL('../src/workspace/music-hub.ts', import.meta.url), 'utf8');

function fakeFrame() {
  const sent: { data: unknown; origin: string }[] = [];
  const frame = { contentWindow: { postMessage: (data: unknown, origin: string) => { sent.push({ data, origin }); } } };
  return { frame: frame as unknown as HTMLIFrameElement, sent };
}

test('IFrame API commands go to the youtube-nocookie embed as {"event":"command","func",args:[]}', () => {
  const { frame, sent } = fakeFrame();
  assert.equal(sendYouTubeCommand(frame, 'pauseVideo'), true);
  assert.equal(sendYouTubeCommand(frame, 'playVideo'), true);
  assert.deepEqual(sent.map((s) => JSON.parse(String(s.data))), [
    { event: 'command', func: 'pauseVideo', args: [] },
    { event: 'command', func: 'playVideo', args: [] },
  ]);
  assert.ok(sent.every((s) => s.origin === 'https://www.youtube-nocookie.com'));
  // No frame (not a YouTube item, or the embed was removed): nothing is sent, nothing throws.
  assert.equal(sendYouTubeCommand(null, 'playVideo'), false);
  assert.equal(sendYouTubeCommand({ contentWindow: null } as unknown as HTMLIFrameElement, 'playVideo'), false);
});

test('hub volume (0-1) and mute reach the embed as setVolume 0-100 and mute/unMute', () => {
  const { frame, sent } = fakeFrame();
  syncYouTubeVolume(frame, 0.4, false);
  syncYouTubeVolume(frame, 1.7, true);
  syncYouTubeVolume(frame, -1, false);
  assert.deepEqual(sent.map((s) => JSON.parse(String(s.data))), [
    { event: 'command', func: 'setVolume', args: [40] },
    { event: 'command', func: 'unMute', args: [] },
    { event: 'command', func: 'setVolume', args: [100] },
    { event: 'command', func: 'mute', args: [] },
    { event: 'command', func: 'setVolume', args: [0] },
    { event: 'command', func: 'unMute', args: [] },
  ]);
});

test('embed state comes from onStateChange and infoDelivery messages', () => {
  assert.equal(youTubePlayerStateOf({ event: 'onStateChange', info: 1 }), 'playing');
  assert.equal(youTubePlayerStateOf({ event: 'onStateChange', info: 2 }), 'paused');
  assert.equal(youTubePlayerStateOf({ event: 'onStateChange', info: 0 }), 'ended');
  assert.equal(youTubePlayerStateOf({ event: 'infoDelivery', info: { playerState: 1, currentTime: 3 } }), 'playing');
  assert.equal(youTubePlayerStateOf({ event: 'infoDelivery', info: { playerState: 2 } }), 'paused');
  assert.equal(youTubePlayerStateOf({ event: 'infoDelivery', info: { currentTime: 3 } }), null);
  assert.equal(youTubePlayerStateOf({ event: 'onStateChange', info: 3 }), null);
  assert.equal(youTubePlayerStateOf(null), null);
  assert.equal(youTubePlayerStateOf('junk'), null);
});

test('the oEmbed title lookup gives up after its timeout instead of hanging Play link', async () => {
  let aborted = false;
  const never = ((_: string, init?: RequestInit) => new Promise<Response>(() => {
    init?.signal?.addEventListener('abort', () => { aborted = true; });
  })) as typeof fetch;
  const started = Date.now();
  assert.equal(await fetchYouTubeTitle(ID, { timeoutMs: 50, fetchImpl: never }), null);
  assert.ok(Date.now() - started < 2000);
  assert.equal(aborted, true);
  // A body that never finishes is cut off too.
  const slowBody = (async () => ({ ok: true, json: () => new Promise(() => {}) })) as unknown as typeof fetch;
  assert.equal(await fetchYouTubeTitle(ID, { timeoutMs: 50, fetchImpl: slowBody }), null);
});

test('the oEmbed title lookup returns title and channel, and null on an error answer or a throw', async () => {
  let asked = '';
  const ok = (async (url: string) => { asked = url; return { ok: true, json: async () => ({ title: 'Song', author_name: 'Channel' }) }; }) as unknown as typeof fetch;
  assert.deepEqual(await fetchYouTubeTitle(ID, { fetchImpl: ok }), { title: 'Song', artist: 'Channel' });
  assert.match(asked, /^https:\/\/www\.youtube\.com\/oembed\?url=/);
  assert.ok(asked.includes(ID));
  const notFound = (async () => ({ ok: false, json: async () => ({}) })) as unknown as typeof fetch;
  assert.equal(await fetchYouTubeTitle(ID, { fetchImpl: notFound }), null);
  const offline = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
  assert.equal(await fetchYouTubeTitle(ID, { fetchImpl: offline }), null);
  assert.equal(await fetchYouTubeTitle('not-an-id', { fetchImpl: ok }), null);
});

test('a pasted YouTube link registered with youTubeTrackMetadata comes back from the cache after a reload', () => {
  const hubId = 'stream:yt:' + ID;
  const meta = youTubeTrackMetadata({ id: hubId, title: 'Pasted', artist: 'Chan', album: 'YouTube', coverUrl: 'https://i.ytimg.com/vi/' + ID + '/hqdefault.jpg', streamUrl: youTubeEmbedUrl(ID) });
  assert.equal(meta.id, 'yt:' + ID);
  assert.equal(meta.source, 'youtube');
  streamService.registerMetadata(meta);
  const cached = streamService.getCachedStreamTrack(hubId);
  assert.ok(cached, 'refresh() finds the pasted track');
  const back = streamMetadataToAudioTrack(cached!, hubId);
  assert.equal(back.id, hubId);
  assert.equal(back.title, 'Pasted');
  assert.equal(youTubeVideoIdOf({ id: back.id, streamUrl: back.streamUrl }), ID);
  // A pasted playlist keeps its playlist embed.
  const list = youTubeTrackMetadata({ id: 'stream:ytlist:PL1234567890abc', title: 'YouTube', artist: 'YouTube', streamUrl: youTubePlaylistEmbedUrl('PL1234567890abc') });
  streamService.registerMetadata(list);
  assert.ok(streamService.getCachedStreamTrack('stream:ytlist:PL1234567890abc')?.streamUrl?.includes('videoseries'));
});

test('Music Hub wiring: Play/Pause and Space ask isPaused(), which reads the embed state for YouTube', () => {
  assert.match(hub, /function isPaused\(\)\{return isYouTubeEmbedUrl\(source\)\?playbackState!=='playing':audio\.paused;\}/);
  assert.match(hub, /const toggle=button\('Play',async\(\)=>\{if\(!current\)return;if\(isPaused\(\)\)await resume\(\);else pause\(\);\}/);
  assert.match(hub, /e\.code==='Space'\)\{e\.preventDefault\(\);if\(isPaused\(\)\)void resume\(\);else pause\(\);\}/);
  assert.match(hub, /const playing=!isPaused\(\)&&playbackState==='playing';/);
  // The embed's own play/pause (its controls, or the end) is followed.
  assert.match(hub, /youTubePlayerStateOf\(d\)/);
  assert.doesNotMatch(hub, /"func":"(play|pause)Video","args":""/);
});

test('Music Hub wiring: volume and mute changes reach the embed', () => {
  assert.match(hub, /audio\.addEventListener\('volumechange',\(\)=>\{if\(isYouTubeEmbedUrl\(source\)\)syncYouTubeVolume\(ytFrameEl\(\),audio\.volume,audio\.muted\);\}\)/);
});

test('Music Hub wiring: pasted tracks, picks and YouTube search results are registered; oEmbed goes through the timeout', () => {
  assert.doesNotMatch(hub, /fetch\(`https:\/\/www\.youtube\.com\/oembed/);
  assert.ok((hub.match(/fetchYouTubeTitle\(/g) ?? []).length >= 2);
  assert.ok((hub.match(/registerMetadata\(youTubeTrackMetadata\(/g) ?? []).length >= 3, 'playDirect, playPick and resolveStreamingTrack register');
});

function voiceAgent(extra: Partial<JarvisActionContext> = {}) {
  const urls: string[] = [];
  const played: (string | undefined)[] = [];
  const agent = new JarvisVoiceAgent({
    switchView: () => {},
    openUrl: async (url) => { urls.push(url); },
    searchMusic: async () => true,
    askAI: async () => 'An answer.',
    playYouTube: async (q) => { played.push(q); return q ? { ok: true, title: 'Hello (Official Video)' } : { ok: true }; },
    ...extra,
  } as JarvisActionContext);
  return { agent, urls, played };
}

test('voice "play X on YouTube" and "search YouTube for X" play in Music Hub, not the browser', async () => {
  const { agent, urls, played } = voiceAgent();
  let r = await agent.processVoiceInput('play Adele hello on YouTube');
  assert.equal(r.actionName, 'youtube_search');
  assert.match(r.speechReply, /Hello \(Official Video\)/);
  assert.match(r.speechReply, /Music Hub/);
  r = await agent.processVoiceInput('search YouTube for lofi');
  assert.equal(r.status, 'success');
  r = await agent.processVoiceInput('play any song in youtube');
  assert.deepEqual(played, ['adele hello', 'lofi', 'popular songs']);
  assert.deepEqual(urls, []);
});

test('voice "play YouTube" / "open YouTube" open YouTube in Music Hub; Google still opens the browser', async () => {
  const { agent, urls, played } = voiceAgent();
  const r = await agent.processVoiceInput('play YouTube');
  assert.match(r.speechReply, /YouTube in Music Hub/);
  await agent.processVoiceInput('open YouTube');
  assert.deepEqual(played, [undefined, undefined]);
  await agent.processVoiceInput('open Google');
  assert.deepEqual(urls, ['https://www.google.com']);
});

test('voice YouTube says why when nothing plays, and never opens the browser instead', async () => {
  const { agent, urls } = voiceAgent({ playYouTube: async () => ({ ok: false, reason: 'not-found' }) });
  let r = await agent.processVoiceInput('play zzqx on YouTube');
  assert.equal(r.status, 'failure');
  assert.match(r.speechReply, /couldn't find zzqx on YouTube/i);
  const off = voiceAgent({ playYouTube: async () => ({ ok: false, reason: 'offline' }) });
  r = await off.agent.processVoiceInput('play lofi on YouTube');
  assert.match(r.speechReply, /online lookups/i);
  assert.deepEqual([...urls, ...off.urls], []);
});

test('the youtube_search action plays in Music Hub when the hub is there', async () => {
  const played: (string | undefined)[] = [];
  const urls: string[] = [];
  const ctx = { switchView: () => {}, openUrl: async (u: string) => { urls.push(u); }, playYouTube: async (q?: string) => { played.push(q); return { ok: true, title: 'Jazz Piano Mix' }; } } as unknown as JarvisActionContext;
  const r = await executeKevoAction('youtube_search', { query: 'jazz piano' }, ctx);
  assert.equal(r.status, 'success');
  assert.match(r.speechReply, /Jazz Piano Mix/);
  assert.deepEqual(played, ['jazz piano']);
  assert.deepEqual(urls, []);
});
