import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { explainMath, clearSession } from '../src/workspace/jarvis/voice/kevo-steps';
import { parseTimedMoodRequest, timedQueueLimit } from '../src/workspace/jarvis/voice/kevo-dj';
import { cancelSleepTimer } from '../src/workspace/jarvis/voice/kevo-sleep-timer';

// Edges for the staged step-by-step, timed mix and goodnight voice commands
// (9dcc3f08, 98603899, 8d92df75, 3062396c). (Grok, Test Writer)

const track = (i: number, genre = 'ambient') => ({ id: `t${i}`, title: `Song ${i}`, artist: 'A', genre, tags: [genre] });

function agentWith(calls: unknown[], extra: Record<string, unknown> = {}) {
  return new JarvisVoiceAgent({
    switchView: () => {},
    announce: () => {},
    setMusicVolume: (v: unknown) => {
      calls.push(['volume', v]);
      return 20;
    },
    getMusicLibrary: () => Array.from({ length: 60 }, (_, i) => track(i, i % 2 ? 'ambient' : 'rock')),
    playTracks: async (q: unknown[]) => {
      calls.push(['play', q.length]);
      return { ok: true, count: q.length };
    },
    nextTrack: () => calls.push('next_track'),
    skipTrack: () => calls.push('next_track'),
    pauseMusic: () => calls.push('pause'),
    ...extra,
  } as any);
}

describe('step-by-step explanations', () => {
  it('works out real arithmetic, multiplication before addition', () => {
    const steps = explainMath('2 + 3 * 4');
    const said = steps.map((s) => `${s.explanation} ${s.result ?? ''}`).join(' | ');
    assert.ok(steps.length >= 2, said);
    assert.match(said, /12/, `3 times 4 is 12: ${said}`);
    assert.equal(steps[steps.length - 1].result, '14', said);
    assert.doesNotMatch(said, /\b(parsed|computed|answer)\b/, said);
  });

  it('understands spoken operators and left-to-right order', () => {
    assert.equal(explainMath('10 minus 4 minus 3').at(-1)?.result, '3');
    assert.equal(explainMath('12 divided by 4 times 3').at(-1)?.result, '9');
    assert.equal(explainMath('what is 7 times 6').at(-1)?.result, '42');
    assert.equal(explainMath('1.5 + 2.25').at(-1)?.result, '3.75');
  });

  it('gives no steps for what it cannot work out, so the question is not answered with filler', () => {
    assert.deepEqual(explainMath('how to tie a tie'), []);
    assert.deepEqual(explainMath('calculate a 15 percent tip on a 60 dollar bill'), []);
    assert.deepEqual(explainMath('5 / 0'), []);
  });

  it('walks the steps by voice: next, repeat, go back, past the end', async () => {
    clearSession();
    const agent = agentWith([]);
    const first = await agent.processVoiceInput('explain step by step 2 + 3 * 4');
    assert.equal(first.actionName, 'step_by_step');
    assert.match(first.speechReply ?? '', /^Step 1 of \d/);
    const second = await agent.processVoiceInput('next');
    assert.match(second.speechReply ?? '', /^Step 2 of/);
    assert.match((await agent.processVoiceInput('repeat')).speechReply ?? '', /^Step 2 of/);
    assert.match((await agent.processVoiceInput('go back')).speechReply ?? '', /^Step 1 of/);
    const last = await agent.processVoiceInput('next step');
    assert.match(last.speechReply ?? '', /^Step 2 of 2: Add 2 and 12 → 14\./);
    assert.equal((await agent.processVoiceInput('next step')).speechReply, 'That was the last step, sir.');
    clearSession();
  });

  it('answers a percentage tip asked step by step with the working, not a refusal', async () => {
    // Was: step-by-step could not work out percentages, so this had to reach another handler.
    // Now explainPercent works it out (Linux Kevo CI gate failure on d2821ab1).
    clearSession();
    const agent = agentWith([]);
    const r = await agent.processVoiceInput('Calculate a 15 percent tip on a 60 dollar restaurant bill step by step.');
    assert.doesNotMatch(r.speechReply ?? '', /plain arithmetic only/, r.speechReply);
    assert.match(r.speechReply ?? '', /\b9\b/, r.speechReply);
    clearSession();
  });

  it('says plainly that a question it cannot work out is not maths steps (Kelvin approved Dec 13)', async () => {
    clearSession();
    const agent = agentWith([]);
    const r = await agent.processVoiceInput('Explain step by step how to tie a tie.');
    assert.equal(r.actionName, 'step_by_step', r.speechReply);
    assert.match(r.speechReply ?? '', /only do maths steps/);
    clearSession();
  });

  it('after an explanation, music and other commands that say next, repeat or go back still work', async () => {
    clearSession();
    const calls: unknown[] = [];
    const agent = agentWith(calls);
    assert.equal((await agent.processVoiceInput('explain step by step 2 + 3 * 4')).actionName, 'step_by_step');
    assert.equal((await agent.processVoiceInput('next song')).actionName, 'next_track');
    assert.notEqual((await agent.processVoiceInput('go back 10 seconds')).actionName, 'step_by_step');
    assert.notEqual((await agent.processVoiceInput('repeat this song')).actionName, 'step_by_step');
    assert.notEqual((await agent.processVoiceInput("what's the next holiday")).actionName, 'step_by_step');
    clearSession();
  });
});

