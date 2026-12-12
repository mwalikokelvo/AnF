import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseSpeedRequest, stepSpeed, formatSpeedReply } from '../src/workspace/jarvis/voice/kevo-speed';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('parseSpeedRequest', () => {
  it('hears a speed to play at', () => {
    assert.deepEqual(parseSpeedRequest('play at 1.5x'), { kind: 'set', speed: 1.5 });
    assert.deepEqual(parseSpeedRequest('Play at 1.5x.'), { kind: 'set', speed: 1.5 });
    assert.deepEqual(parseSpeedRequest('Kevo, play at 1.25 times speed please'), { kind: 'set', speed: 1.25 });
    assert.deepEqual(parseSpeedRequest('set the speed to 2'), { kind: 'set', speed: 2 });
    assert.deepEqual(parseSpeedRequest('set playback speed to 0.75'), { kind: 'set', speed: 0.75 });
    assert.deepEqual(parseSpeedRequest('speed 1.75x'), { kind: 'set', speed: 1.75 });
    assert.deepEqual(parseSpeedRequest('1.5x'), { kind: 'set', speed: 1.5 });
    assert.deepEqual(parseSpeedRequest('play at one and a half times'), { kind: 'set', speed: 1.5 });
    assert.deepEqual(parseSpeedRequest('play at double speed'), { kind: 'set', speed: 2 });
  });
  it('hears slow down, speed up, normal speed and the speed question', () => {
    assert.deepEqual(parseSpeedRequest('slow down'), { kind: 'step', direction: -1 });
    assert.deepEqual(parseSpeedRequest('Slow it down.'), { kind: 'step', direction: -1 });
    assert.deepEqual(parseSpeedRequest('play slower'), { kind: 'step', direction: -1 });
    assert.deepEqual(parseSpeedRequest('speed up'), { kind: 'step', direction: 1 });
    assert.deepEqual(parseSpeedRequest('play faster'), { kind: 'step', direction: 1 });
    assert.deepEqual(parseSpeedRequest('normal speed'), { kind: 'normal' });
    assert.deepEqual(parseSpeedRequest('back to normal speed'), { kind: 'normal' });
    assert.deepEqual(parseSpeedRequest('what speed is this playing at?'), { kind: 'status' });
    assert.deepEqual(parseSpeedRequest("what's the playback speed"), { kind: 'status' });
  });
  it('names a speed the hub does not have instead of guessing', () => {
    assert.deepEqual(parseSpeedRequest('play at 3x'), { kind: 'unsupported', asked: '3' });
    assert.deepEqual(parseSpeedRequest('set the speed to 1.1'), { kind: 'unsupported', asked: '1.1' });
  });
  it('leaves songs, speech and other commands alone', () => {
    assert.equal(parseSpeedRequest('play Hello'), null);
    assert.equal(parseSpeedRequest('play at the start'), null);
    assert.equal(parseSpeedRequest('faster than light'), null);
    assert.equal(parseSpeedRequest('what is the air speed'), null);
    assert.equal(parseSpeedRequest('louder'), null);
    assert.equal(parseSpeedRequest('next song'), null);
  });
});

describe('stepSpeed', () => {
  it('moves one hub step and stops at the ends', () => {
    assert.equal(stepSpeed(1, 1), 1.25);
    assert.equal(stepSpeed(1, -1), 0.75);
    assert.equal(stepSpeed(1.5, 1), 1.75);
    assert.equal(stepSpeed(2, 1), 2);
    assert.equal(stepSpeed(0.75, -1), 0.75);
  });
});

describe('playback speed through the voice dispatcher', () => {
  function agent(start = 1, available = true) {
    let speed = start;
    const calls: string[] = [];
    const steps = [0.75, 1, 1.25, 1.5, 1.75, 2];
    const ctx: any = {
      switchView: () => {},
      searchMusic: async (q: string) => { calls.push(`search:${q}`); return true; },
    };
    if (available) {
      ctx.setPlaybackSpeed = (change: any) => {
        const before = speed;
        if ('speed' in change) speed = change.speed;
        else speed = steps[Math.min(steps.length - 1, Math.max(0, steps.indexOf(speed) + change.step))];
        calls.push(`speed:${before}->${speed}`);
        return { before, after: speed };
      };
      ctx.getPlaybackSpeed = () => speed;
    }
    return { a: new JarvisVoiceAgent(ctx), calls, speed: () => speed };
  }

  it('"play at 1.5x" changes the speed instead of searching for a song called "at 1.5x"', async () => {
    const { a, calls, speed } = agent();
    const res = await a.processVoiceInput('play at 1.5x');
    assert.equal(res.actionName, 'music_speed');
    assert.deepEqual(calls, ['speed:1->1.5']);
    assert.equal(speed(), 1.5);
    assert.match(res.speechReply, /1\.5 times speed/);
  });
  it('slow down and speed up step through the hub speeds', async () => {
    const { a, speed } = agent(1.5);
    assert.match((await a.processVoiceInput('slow down')).speechReply, /1\.25 times/);
    assert.equal(speed(), 1.25);
    await a.processVoiceInput('speed up');
    assert.match((await a.processVoiceInput('speed up.')).speechReply, /1\.75 times/);
    assert.equal(speed(), 1.75);
  });
  it('says when it is already at the fastest or slowest speed', async () => {
    const fast = agent(2);
    assert.match((await fast.a.processVoiceInput('speed up')).speechReply, /fastest/);
    assert.equal(fast.speed(), 2);
    const slow = agent(0.75);
    assert.match((await slow.a.processVoiceInput('slow down')).speechReply, /slowest/);
    assert.equal(slow.speed(), 0.75);
  });
  it('normal speed goes back to 1', async () => {
    const { a, speed } = agent(1.75);
    assert.match((await a.processVoiceInput('normal speed')).speechReply, /normal speed/);
    assert.equal(speed(), 1);
  });
  it('answers what speed is playing without changing it', async () => {
    const { a, calls } = agent(1.25);
    const res = await a.processVoiceInput('what speed is this playing at?');
    assert.match(res.speechReply, /1\.25 times/);
    assert.deepEqual(calls, []);
  });
  it('refuses a speed outside 0.75 to 2 and leaves the speed alone', async () => {
    const { a, calls, speed } = agent(1);
    const res = await a.processVoiceInput('play at 3x');
    assert.equal(res.status, 'failure');
    assert.match(res.speechReply, /0\.75 to 2/);
    assert.deepEqual(calls, []);
    assert.equal(speed(), 1);
  });
  it('says so when the Music Hub is not available', async () => {
    const { a } = agent(1, false);
    const res = await a.processVoiceInput('slow down');
    assert.equal(res.actionName, 'music_speed');
    assert.equal(res.status, 'failure');
  });
  it('still plays a song by name', async () => {
    const { a, calls } = agent();
    const res = await a.processVoiceInput('play Hello');
    assert.equal(res.actionName, 'search_play_music');
    assert.deepEqual(calls, ['search:Hello']);
  });
});

void formatSpeedReply;
