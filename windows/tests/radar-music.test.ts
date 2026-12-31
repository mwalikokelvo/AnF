import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  parseTimestampCommand, formatTimestamp, moveInOrder, playlistName,
  listeningStory, wrapCardText,
} from '../src/workspace/radar-core';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('competitor radar: music slices', () => {
  it('parses absolute timestamp media commands', () => {
    assert.equal(parseTimestampCommand('go to 1:23'), 83);
    assert.equal(parseTimestampCommand('jump to 1:02:03'), 3723);
    assert.equal(parseTimestampCommand('seek to 90 seconds'), 90);
    assert.equal(parseTimestampCommand('skip to 2 minutes 10 seconds'), 130);
    assert.equal(parseTimestampCommand('go to 0:00'), 0);
    assert.equal(parseTimestampCommand('at 1:23'), null);
    assert.equal(parseTimestampCommand('go to music'), null);
    assert.equal(parseTimestampCommand('go to 1:99'), null);
    assert.equal(formatTimestamp(3723), '1:02:03');
    assert.equal(formatTimestamp(83), '1:23');
  });

  it('timestamp command reaches the hub seekTo and reports honestly', async () => {
    const seeks: number[] = [];
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      getCurrentTrack: () => ({ title: 'Song' }),
      seekTo: (s: number) => { seeks.push(s); return s < 200; },
    } as never);
    const ok = await agent.processVoiceInput('go to 1:23');
    assert.equal(ok.actionName, 'seek_track');
    assert.match(ok.speechReply ?? '', /1:23/);
    const past = await agent.processVoiceInput('jump to 9:59');
    assert.equal(past.status, 'failure');
    assert.deepEqual(seeks, [83, 599]);
  });

  it('offline playlist editing: reorder and rename validation', () => {
    assert.deepEqual(moveInOrder(['a', 'b', 'c'], 'b', -1), ['b', 'a', 'c']);
    assert.deepEqual(moveInOrder(['a', 'b', 'c'], 'b', 1), ['a', 'c', 'b']);
    assert.deepEqual(moveInOrder(['a', 'b'], 'a', -1), ['a', 'b']);
    assert.deepEqual(moveInOrder(['a'], 'missing', 1), ['a']);
    assert.equal(playlistName('  Road   trip '), 'Road trip');
    assert.equal(playlistName('   '), null);
    assert.equal(playlistName('x'.repeat(81)), null);
  });

  it('listening story is built only from real totals', () => {
    assert.deepEqual(listeningStory({ totalSeconds: 30, distinctTracks: 1 }), []);
    const story = listeningStory({ totalSeconds: 7500, topTitle: 'A', topArtist: 'B', topGenre: 'jazz', distinctTracks: 12 });
    assert.match(story[0], /2 h 5 min/);
    assert.ok(story.some((l) => l.includes('“A”')));
    assert.ok(story.some((l) => l.includes('jazz')));
  });

  it('share-card text wraps within budget', () => {
    const lines = wrapCardText('one two three four five six seven eight nine ten', 10, 3);
    assert.ok(lines.length <= 3);
    assert.ok(lines.every((l) => l.length <= 12));
  });

  it('wiring: selfie sing, listening place, recap card, playlist edit are in the hub', () => {
    const hub = readFileSync(new URL('../src/workspace/music-hub.ts', import.meta.url), 'utf8');
    for (const needle of ['Selfie Sing', 'Listening Place', 'Share recap card', 'Rename playlist', 'Move ', 'seekTo:']) {
      assert.ok(hub.includes(needle), needle);
    }
    const selfie = readFileSync(new URL('../src/workspace/selfie-sing.ts', import.meta.url), 'utf8');
    assert.match(selfie, /getUserMedia/);
    assert.match(selfie, /MediaRecorder/);
    assert.match(selfie, /navigator|nav\.share/);
    // Review fixes: late camera streams are stopped, closing never shares.
    assert.match(selfie, /if \(closed\) \{ got\.getTracks/);
    assert.match(selfie, /wantShare && !closed/);
    assert.match(hub, /moveInOrder\(fresh\.order,t\.id,-1\)\}\);await paintPlaylist\(\);await refresh\(\);/);
  });
});
