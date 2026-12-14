import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { diceOverLimitRequest, parseDiceRequest } from '../src/workspace/jarvis/voice/kevo-fun';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

// Kelvin approved on Dec 13, 2026 the three voice improvements proposed on Dec 11:
// a spoken reply for more than 20 dice, spelled-out skip and snooze amounts,
// and curly apostrophes / trailing commas in commands.

function rig() {
  const calls: string[] = [];
  const agent = new JarvisVoiceAgent({
    switchView: () => {},
    getCurrentTrack: () => ({ title: 'Song' }),
    seekRelative: (s: number) => {
      calls.push('rel ' + s);
      return true;
    },
    seekToStart: () => {
      calls.push('start');
      return true;
    },
    snoozeNextReminder: async (m: number) => {
      calls.push('snooze ' + m);
      return { ok: true };
    },
  } as any);
  return { agent, calls };
}

describe('more than 20 dice gets a spoken reply (limit stays 20)', () => {
  it('answers "I can roll up to 20 dice at a time." instead of falling through', async () => {
    for (const said of ['roll 21 dice', 'roll 25 dice', 'roll 100 dice', 'roll 21d6', 'roll 30 dice with 8 sides', 'throw 50 dice', 'roll twenty-one dice', 'roll twenty one dice', 'roll fifty dice', 'roll thirty five dice', 'roll a hundred dice', 'Roll 21 dice.']) {
      const res = await new JarvisVoiceAgent({ switchView: () => {} }).processVoiceInput(said);
      assert.equal(res.handled, true, said);
      assert.equal(res.actionName, 'dice_too_many', said);
      assert.equal(res.speechReply, 'I can roll up to 20 dice at a time.', said);
    }
  });

  it('still rolls 1 to 20 dice, spelled out too', async () => {
    for (const said of ['roll a die', 'roll twenty dice', 'roll 20d6', 'roll twenty d20']) {
      const res = await new JarvisVoiceAgent({ switchView: () => {} }).processVoiceInput(said);
      assert.equal(res.actionName, 'roll_dice', said);
    }
  });

  it('leaves "roll a d1", a d0, 0 dice and non-dice requests as they were', async () => {
    for (const said of ['roll a d1', 'roll 1d1', 'roll a d0', 'roll 0 dice', 'roll the window down', 'what is a die', 'roll 21', 'roll 101 dice with 200 sides']) {
      assert.equal(diceOverLimitRequest(said), false, said);
      const res = await new JarvisVoiceAgent({ switchView: () => {} }).processVoiceInput(said);
      assert.notEqual(res.actionName, 'dice_too_many', said);
      assert.notEqual(res.actionName, 'roll_dice', said);
    }
    assert.equal(parseDiceRequest('roll a d1'), null);
  });
});