describe('timed mixes', () => {
  it('reads the length and mood in common phrasings', () => {
    assert.deepEqual(parseTimedMoodRequest('play 30 minutes of chill music'), { mood: 'chill', minutes: 30 });
    assert.deepEqual(parseTimedMoodRequest('play 45 min of chill music'), { mood: 'chill', minutes: 45 });
    assert.equal(parseTimedMoodRequest('play 30 minutes of the beatles'), null);
    assert.equal(parseTimedMoodRequest('play 0 minutes of chill music'), null);
    assert.equal(parseTimedMoodRequest('play 500 minutes of chill music'), null);
  });

  it('queues about one track per three minutes, between 8 and 40', () => {
    assert.equal(timedQueueLimit(30), 10);
    assert.equal(timedQueueLimit(60), 20);
    assert.equal(timedQueueLimit(1), 8);
    assert.equal(timedQueueLimit(180), 40);
  });

  it('plays the longer mix through the dispatcher and says how long it is aimed at', async () => {
    const calls: unknown[] = [];
    const r = await agentWith(calls).processVoiceInput('play 60 minutes of chill music');
    assert.equal(r.actionName, 'dj_mood_queue');
    assert.match(r.speechReply ?? '', /about 60 minutes/);
    assert.deepEqual(calls, [['play', 20]]);
  });
});

describe('goodnight routine', () => {
  it('lowers the volume, starts a calm mix and a sleep timer that pauses the music', async () => {
    const calls: unknown[] = [];
    const timers: Array<[() => void, number]> = [];
    const realSetTimeout = globalThis.setTimeout;
    (globalThis as any).setTimeout = (fn: () => void, ms: number) => {
      timers.push([fn, ms]);
      return realSetTimeout(() => {}, 0);
    };
    try {
      const r = await agentWith(calls).processVoiceInput('goodnight');
      assert.equal(r.actionName, 'goodnight');
      assert.match(r.speechReply ?? '', /30-minute sleep timer/);
      // The Music Hub reads `level` for a set volume; `percent` there gave it NaN.
      assert.deepEqual(calls[0], ['volume', { kind: 'set', level: 20 }]);
      assert.equal((calls[1] as unknown[])[0], 'play');
      const sleep = timers.find(([, ms]) => ms === 30 * 60_000);
      assert.ok(sleep, 'a 30-minute timer is set');
      sleep![0]();
      assert.ok(calls.includes('pause'), 'the sleep timer pauses the music when it ends');
    } finally {
      (globalThis as any).setTimeout = realSetTimeout;
      cancelSleepTimer();
    }
  });

  it('does not claim a calm mix started when the library is empty', async () => {
    try {
      const r = await agentWith([], { getMusicLibrary: () => [] }).processVoiceInput('goodnight');
      assert.equal(r.actionName, 'goodnight');
      assert.match(r.speechReply ?? '', /no calm mix could start/);
      assert.doesNotMatch(r.speechReply ?? '', /calm mix started/);
      assert.match(r.speechReply ?? '', /30-minute sleep timer/);
    } finally {
      cancelSleepTimer();
    }
  });

  it('is said as "good night" or "goodnight kevo", but not inside other requests', async () => {
    try {
      for (const said of ['good night', 'goodnight kevo', 'good night, kevo', 'Good night.']) {
        const r = await agentWith([]).processVoiceInput(said);
        assert.equal(r.actionName, 'goodnight', said);
      }
    } finally {
      cancelSleepTimer();
    }
    for (const said of ['play goodnight moon', 'remind me to say good night to mom at 9 pm', 'translate good night into spanish']) {
      try {
        const r = await agentWith([], { searchMusic: async () => {} }).processVoiceInput(said);
        assert.notEqual(r.actionName, 'goodnight', said);
      } finally {
        cancelSleepTimer();
      }
    }
  });
});
