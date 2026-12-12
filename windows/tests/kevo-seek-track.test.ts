import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Kevo track seek by voice', () => {
  it('skips ahead 30 seconds on the current track', async () => {
    let sought = 0;
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      seekRelative: (seconds: number) => { sought = seconds; },
    });
    const res = await agent.processVoiceInput('skip ahead 30 seconds');
    assert.ok(res.handled);
    assert.strictEqual(res.actionName, 'seek_track');
    assert.strictEqual(sought, 30);
    assert.match(res.speechReply, /30 seconds/i);
  });

  it('goes back 10 seconds', async () => {
    let sought = 0;
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      seekRelative: (seconds: number) => { sought = seconds; },
    });
    const res = await agent.processVoiceInput('go back 10 seconds');
    assert.ok(res.handled);
    assert.strictEqual(res.actionName, 'seek_track');
    assert.strictEqual(sought, -10);
  });

  it('restarts the current song', async () => {
    let restarted = false;
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      seekToStart: () => { restarted = true; },
    });
    const res = await agent.processVoiceInput('start this song over');
    assert.ok(res.handled);
    assert.strictEqual(res.actionName, 'seek_track');
    assert.strictEqual(restarted, true);
  });

  it('reports nothing playing when no track', async () => {
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      getCurrentTrack: () => null,
      seekRelative: () => {},
    });
    const res = await agent.processVoiceInput('skip ahead 15 seconds');
    assert.ok(res.handled);
    assert.match(res.speechReply, /nothing playing|no track/i);
  });
});