describe('spelled-out skip and snooze amounts', () => {
  it('skips by spelled-out seconds and minutes like the digit forms', async () => {
    const { agent, calls } = rig();
    const pairs: [string, string, string][] = [
      ['skip ahead thirty seconds', 'skip ahead 30 seconds', 'rel 30'],
      ['skip thirty seconds', 'skip 30 seconds', 'rel 30'],
      ['skip forward two minutes', 'skip forward 2 minutes', 'rel 120'],
      ['go back ten seconds', 'go back 10 seconds', 'rel -10'],
      ['skip back fifteen seconds', 'skip back 15 seconds', 'rel -15'],
      ['jump ahead forty five seconds', 'jump ahead 45 seconds', 'rel 45'],
      ['skip ahead twenty-five seconds', 'skip ahead 25 seconds', 'rel 25'],
      ['skip ahead eleven seconds', 'skip ahead 11 seconds', 'rel 11'],
      ['go forward a minute', 'go forward 1 minute', 'rel 60'],
    ];
    for (const [words, digits, call] of pairs) {
      calls.length = 0;
      const a = await agent.processVoiceInput(words);
      assert.equal(a.actionName, 'seek_track', words);
      assert.equal(a.status, 'success', words);
      assert.deepEqual(calls, [call], words);
      calls.length = 0;
      const b = await agent.processVoiceInput(digits);
      assert.equal(b.actionName, 'seek_track', digits);
      assert.equal(b.speechReply, a.speechReply, digits);
      assert.deepEqual(calls, [call], digits);
    }
  });

  it('snoozes by spelled-out minutes like the digit forms', async () => {
    const { agent, calls } = rig();
    for (const [words, digits, call] of [
      ['snooze for ten minutes', 'snooze for 10 minutes', 'snooze 10'],
      ['snooze twenty minutes', 'snooze 20 minutes', 'snooze 20'],
      ['snooze for two minutes', 'snooze for 2 minutes', 'snooze 2'],
      ['snooze it for forty five minutes', 'snooze it for 45 minutes', 'snooze 45'],
      ['snooze twenty-five minutes', 'snooze 25 minutes', 'snooze 25'],
    ] as const) {
      calls.length = 0;
      const a = await agent.processVoiceInput(words);
      assert.equal(a.actionName, 'snooze_reminder', words);
      assert.deepEqual(calls, [call], words);
      calls.length = 0;
      const b = await agent.processVoiceInput(digits);
      assert.equal(b.actionName, 'snooze_reminder', digits);
      assert.equal(b.speechReply, a.speechReply, digits);
      assert.deepEqual(calls, [call], digits);
    }
    calls.length = 0;
    await agent.processVoiceInput('snooze');
    assert.deepEqual(calls, ['snooze 10']);
  });

  it('does not take a skip to the next song, or an unknown amount, as a seek', async () => {
    const { agent, calls } = rig();
    const next = await agent.processVoiceInput('skip this song');
    assert.equal(next.actionName, 'next_track');
    for (const said of ['skip ahead zero seconds', 'snooze zero minutes', 'skip ahead many seconds']) {
      const res = await agent.processVoiceInput(said);
      assert.notEqual(res.actionName, 'seek_track', said);
      assert.notEqual(res.actionName, 'snooze_reminder', said);
    }
    assert.deepEqual(calls, []);
  });
});

describe('curly apostrophes and trailing commas in commands', () => {
  it('understands curly apostrophes like straight ones', async () => {
    const { agent } = rig();
    for (const [curly, straight] of [['what\u2019s the time', "what's the time"], ['what\u2019s playing', "what's playing"], ['what\u2019s next', "what's next"], ['What\u2019s the time?', "what's the time"]]) {
      const a = await agent.processVoiceInput(curly);
      const b = await agent.processVoiceInput(straight);
      assert.equal(b.handled, true, straight);
      assert.equal(a.handled, true, curly);
      assert.equal(a.actionName, b.actionName, curly);
    }
  });

  it('ignores a trailing comma or stray punctuation', async () => {
    const { agent, calls } = rig();
    for (const said of ['roll a die,', 'skip ahead 30 seconds,', 'what time is it,', 'what\u2019s next,', 'pause,', 'roll twenty dice,,']) {
      const res = await agent.processVoiceInput(said);
      assert.equal(res.handled, true, said);
      assert.notEqual(res.actionName, 'unknown', said);
    }
    assert.deepEqual(calls, ['rel 30']);
  });

  it('keeps a trailing comma out of a chained request and leaves note text alone', async () => {
    const saved: string[] = [];
    const agent = new JarvisVoiceAgent({ switchView: () => {}, saveQuickNote: async (t: string) => { saved.push(t); } } as any);
    const chained = await agent.processVoiceInput('what time is it, and roll a die');
    assert.equal(chained.handled, true);
    assert.doesNotMatch(chained.speechReply, /didn't understand/);
    await agent.processVoiceInput('take a note: buy milk, eggs,');
    assert.deepEqual(saved, ['buy milk, eggs,']);
  });
});
