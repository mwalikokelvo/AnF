import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseVolumeRequest, type VolumeRequest } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('parseVolumeRequest relative', () => {
  it('hears louder by percent and half volume', () => {
    assert.deepEqual(parseVolumeRequest('louder by 20%'), { kind: 'relative', percent: 20 });
    assert.deepEqual(parseVolumeRequest('louder by 20 percent'), { kind: 'relative', percent: 20 });
    assert.deepEqual(parseVolumeRequest('turn it up by 15%'), { kind: 'relative', percent: 15 });
    assert.deepEqual(parseVolumeRequest('half volume'), { kind: 'half' });
    assert.deepEqual(parseVolumeRequest('louder by 0'), { kind: 'relative', percent: 0 });
    assert.deepEqual(parseVolumeRequest('quieter by 0%'), { kind: 'relative', percent: 0 });
    assert.deepEqual(parseVolumeRequest('set volume to half'), { kind: 'half' });
  });
  it('still hears the old absolute and step commands', () => {
    assert.deepEqual(parseVolumeRequest('volume 40'), { kind: 'set', level: 40 });
    assert.deepEqual(parseVolumeRequest('louder'), { kind: 'up' });
    assert.deepEqual(parseVolumeRequest('mute'), { kind: 'mute' });
  });
  it('leaves other requests alone', () => {
    assert.equal(parseVolumeRequest('play louder music'), null);
    assert.equal(parseVolumeRequest('what is half of 10'), null);
  });
});

describe('relative volume through the voice dispatcher', () => {
  function agent(start = 50, available = true) {
    let level = start;
    const calls: string[] = [];
    const ctx: any = {
      switchView: () => {},
    };
    if (available) {
      ctx.setMusicVolume = (change: VolumeRequest) => {
        calls.push(JSON.stringify(change));
        if (change.kind === 'relative') level = Math.max(0, Math.min(100, level + change.percent));
        else if (change.kind === 'half') level = Math.round(level / 2);
        else if (change.kind === 'set') level = change.level;
        else if (change.kind === 'up') level = Math.min(100, level + 10);
        return level;
      };
    }
    return { a: new JarvisVoiceAgent(ctx), calls, level: () => level };
  }

  it('"louder by 20%" raises the volume by 20 points', async () => {
    const { a, calls, level } = agent(50);
    const res = await a.processVoiceInput('louder by 20%');
    assert.equal(res.actionName, 'volume');
    assert.deepEqual(calls, ['{"kind":"relative","percent":20}']);
    assert.equal(level(), 70);
    assert.match(res.speechReply, /70/);
  });
  it('"half volume" asks for half, which the Music Hub sets to 50% (Kelvin, Dec 13 2026)', async () => {
    const { a, calls } = agent(60);
    const res = await a.processVoiceInput('half volume');
    assert.equal(res.actionName, 'volume');
    assert.deepEqual(calls, ['{"kind":"half"}']);
  });
});
